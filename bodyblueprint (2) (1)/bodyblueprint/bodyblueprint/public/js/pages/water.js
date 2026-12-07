import { boot, $, $$, countUp, toast, celebrate, esc } from '../ui.js';
import { api, today } from '../api.js';
import { chart } from '../charts.js';
import { dayShort, dayNum } from '../ui.js';

await boot({ page: 'water', guard: true });
const D = today();
const trim = (n) => Number(Number(n).toFixed(2));
let busy = false;

function paint(w) {
  const level = $('#waterLevel');
  level.style.transform = `translateY(${276 - 272 * (w.pct / 100)}px)`;
  countUp($('#pctText'), w.pct, { suffix: '%' });
  $('#waterText').textContent = `${trim(w.consumed)} L of ${trim(w.goal)} L`;
  $('#remainText').textContent = w.pct >= 100 ? 'Goal reached. Great work!' : `${trim(w.remaining)} L to go today`;
  if (document.activeElement !== $('#goal')) $('#goal').value = trim(w.goal);
  if (document.activeElement !== $('#consumed')) $('#consumed').value = trim(w.consumed);
  $('#goalHint').textContent = w.suggested != null
    ? `Suggested goal for your weight: ${trim(w.suggested)} L (30 ml per kg).`
    : 'Tip: calculate your BMI first to get a goal based on your weight.';
  $('#resetGoal').hidden = !w.custom || w.suggested == null;
}

async function week() {
  const { days, goal } = await api.get(`/api/history?days=7&date=${D}`);
  const vals = days.map((d) => d.water);
  const real = vals.filter((v) => v != null);
  $('#weekAvg').textContent = real.length ? `Average ${trim(real.reduce((a, b) => a + b, 0) / real.length)} L / day` : '';
  chart($('#weekChart'), {
    type: 'bar', labels: days.map((d) => dayShort(d.date)), tipLabels: days.map((d) => `${dayShort(d.date)}, ${dayNum(d.date)}`),
    values: vals, goal: trim(goal), unit: ' L', color: '#38bdf8', format: (v) => `${trim(v)} L`, label: 'Water intake, last 7 days',
  });
}

async function run(fn) {
  if (busy) return; busy = true;
  try { const w = await fn(); paint(w); if (w.justReachedGoal) { celebrate(); toast('Daily goal reached!', 'success'); } await week(); }
  catch (e) { toast(e.message, 'error'); try { paint(await api.get(`/api/water?date=${D}`)); } catch { /* ignore */ } }
  finally { busy = false; }
}

$$('[data-add]').forEach((b) => b.addEventListener('click', () => run(() => api.post('/api/water/add', { amount: Number(b.dataset.add), date: D }))));
$('#resetWater').onclick = () => run(() => api.del(`/api/water?date=${D}`));
$('#resetGoal').onclick = () => run(() => api.put('/api/goal', { goal: null, date: D }));
$('#goal').addEventListener('change', () => run(() => api.put('/api/goal', { goal: $('#goal').value, date: D })));
$('#consumed').addEventListener('change', () => run(() => api.put('/api/water', { consumed: $('#consumed').value, date: D })));

try { paint(await api.get(`/api/water?date=${D}`)); await week(); } catch (e) { toast(e.message, 'error'); }
document.addEventListener('themechange', () => week());
