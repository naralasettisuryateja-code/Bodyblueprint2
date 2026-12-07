// End-to-end API tests: boots the real server on a random port with a temp database.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { createApp } from '../server/index.js';
import * as H from '../server/health.js';

let app, base, dir;
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-test-'));
  app = createApp({ dataDir: dir, port: 0, quiet: true, authRateLimit: 1000 });
  base = `http://127.0.0.1:${await app.listen()}`;
});
after(async () => { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); });

// small cookie-aware client
function client() {
  let cookie = '';
  const call = async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'bodyblueprint', ...(cookie ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.getSetCookie?.() ?? [];
    for (const s of set) { const kv = s.split(';')[0]; cookie = kv.endsWith('=') ? '' : kv; }
    const ct = res.headers.get('content-type') || '';
    return { status: res.status, headers: res.headers, data: ct.includes('json') ? await res.json() : await res.text() };
  };
  return { get: (u) => call('GET', u), post: (u, b) => call('POST', u, b ?? {}), put: (u, b) => call('PUT', u, b ?? {}), del: (u) => call('DELETE', u) };
}

const TODAY = '2026-12-06';

test('health endpoint and static site', async () => {
  const h = await fetch(base + '/api/health').then((r) => r.json());
  assert.equal(h.status, 'ok');
  const home = await fetch(base + '/');
  assert.equal(home.status, 200);
  assert.match(await home.text(), /BodyBlueprint/);
  assert.equal((await fetch(base + '/definitely-missing')).status, 404);
  assert.equal((await fetch(base + '/..%2f..%2fetc%2fpasswd')).status, 403);
});

test('formulas match the original front-end', () => {
  assert.equal(H.round1(H.calcBmi(72, 175)), 23.5);
  assert.equal(Math.round(H.calcBmr(72, 175, 20, 'male')), 1719);
  assert.equal(Math.round(H.calcBmr(60, 165, 25, 'female')), 1345);
  assert.equal(H.sleepHours('23:00', '07:00'), 8);
  assert.equal(H.sleepHours('01:30', '07:00'), 5.5);
  assert.equal(H.slpScore(8), 100);
  assert.equal(H.slpScore(10), 85);
  assert.equal(H.category(24.9).name, 'Normal');
  assert.equal(H.category(30).name, 'Obese');
});

test('public BMI calculator + validation', async () => {
  const c = client();
  const r = await c.post('/api/calc/bmi', { height: 175, weight: 72, age: 20, sex: 'male' });
  assert.equal(r.status, 200);
  assert.equal(r.data.bmi, 23.5);
  assert.equal(r.data.bmr, 1719);
  assert.equal(r.data.category.name, 'Normal');
  const noBmr = await c.post('/api/calc/bmi', { height: 175, weight: 72 });
  assert.equal(noBmr.data.bmr, undefined);
  const bad = await c.post('/api/calc/bmi', { height: 10, weight: 72 });
  assert.equal(bad.status, 400);
  assert.equal(bad.data.field, 'height');
});

test('auth: protected routes, register, login, logout, CSRF header', async () => {
  const c = client();
  assert.equal((await c.get('/api/profile')).status, 401);
  assert.equal((await c.get('/api/auth/me')).data.user, null);

  assert.equal((await c.post('/api/auth/register', { name: 'T', email: 'nope', password: 'longenough' })).status, 400);
  assert.equal((await c.post('/api/auth/register', { name: 'T', email: 't@x.io', password: 'short' })).status, 400);
  const reg = await c.post('/api/auth/register', { name: 'Test User', email: 'Test@Example.com', password: 'password123' });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.user.email, 'test@example.com');
  assert.equal((await c.get('/api/auth/me')).data.user.name, 'Test User');
  assert.match(reg.headers.get('set-cookie'), /HttpOnly/);
  assert.equal((await client().post('/api/auth/register', { name: 'Dup', email: 'test@example.com', password: 'password123' })).status, 409);

  await c.post('/api/auth/logout');
  assert.equal((await c.get('/api/profile')).status, 401);
  assert.equal((await client().post('/api/auth/login', { email: 'test@example.com', password: 'wrong-pass' })).status, 401);
  assert.equal((await c.post('/api/auth/login', { email: 'test@example.com', password: 'password123' })).status, 200);

  // mutating request without the custom header is rejected
  const res = await fetch(base + '/api/water/add', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"amount":1}' });
  assert.equal(res.status, 403);
  // a tampered session cookie is rejected
  const forged = await fetch(base + '/api/profile', { headers: { Cookie: 'bb_session=eyJ1aWQiOjEsImV4cCI6OTk5OTk5OTk5OX0.AAAA' } });
  assert.equal(forged.status, 401);
});

test('full user journey: profile -> water -> sleep -> score -> history -> insights', async () => {
  const c = client();
  await c.post('/api/auth/register', { name: 'Journey', email: 'journey@example.com', password: 'password123' });

  assert.equal((await c.get(`/api/wellness?date=${TODAY}`)).data.score, null);
  assert.equal((await c.put('/api/profile', { height: 175, weight: 72, age: 20, sex: 'male', date: TODAY })).data.metrics.bmi, 23.5);
  assert.equal((await c.put('/api/profile', { height: 175, weight: 72, age: 20, sex: 'robot', date: TODAY })).status, 400);

  // water: suggested goal = 72 * 0.03 = 2.16
  let w = (await c.get(`/api/water?date=${TODAY}`)).data;
  assert.equal(w.goal, 2.16); assert.equal(w.consumed, 0);
  w = (await c.post('/api/water/add', { amount: 0.5, date: TODAY })).data;
  assert.equal(w.consumed, 0.5);
  w = (await c.post('/api/water/add', { amount: 0.25, date: TODAY })).data;
  assert.equal(w.consumed, 0.75);
  assert.equal((await c.post('/api/water/add', { amount: -9, date: TODAY })).status, 400);
  w = (await c.post('/api/water/add', { amount: -5, date: TODAY })).status;
  assert.equal((await c.get(`/api/water?date=${TODAY}`)).data.consumed, 0, 'never goes below zero');
  assert.equal((await c.put('/api/goal', { goal: 2, date: TODAY })).data.goal, 2);
  const reached = (await c.post('/api/water/add', { amount: 2, date: TODAY })).data;
  assert.equal(reached.justReachedGoal, true);
  assert.equal(reached.pct, 100);

  // sleep
  assert.equal((await c.put('/api/sleep', { bed: '25:00', wake: '07:00', date: TODAY })).status, 400);
  const sl = (await c.put('/api/sleep', { bed: '23:00', wake: '07:00', quality: 4, date: TODAY })).data;
  assert.equal(sl.hours, 8); assert.equal(sl.band, 'ok');

  // score: bmi 100, hydration 100, sleep 100
  const wl = (await c.get(`/api/wellness?date=${TODAY}`)).data;
  assert.equal(wl.score.total, 100);
  assert.equal(wl.status.label, 'Optimal Balance');
  assert.equal(wl.missing.length, 0);

  // sample data -> history & insights
  assert.equal((await c.post('/api/sample', { date: TODAY })).data.days, 29);
  const hist = (await c.get(`/api/history?days=7&date=${TODAY}`)).data;
  assert.equal(hist.days.length, 7);
  assert.equal(hist.days[6].date, TODAY);
  assert.ok(hist.days.every((d) => d.score), 'all days scored');
  const ins = (await c.get(`/api/insights?date=${TODAY}`)).data;
  assert.equal(ins.streak, 30);
  assert.ok(ins.avgSleep > 5 && ins.avgSleep < 10);

  const dash = (await c.get(`/api/dashboard?date=${TODAY}`)).data;
  assert.equal(dash.history.length, 30);
  assert.equal(dash.user.name, 'Journey');
  assert.ok(dash.wellness.tips.length >= 1);

  // CSV export
  const csv = await c.get('/api/export.csv');
  assert.match(csv.headers.get('content-type'), /text\/csv/);
  assert.equal(csv.data.trim().split('\n').length, 31);

  // reset
  await c.del('/api/data');
  assert.equal((await c.get('/api/profile')).data.profile, null);
});

test('users cannot see each other\'s data', async () => {
  const a = client(), b = client();
  await a.post('/api/auth/register', { name: 'A', email: 'a@example.com', password: 'password123' });
  await b.post('/api/auth/register', { name: 'B', email: 'b@example.com', password: 'password123' });
  await a.post('/api/water/add', { amount: 1.5, date: TODAY });
  assert.equal((await b.get(`/api/water?date=${TODAY}`)).data.consumed, 0);
});

test('demo account is seeded and one-click login works', async () => {
  const c = client();
  assert.equal((await c.post('/api/auth/demo')).status, 200);
  const dash = (await c.get(`/api/dashboard?date=${H.localToday()}`)).data;
  assert.equal(dash.user.isDemo, true);
  assert.ok(dash.insights.streak >= 30);
  assert.ok(dash.wellness.score, 'demo has a score today');
});
