// REST API. Every route is a small function: (ctx) => data. Throw HttpError for failures.
import * as H from './health.js';
import { sampleDays } from './sample.js';
import { hashPassword, verifyPassword, DUMMY_HASH, signToken, verifyToken, parseCookies } from './auth.js';
import { HttpError, bad, num, makeLimiter, Raw } from './http.js';

export const SESSION_COOKIE = 'bb_session';
export const DEMO_EMAIL = 'demo@bodyblueprint.dev';
export const DEMO_PASSWORD = 'demo1234';

export function createApi({ db, config }) {
  const authLimit = makeLimiter(config.authRateLimit, 10 * 60 * 1000);

  /* ---------- prepared statements ---------- */
  const q = {
    userByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
    userById: db.prepare('SELECT id, name, email, is_demo, goal_liters, created_at FROM users WHERE id = ?'),
    insertUser: db.prepare('INSERT INTO users(name, email, password_hash) VALUES (?, ?, ?)'),
    setGoal: db.prepare('UPDATE users SET goal_liters = ? WHERE id = ?'),
    profile: db.prepare('SELECT height, weight, age, sex, updated_at FROM profiles WHERE user_id = ?'),
    upsertProfile: db.prepare(`INSERT INTO profiles(user_id, height, weight, age, sex) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET height = excluded.height, weight = excluded.weight, age = excluded.age,
      sex = excluded.sex, updated_at = datetime('now')`),
    log: db.prepare('SELECT date, water, bed, wake, hours, quality, weight FROM logs WHERE user_id = ? AND date = ?'),
    range: db.prepare('SELECT date, water, bed, wake, hours, quality, weight FROM logs WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date'),
    all: db.prepare('SELECT date, water, bed, wake, hours, quality, weight FROM logs WHERE user_id = ? ORDER BY date'),
    logged: db.prepare(`SELECT date FROM logs WHERE user_id = ? AND date <= ? AND (water > 0 OR hours IS NOT NULL) ORDER BY date DESC LIMIT 400`),
    setWater: db.prepare(`INSERT INTO logs(user_id, date, water) VALUES (?, ?, ?)
      ON CONFLICT(user_id, date) DO UPDATE SET water = excluded.water`),
    setSleep: db.prepare(`INSERT INTO logs(user_id, date, bed, wake, hours, quality) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, date) DO UPDATE SET bed = excluded.bed, wake = excluded.wake, hours = excluded.hours, quality = excluded.quality`),
    setWeight: db.prepare(`INSERT INTO logs(user_id, date, weight) VALUES (?, ?, ?)
      ON CONFLICT(user_id, date) DO UPDATE SET weight = excluded.weight`),
    putDay: db.prepare(`INSERT INTO logs(user_id, date, water, bed, wake, hours, quality, weight) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, date) DO UPDATE SET water = excluded.water, bed = excluded.bed, wake = excluded.wake,
      hours = excluded.hours, quality = excluded.quality, weight = excluded.weight`),
    delLogs: db.prepare('DELETE FROM logs WHERE user_id = ?'),
    delProfile: db.prepare('DELETE FROM profiles WHERE user_id = ?'),
  };

  /* ---------- helpers ---------- */
  const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, isDemo: !!u.is_demo });

  function startSession(ctx, userId) {
    const ttl = config.sessionDays * 86400;
    const token = signToken({ uid: userId }, config.secret, ttl);
    ctx.cookies.push(`${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${ttl}${config.secureCookies ? '; Secure' : ''}`);
  }
  const endSession = (ctx) => ctx.cookies.push(`${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);

  const dateOf = (ctx) => {
    const d = ctx.query.date ?? ctx.body?.date ?? H.localToday();
    if (!H.isDateStr(d)) throw bad('date must be YYYY-MM-DD', 'date');
    return d;
  };

  // The user's profile + effective water goal
  function state(uid) {
    const user = q.userById.get(uid);
    const profile = q.profile.get(uid) ?? null;
    return { user, profile, goal: H.goalLiters(profile, user.goal_liters) };
  }

  const dayView = (l) => ({
    water: l?.water ?? null, bed: l?.bed ?? null, wake: l?.wake ?? null,
    hours: l?.hours ?? null, quality: l?.quality || null, weight: l?.weight ?? null,
  });

  function waterView(st, date) {
    const l = q.log.get(st.user.id, date);
    const consumed = l?.water ?? 0;
    return {
      date, consumed, goal: st.goal,
      pct: Math.round(H.clamp((consumed / st.goal) * 100)),
      suggested: st.profile ? H.suggestedGoal(st.profile.weight) : null,
      custom: st.user.goal_liters != null,
      remaining: H.round2(Math.max(0, st.goal - consumed)),
    };
  }

  function history(st, end, days) {
    const start = H.addDays(end, -(days - 1));
    const byDate = new Map(q.range.all(st.user.id, start, end).map((r) => [r.date, r]));
    const rows = [];
    for (let i = 0; i < days; i++) {
      const date = H.addDays(start, i);
      const r = byDate.get(date);
      const v = { date, ...dayView(r) };
      v.score = H.dayScore(st.profile, r, st.goal);
      rows.push(v);
    }
    return rows;
  }

  function wellnessView(st, date) {
    const l = q.log.get(st.user.id, date);
    const score = H.dayScore(st.profile, l, st.goal);
    return {
      date, score,
      status: score ? H.status(score.total) : null,
      tips: H.tips(st.profile, l, score),
      missing: H.missing(st.profile, l),
      weights: { bmi: 30, hydration: 35, sleep: 35 },
      today: dayView(l),
    };
  }

  function insightsView(st, end, days = 30) {
    const rows = history(st, end, days);
    const logged = q.logged.all(st.user.id, end).map((r) => r.date);
    return H.insights(st.profile, rows, logged, end, st.goal);
  }

  /* ---------- route table ---------- */
  const routes = new Map();
  const route = (method, path, fn, { auth = true } = {}) => routes.set(`${method} ${path}`, { fn, auth });

  /* ----- system ----- */
  route('GET', '/api/health', () => ({ status: 'ok', time: new Date().toISOString(), uptime: Math.round(process.uptime()), version: '1.0.0' }), { auth: false });

  /* ----- public calculator (works without an account) ----- */
  route('POST', '/api/calc/bmi', ({ body }) => {
    const height = num(body.height, 50, 250, 'height', 'Height (cm)');
    const weight = num(body.weight, 10, 400, 'weight', 'Weight (kg)');
    const hasBmr = body.age != null && body.age !== '' && (body.sex === 'male' || body.sex === 'female');
    const age = hasBmr ? num(body.age, 1, 120, 'age', 'Age') : 30;
    const m = H.metrics({ height, weight, age, sex: hasBmr ? body.sex : 'male' });
    if (!hasBmr) { delete m.bmr; delete m.maintenance; delete m.cutting; delete m.bulking; }
    return m;
  }, { auth: false });

  /* ----- auth ----- */
  route('POST', '/api/auth/register', (ctx) => {
    authLimit(ctx.ip);
    const name = String(ctx.body.name ?? '').trim();
    const email = String(ctx.body.email ?? '').trim().toLowerCase();
    const password = String(ctx.body.password ?? '');
    if (name.length < 1 || name.length > 60) throw bad('Please enter your name (max 60 characters)', 'name');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) throw bad('Please enter a valid email address', 'email');
    if (password.length < 8 || password.length > 128) throw bad('Password must be 8 to 128 characters', 'password');
    if (q.userByEmail.get(email)) throw new HttpError(409, 'An account with this email already exists', 'email');
    const { lastInsertRowid } = q.insertUser.run(name, email, hashPassword(password));
    startSession(ctx, Number(lastInsertRowid));
    ctx.status = 201;
    return { user: publicUser(q.userById.get(Number(lastInsertRowid))) };
  }, { auth: false });

  route('POST', '/api/auth/login', (ctx) => {
    authLimit(ctx.ip);
    const email = String(ctx.body.email ?? '').trim().toLowerCase();
    const password = String(ctx.body.password ?? '');
    const u = q.userByEmail.get(email);
    const ok = verifyPassword(password, u ? u.password_hash : DUMMY_HASH);
    if (!u || !ok) throw new HttpError(401, 'Incorrect email or password');
    startSession(ctx, u.id);
    return { user: publicUser(u) };
  }, { auth: false });

  route('POST', '/api/auth/demo', (ctx) => {
    if (!config.demoEnabled) throw new HttpError(404, 'Demo mode is disabled');
    authLimit(ctx.ip);
    const u = q.userByEmail.get(DEMO_EMAIL);
    if (!u) throw new HttpError(404, 'Demo account is not available');
    startSession(ctx, u.id);
    return { user: publicUser(u) };
  }, { auth: false });

  route('POST', '/api/auth/logout', (ctx) => { endSession(ctx); return { ok: true }; }, { auth: false });

  route('GET', '/api/auth/me', (ctx) => ({ user: ctx.user ? publicUser(ctx.user) : null, demoEnabled: config.demoEnabled }), { auth: false });

  /* ----- profile / BMI & BMR ----- */
  route('GET', '/api/profile', (ctx) => {
    const st = state(ctx.user.id);
    return { profile: st.profile, metrics: H.metrics(st.profile), goal: st.goal };
  });

  route('PUT', '/api/profile', (ctx) => {
    const height = num(ctx.body.height, 50, 250, 'height', 'Height (cm)');
    const weight = num(ctx.body.weight, 10, 400, 'weight', 'Weight (kg)');
    const age = Math.round(num(ctx.body.age, 1, 120, 'age', 'Age'));
    const sex = ctx.body.sex;
    if (sex !== 'male' && sex !== 'female') throw bad('Please choose a biological sex', 'sex');
    const date = dateOf(ctx);
    db.tx(() => { q.upsertProfile.run(ctx.user.id, height, weight, age, sex); q.setWeight.run(ctx.user.id, date, weight); });
    const st = state(ctx.user.id);
    return { profile: st.profile, metrics: H.metrics(st.profile), goal: st.goal };
  });

  /* ----- water ----- */
  route('GET', '/api/water', (ctx) => waterView(state(ctx.user.id), dateOf(ctx)));

  route('POST', '/api/water/add', (ctx) => {
    const amount = num(ctx.body.amount, -5, 5, 'amount', 'Amount (L)');
    const date = dateOf(ctx);
    const cur = q.log.get(ctx.user.id, date)?.water ?? 0;
    const prevPct = waterView(state(ctx.user.id), date).pct;
    q.setWater.run(ctx.user.id, date, H.clamp(H.round2(cur + amount), 0, 20));
    const v = waterView(state(ctx.user.id), date);
    return { ...v, justReachedGoal: prevPct < 100 && v.pct >= 100 };
  });

  route('PUT', '/api/water', (ctx) => {
    const consumed = num(ctx.body.consumed, 0, 20, 'consumed', 'Water consumed (L)');
    const date = dateOf(ctx);
    q.setWater.run(ctx.user.id, date, H.round2(consumed));
    return waterView(state(ctx.user.id), date);
  });

  route('DELETE', '/api/water', (ctx) => {
    const date = dateOf(ctx);
    q.setWater.run(ctx.user.id, date, 0);
    return waterView(state(ctx.user.id), date);
  });

  route('PUT', '/api/goal', (ctx) => {
    const g = ctx.body.goal;
    q.setGoal.run(g === null ? null : H.round2(num(g, 0.5, 10, 'goal', 'Daily goal (L)')), ctx.user.id);
    return waterView(state(ctx.user.id), dateOf(ctx));
  });

  /* ----- sleep ----- */
  const sleepVerdict = (h) => h < 7
    ? { band: 'under', message: `Saved: ${h.toFixed(1)} hours of sleep. That is under the recommended 7 to 9 hours.` }
    : h <= 9
      ? { band: 'ok', message: `Saved: ${h.toFixed(1)} hours of sleep. That is within the recommended 7 to 9 hours.` }
      : { band: 'over', message: `Saved: ${h.toFixed(1)} hours of sleep. That is above the usual 7 to 9 hours.` };

  route('GET', '/api/sleep', (ctx) => {
    const date = dateOf(ctx);
    const l = q.log.get(ctx.user.id, date);
    return { date, ...dayView(l) };
  });

  route('PUT', '/api/sleep', (ctx) => {
    const time = /^([01]\d|2[0-3]):[0-5]\d$/;
    const { bed, wake } = ctx.body;
    if (!time.test(bed ?? '')) throw bad('Please enter a valid bedtime (HH:MM)', 'bed');
    if (!time.test(wake ?? '')) throw bad('Please enter a valid wake-up time (HH:MM)', 'wake');
    let quality = ctx.body.quality;
    quality = quality === undefined || quality === null || quality === '' ? 0 : Math.round(num(quality, 0, 5, 'quality', 'Sleep quality'));
    const date = dateOf(ctx);
    const hours = H.round2(H.sleepHours(bed, wake));
    q.setSleep.run(ctx.user.id, date, bed, wake, hours, quality);
    return { date, bed, wake, hours, quality: quality || null, ...sleepVerdict(hours) };
  });

  /* ----- wellness / history / insights ----- */
  route('GET', '/api/wellness', (ctx) => wellnessView(state(ctx.user.id), dateOf(ctx)));

  route('GET', '/api/history', (ctx) => {
    const days = Math.round(num(ctx.query.days ?? 7, 1, 90, 'days'));
    const st = state(ctx.user.id);
    return { goal: st.goal, days: history(st, dateOf(ctx), days) };
  });

  route('GET', '/api/insights', (ctx) => insightsView(state(ctx.user.id), dateOf(ctx)));

  // One call that feeds the whole dashboard
  route('GET', '/api/dashboard', (ctx) => {
    const date = dateOf(ctx);
    const st = state(ctx.user.id);
    return {
      user: publicUser(st.user),
      date,
      profile: st.profile,
      metrics: H.metrics(st.profile),
      water: waterView(st, date),
      wellness: wellnessView(st, date),
      history: history(st, date, 30),
      insights: insightsView(st, date, 30),
    };
  });

  /* ----- data management ----- */
  route('POST', '/api/sample', (ctx) => {
    const date = dateOf(ctx);
    const uid = ctx.user.id;
    db.tx(() => {
      if (!q.profile.get(uid)) q.upsertProfile.run(uid, 175, 72, 20, 'male');
      const st = state(uid);
      for (const d of sampleDays(H.addDays(date, -1), 29, uid * 13 + 5, st.profile.weight + 0.5, st.goal)) {
        q.putDay.run(uid, d.date, d.water, d.bed, d.wake, d.hours, d.quality, d.weight);
      }
    });
    return { ok: true, days: 29 };
  });

  route('DELETE', '/api/data', (ctx) => {
    db.tx(() => { q.delLogs.run(ctx.user.id); q.delProfile.run(ctx.user.id); q.setGoal.run(null, ctx.user.id); });
    return { ok: true };
  });

  route('GET', '/api/export.csv', (ctx) => {
    const st = state(ctx.user.id);
    const lines = ['Date,Sleep hours,Bedtime,Wake time,Sleep quality (1-5),Water (L),Weight (kg),Wellness score'];
    for (const r of q.all.all(ctx.user.id)) {
      const s = H.dayScore(st.profile, r, st.goal);
      lines.push([r.date, r.hours ?? '', r.bed ?? '', r.wake ?? '', r.quality || '', r.water ?? '', r.weight ?? '', s ? s.total : ''].join(','));
    }
    return new Raw('text/csv; charset=utf-8', lines.join('\n') + '\n', {
      'Content-Disposition': `attachment; filename="bodyblueprint-${H.localToday()}.csv"`,
    });
  });

  /* ---------- dispatcher ---------- */
  async function handle(ctx) {
    const r = routes.get(`${ctx.req.method} ${ctx.url.pathname}`);
    if (!r) {
      const pathKnown = [...routes.keys()].some((k) => k.split(' ')[1] === ctx.url.pathname);
      throw new HttpError(pathKnown ? 405 : 404, pathKnown ? 'Method not allowed' : 'Unknown API endpoint');
    }
    // CSRF defence in depth: state-changing requests must carry a custom header (cross-site forms can't set it)
    if (ctx.req.method !== 'GET' && ctx.req.headers['x-requested-with'] !== 'bodyblueprint') throw new HttpError(403, 'Missing X-Requested-With header');
    if (r.auth && !ctx.user) throw new HttpError(401, 'Please sign in to continue');
    return r.fn(ctx);
  }

  function userFromRequest(req) {
    const tok = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    const p = verifyToken(tok, config.secret);
    return p ? q.userById.get(p.uid) ?? null : null;
  }

  return { handle, userFromRequest, queries: q };
}
