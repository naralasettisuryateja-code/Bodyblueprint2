// Pure health logic. Formulas are the same ones the original front-end used,
// now living on the server as the single source of truth.

export const clamp = (x, a = 0, b = 100) => Math.max(a, Math.min(b, x));
export const round1 = (x) => Math.round(x * 10) / 10;
export const round2 = (x) => Math.round(x * 100) / 100;

/* ---------- dates (YYYY-MM-DD, timezone-free arithmetic) ---------- */
export const isDateStr = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) &&
  new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
export const addDays = (s, n) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
export const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/* ---------- core formulas ---------- */
export const calcBmi = (kg, cm) => kg / ((cm / 100) * (cm / 100));
// Mifflin-St Jeor
export const calcBmr = (kg, cm, age, sex) => 10 * kg + 6.25 * cm - 5 * age + (sex === 'male' ? 5 : -161);

export function category(bmi) {
  if (bmi < 18.5) return { key: 'under', name: 'Underweight', color: '#3b82f6' };
  if (bmi < 25) return { key: 'normal', name: 'Normal', color: '#22b07d' };
  if (bmi < 30) return { key: 'over', name: 'Overweight', color: '#e8a317' };
  return { key: 'obese', name: 'Obese', color: '#dc4b4b' };
}

export function sleepHours(bed, wake) {
  const [bh, bm] = bed.split(':').map(Number);
  const [wh, wm] = wake.split(':').map(Number);
  let m = wh * 60 + wm - (bh * 60 + bm);
  if (m <= 0) m += 1440;
  return m / 60;
}

export const suggestedGoal = (kg) => round2(kg * 0.03); // 30 ml per kg
export const goalLiters = (profile, userGoal) => userGoal || (profile ? suggestedGoal(profile.weight) : 2.5);

/** Everything the BMI page / dashboard wants to show for a profile. */
export function metrics(p) {
  if (!p) return null;
  const bmi = calcBmi(p.weight, p.height);
  const bmr = calcBmr(p.weight, p.height, p.age, p.sex);
  const maintenance = Math.round(bmr * 1.4); // light activity
  const h2 = (p.height / 100) ** 2;
  return {
    bmi: round1(bmi),
    category: category(bmi),
    bmr: Math.round(bmr),
    maintenance,
    cutting: maintenance - 500,
    bulking: maintenance + 300,
    suggestedWater: suggestedGoal(p.weight),
    healthyRange: { min: round1(18.5 * h2), max: round1(24.9 * h2) },
  };
}

/* ---------- scoring (0-100) ---------- */
export const bmiScore = (kg, cm) => {
  const b = calcBmi(kg, cm);
  const d = b < 18.5 ? 18.5 - b : b > 24.9 ? b - 24.9 : 0;
  return clamp(100 - d * 12);
};
export const hydScore = (water, goal) => clamp((water / goal) * 100);
export const slpScore = (h) => (h > 9 ? clamp(100 - (h - 9) * 15) : clamp((h / 8) * 100));

/** Daily wellness score or null when profile / water / sleep is missing. */
export function dayScore(profile, log, goal) {
  if (!profile || !log || log.water == null || log.hours == null) return null;
  const b = bmiScore(log.weight || profile.weight, profile.height);
  const h = hydScore(log.water, goal ?? goalLiters(profile));
  const s = slpScore(log.hours);
  return {
    bmi: Math.round(b), hyd: Math.round(h), sleep: Math.round(s),
    total: Math.round(0.30 * b + 0.35 * h + 0.35 * s),
  };
}

export function status(total) {
  if (total >= 80) return { label: 'Optimal Balance', tone: 'great' };
  if (total >= 60) return { label: 'Good, room to improve', tone: 'good' };
  return { label: 'Needs Attention', tone: 'low' };
}

/** Personalised suggestions: [{ kind, text }] */
export function tips(profile, log, score) {
  const t = [];
  if (score) {
    const bmi = calcBmi(log.weight || profile.weight, profile.height);
    if (log.hours < 7 && score.hyd < 85) t.push({ kind: 'sleep', text: 'Sleep deficit detected: increase water intake and plan an earlier bedtime to offset fatigue.' });
    else if (log.hours < 7) t.push({ kind: 'sleep', text: 'You slept under 7 hours. Aim for 7 to 9 hours to support energy and metabolism.' });
    if (log.hours > 9) t.push({ kind: 'sleep', text: 'You slept more than 9 hours. A steady schedule can help you feel more rested.' });
    if (score.hyd < 60) t.push({ kind: 'water', text: 'Hydration is below target. Try a glass of water with each meal and between tasks.' });
    if (bmi < 18.5) t.push({ kind: 'bmi', text: 'Your BMI is in the underweight band. Consider balanced meals with enough energy and protein.' });
    if (bmi >= 25) t.push({ kind: 'bmi', text: 'Your BMI is above the normal band. Gradual changes in activity and nutrition tend to work best.' });
    if (log.quality && log.quality <= 2) t.push({ kind: 'sleep', text: 'You rated your rest as low. A consistent schedule and less screen time before bed may help.' });
    if (!t.length) t.push({ kind: 'ok', text: 'Hydration and sleep targets met! Maintain physical activity to match your BMR baseline.' });
  } else {
    t.push({ kind: 'water', text: 'Drink water regularly throughout the day.' });
    t.push({ kind: 'sleep', text: 'Maintain a consistent sleep schedule.' });
    t.push({ kind: 'info', text: 'Complete your BMI, water and sleep logs to get personalized suggestions.' });
  }
  return t;
}

/** What is still needed before a score can be shown. */
export function missing(profile, log) {
  const m = [];
  if (!profile) m.push({ key: 'profile', text: 'Calculate your BMI', href: '/bmi.html' });
  if (!log || log.water == null) m.push({ key: 'water', text: 'Log your water', href: '/water.html' });
  if (!log || log.hours == null) m.push({ key: 'sleep', text: 'Save your sleep', href: '/sleep.html' });
  return m;
}

const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

/**
 * Insights from a window of history rows (oldest -> newest) plus the full list of
 * dates the user has logged anything on (for the streak).
 */
export function insights(profile, rows, loggedDates, endDate, goal) {
  const withSleep = rows.filter((r) => r.hours != null);
  const withWater = rows.filter((r) => r.water != null);
  const scored = rows.filter((r) => r.score);

  // streak: consecutive logged days ending today (or yesterday if today isn't logged yet)
  const set = new Set(loggedDates);
  let cursor = set.has(endDate) ? endDate : addDays(endDate, -1);
  let streak = 0;
  while (set.has(cursor)) { streak++; cursor = addDays(cursor, -1); }

  // this week vs previous week (score)
  const half = Math.floor(rows.length / 2);
  const cur = scored.filter((r) => rows.indexOf(r) >= rows.length - 7).map((r) => r.score.total);
  const prev = scored.filter((r) => rows.indexOf(r) >= rows.length - 14 && rows.indexOf(r) < rows.length - 7).map((r) => r.score.total);
  const trend = cur.length >= 3 && prev.length >= 3 ? Math.round(avg(cur) - avg(prev)) : null;

  // does more sleep go with more water?
  const good = withSleep.filter((r) => r.hours >= 7 && r.water != null).map((r) => r.water);
  const bad = withSleep.filter((r) => r.hours < 7 && r.water != null).map((r) => r.water);
  let sleepWater = null;
  if (good.length >= 3 && bad.length >= 3 && avg(bad) > 0) {
    sleepWater = Math.round(((avg(good) - avg(bad)) / avg(bad)) * 100);
  }

  const best = scored.length ? scored.reduce((a, b) => (b.score.total > a.score.total ? b : a)) : null;
  const weights = rows.filter((r) => r.weight != null);
  const weightChange = weights.length >= 2 ? round1(weights[weights.length - 1].weight - weights[0].weight) : null;

  return {
    days: rows.length,
    streak,
    avgSleep: withSleep.length ? round1(avg(withSleep.map((r) => r.hours))) : null,
    avgWater: withWater.length ? round2(avg(withWater.map((r) => r.water))) : null,
    avgScore: scored.length ? Math.round(avg(scored.map((r) => r.score.total))) : null,
    goalDays: withWater.filter((r) => r.water >= goal).length,
    sleepTargetDays: withSleep.filter((r) => r.hours >= 7 && r.hours <= 9).length,
    bestDay: best ? { date: best.date, score: best.score.total } : null,
    trend,
    sleepWater,
    weightChange,
  };
}
