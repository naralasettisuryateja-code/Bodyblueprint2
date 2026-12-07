import { boot, $, $$, countUp, toast, dayShort, dayNum } from '../ui.js';
import { api, today } from '../api.js';
import { chart } from '../charts.js';

await boot({ page: 'sleep', guard: true });
const D = today();
let quality = 0;

const hoursBetween = (bed, wake) => {
  const [bh, bm] = bed.split(':').map(Number), [wh, wm] = wake.split(':').map(Number);
  let m = wh * 60 + wm - (bh * 60 + bm); if (m <= 0) m += 1440; return m / 60;
};
const dur = () => {
  const b = $('#bed').value, w = $('#wake').value;
  if (!b || !w) { $('#duration').textContent = '—'; $('#durHint').textContent = 'Fill in bedtime and wake-up time'; return; }
  const h = hoursBetween(b, w);
  $('#duration').textContent = `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}m`;
  $('#durHint').textContent = h < 7 ? 'Under the 7 to 9 hour target' : h <= 9 ? 'Within the 7 to 9 hour target' : 'Above the usual 7 to 9 hours';
  $('#duration').dataset.band = h < 7 ? 'under' : h <= 9 ? 'ok' : 'over';
};
$('#bed').addEventListener('input', dur); $('#wake').addEventListener('input', dur);

const setQuality = (q) => {
  quality = q;
  $$('#rate button').forEach((b) => { const on = Number(b.dataset.q) === q; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
};
$$('#rate button').forEach((b) => b.addEventListener('click', () => setQuality(Number(b.dataset.q) === quality ? 0 : Number(b.dataset.q))));

async function week() {
  const { days } = await api.get(`/api/history?days=7&date=${D}`);
  const vals = days.map((d) => d.hours);
  const real = vals.filter((v) => v != null);
  $('#avgSleep').textContent = real.length ? (real.reduce((a, b) => a + b, 0) / real.length).toFixed(1) : '—';
  $('#targetDays').textContent = `${real.filter((v) => v >= 7 && v <= 9).length} / 7`;
  const last = days[days.length - 1];
  $('#sleepScore').textContent = last.score ? last.score.sleep : last.hours != null ? Math.round(Math.min(100, last.hours / 8 * 100)) : '—';
  chart($('#weekChart'), {
    type: 'bar', labels: days.map((d) => dayShort(d.date)), tipLabels: days.map((d) => `${dayShort(d.date)}, ${dayNum(d.date)}`),
    values: vals, ticks: [0, 3, 6, 9, 12], band: [7, 9], bandLabel: '7-9 h', color: '#a78bfa', format: (v) => `${v.toFixed(1)} h`, label: 'Sleep hours, last 7 nights',
  });
}

try {
  const s = await api.get(`/api/sleep?date=${D}`);
  if (s.bed) { $('#bed').value = s.bed; $('#wake').value = s.wake; setQuality(s.quality || 0); }
  dur(); await week();
} catch (e) { toast(e.message, 'error'); }

$('#sleepForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('#sleepMsg'); msg.className = 'form-msg'; msg.textContent = '';
  try {
    const r = await api.put('/api/sleep', { bed: $('#bed').value, wake: $('#wake').value, quality, date: D });
    msg.textContent = r.message; msg.classList.add(r.band === 'ok' ? 'ok' : 'warn');
    toast('Sleep log saved', 'success');
    await week();
  } catch (err) { msg.textContent = err.message; msg.classList.add('err'); }
});
document.addEventListener('themechange', () => week());
