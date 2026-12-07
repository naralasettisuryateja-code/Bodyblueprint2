# BodyBlueprint HealthHub

Full-stack wellness tracker: BMI & BMR, hydration, sleep and a daily wellness score out of 100.

**Stack:** vanilla JS front-end (hand-built SVG charts) · Node.js REST API · SQLite · scrypt auth.
**Zero npm dependencies.** Nothing to install.

## Run it (30 seconds)

Requires **Node.js 22.5 or newer** (`node -v`). Get it at https://nodejs.org if needed.

```bash
cd bodyblueprint
npm start
```

Open http://localhost:3000 and click **Try the live demo** (account `demo@bodyblueprint.dev` / `demo1234`, pre-filled with 30 days of data, reset on every restart).

Other commands: `npm run dev` (auto-restart), `npm test` (API test suite).

## Features
- Accounts: register / login / logout, persistent sessions
- BMI, BMR (Mifflin-St Jeor), calorie targets, healthy weight range, animated BMI gauge
- Water tracker with animated glass, quick-add, custom goal, undo, confetti on goal
- Sleep tracker with live duration, quality rating, 7-night chart
- Wellness score (BMI 30% / hydration 35% / sleep 35%), breakdown, personalised tips
- Dashboard with trends (7/14/30 days), streaks, insights, week-over-week change
- CSV export, sample-data loader, reset, dark/light theme, fully responsive

## Architecture
```
server/
  index.js    HTTP server, static files, security headers, request log
  api.js      all REST routes (validation, auth guard, CSRF header check)
  health.js   formulas, scoring, tips, insights  (pure functions)
  db.js       SQLite schema (users, profiles, logs)
  auth.js     scrypt password hashing, HMAC-signed session tokens
  sample.js / seed.js   realistic demo data
public/       pages + js/ (api client, ui, charts, one module per page) + css/
test/api.test.js   end-to-end tests against a real server + temp DB
```

## API (all JSON, cookie session)
| Method | Path | Purpose |
|---|---|---|
| POST | /api/auth/register, /login, /logout, /demo | accounts |
| GET | /api/auth/me | current user |
| POST | /api/calc/bmi | public calculator |
| GET/PUT | /api/profile | height, weight, age, sex -> BMI/BMR metrics |
| GET/POST/PUT/DELETE | /api/water, /api/water/add | hydration |
| PUT | /api/goal | custom water goal |
| GET/PUT | /api/sleep | bedtime, wake, quality |
| GET | /api/wellness | score, status, tips |
| GET | /api/history?days=30, /api/insights | trends |
| GET | /api/dashboard | everything the dashboard needs in one call |
| POST/DELETE | /api/sample, /api/data | load sample / reset data |
| GET | /api/export.csv | download all logs |

Mutating requests need the header `X-Requested-With: bodyblueprint` (CSRF defence).

## Security notes
scrypt-hashed passwords, constant-time comparison, signed HttpOnly SameSite cookies, rate-limited auth, strict input validation, CSP and other security headers, parameterised SQL, per-user data isolation (tested). For HTTPS deployment set `COOKIE_SECURE=1` and `SESSION_SECRET` (see `.env.example`).

## Demo script (2 minutes)
1. Home: try the public BMI calculator.
2. Click **Try the live demo**; walk the dashboard (score ring, trends, insights).
3. Tap **+0.5 L**; watch the ring and score update live from the API.
4. Water page: fill the glass past 100% for confetti. Sleep page: log a night.
5. Toggle light/dark. Open `/api/health` and `npm test` to show the backend.

*General educational wellness information only. Not medical advice.*
