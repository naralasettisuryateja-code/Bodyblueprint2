// Creates (and refreshes) the one-click demo account with 30 days of realistic data ending today.
import { hashPassword } from './auth.js';
import { sampleDays } from './sample.js';
import { localToday } from './health.js';
import { DEMO_EMAIL, DEMO_PASSWORD } from './api.js';

export function seedDemo(db) {
  db.tx(() => {
    let u = db.prepare('SELECT id FROM users WHERE email = ?').get(DEMO_EMAIL);
    if (!u) {
      const r = db.prepare('INSERT INTO users(name, email, password_hash, is_demo, goal_liters) VALUES (?,?,?,1,?)')
        .run('Alex Morgan', DEMO_EMAIL, hashPassword(DEMO_PASSWORD), 2.4);
      u = { id: Number(r.lastInsertRowid) };
    }
    db.prepare('DELETE FROM logs WHERE user_id = ?').run(u.id);
    db.prepare(`INSERT INTO profiles(user_id, height, weight, age, sex) VALUES (?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET height=excluded.height, weight=excluded.weight, age=excluded.age, sex=excluded.sex`)
      .run(u.id, 176, 72.4, 21, 'male');
    const put = db.prepare('INSERT INTO logs(user_id,date,water,bed,wake,hours,quality,weight) VALUES (?,?,?,?,?,?,?,?)');
    const days = sampleDays(localToday(), 30, 2026, 73.2, 2.4);
    days.forEach((d, i) => {
      // leave today's water part-filled so the live demo can show the "add water" interaction
      const water = i === days.length - 1 ? 1.35 : d.water;
      put.run(u.id, d.date, water, d.bed, d.wake, d.hours, d.quality, d.weight);
    });
  });
}
