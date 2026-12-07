// Deterministic, realistic-looking sample data (used by the demo account and the "Load sample data" button).
import { addDays, round1, round2, sleepHours } from './health.js';

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pad = (n) => String(n).padStart(2, '0');
const fmt = (mins) => { mins = ((mins % 1440) + 1440) % 1440; return `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`; };

/** `count` days ending at `endDate` (inclusive), oldest first. */
export function sampleDays(endDate, count = 30, seed = 7, baseWeight = 72.8, goal = 2.2) {
  const rnd = mulberry32(seed);
  const out = [];
  for (let i = count - 1; i >= 0; i--) {
    const date = addDays(endDate, -i);
    const dow = new Date(date + 'T00:00:00Z').getUTCDay(); // 0 Sun .. 6 Sat
    const weekend = dow === 5 || dow === 6;
    // gentle improvement over the month so charts tell a story
    const progress = (count - 1 - i) / Math.max(1, count - 1);
    const hours = Math.max(4.8, Math.min(9.6, 6.3 + progress * 0.9 + (weekend ? 0.9 : 0) + (rnd() - 0.5) * 1.5));
    const bedMins = 22 * 60 + 40 + Math.round((rnd() - 0.3) * 100) + (weekend ? 50 : 0);
    const bed = fmt(bedMins);
    const wake = fmt(bedMins + Math.round(hours * 60));
    const h = round2(sleepHours(bed, wake));
    const water = round2(Math.max(0.6, goal * (0.62 + progress * 0.28 + (h >= 7 ? 0.1 : -0.04) + (rnd() - 0.5) * 0.3)));
    const quality = Math.max(1, Math.min(5, Math.round(h >= 7.5 ? 4 + (rnd() - 0.3) : h >= 6.5 ? 3 + (rnd() - 0.4) : 2 + (rnd() - 0.4))));
    const weight = round1(baseWeight - progress * 0.9 + (rnd() - 0.5) * 0.4);
    out.push({ date, water, bed, wake, hours: h, quality, weight });
  }
  return out;
}
