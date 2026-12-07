import { boot, $, $$, esc, icon, tipIcon, statusColor, countUp, toast, celebrate, setBusy, fmtLong, dayShort, dayNum, greeting } from '../ui.js';
import { api, today } from '../api.js';
import { ring, chart } from '../charts.js';

const me = await boot({ page: 'dashboard', guard: true });
const D = today();
const trim = (n) => Number(Number(n).toFixed(2));
const rings = {
  score: ring($('#dRing'), { size: 250, stroke: 19 }),
  water: ring($('#wRing'), { size: 120, stroke: 11, from: 'var(--sky)', to: 'var(--blue)' }),
};
let data, metric = 'score', range = 7, busy = false;

const METRICS = {
  score: { get: (d) => d.score?.total ?? null, ticks: [0, 25, 50, 75, 100], color: '#2dd4bf', fmt: (v) => `${v} / 100`, type: 'area', label: 'Wellness score' },
  hours: { get: (d) => d.hours, ticks: [0, 3, 6, 9, 12], color: '#a78bfa', fmt: (v) => `${v.toFixed(1)} h`, type: 'bar', label: 'Sleep hours' },
  water: { get: (d) => d.water, ticks: null, color: '#38bdf8', fmt: (v) => `${trim(v)} L`, type: 'bar', label: 'Water intake' },
};

function bar(id, v) { $(id).style.setProperty('--w', (v ?? 0) + '%'); }
function tint(el, color) { el.classList.add('tint'); el.style.setProperty('--c', color); }

function drawChart() {
  const m = METRICS[metric], rows = data.history.slice(-range);
  chart($('#trendChart'), {
    type: m.type, labels: rows.map((d) => (range > 7 ? dayNum(d.date) : dayShort(d.date))), tipLabels: rows.map((d) => `${dayShort(d.date)}, ${dayNum(d.date)}`),
    values: rows.map(m.get), ticks: m.ticks || undefined, color: m.color, format: m.fmt, label: `${m.label} trend`,
    band: metric === 'hours' ? [7, 9] : undefined, bandLabel: '7-9 h', goal: metric === 'water' ? trim(data.water.goal) : undefined, unit: ' L',
  });
}

function paint(d) {
  data = d;
  const w = d.wellness, s = w.score, wt = d.water, t = w.today, m = d.metrics;
  $('#dDate').textContent = fmtLong(d.date);
  $('#dHello').innerHTML = `${greeting()}, <span class="grad-text">${esc(d.user.name.split(' ')[0])}</span>`;

  // score card
  const chip = $('#dStatus');
  if (s) { chip.textContent = w.status.label; tint(chip, statusColor(w.status.tone)); countUp($('#dScore'), s.total, { duration: 1200 }); }
  else { chip.textContent = 'Not calculated'; chip.classList.remove('tint'); $('#dScore').textContent = '—'; }
  rings.score.set(s ? s.total : 0);
  $('#sBmi').textContent = s ? s.bmi : '—'; $('#sHyd').textContent = s ? s.hyd : '—'; $('#sSleep').textContent = s ? s.sleep : '—';
  bar('#bBmi', s?.bmi); bar('#bHyd', s?.hyd); bar('#bSleep', s?.sleep);

  const setup = $('#dSetup');
  if (w.missing.length) {
    const steps = [['profile', 'Enter your height & weight', '/bmi.html', !!d.profile], ['water', 'Log your water', '/water.html', t.water != null], ['sleep', 'Log last night’s sleep', '/sleep.html', t.hours != null]];
    setup.hidden = false;
    setup.innerHTML = `<h3>Complete today&rsquo;s score</h3><ul>${steps.map(([, label, href, done]) =>
      `<li class="${done ? 'done' : ''}"><span class="tick">${done ? icon('check', 14) : ''}</span>${done ? `<s>${label}</s>` : `<a href="${href}">${label}</a>`}</li>`).join('')}</ul>`;
  } else setup.hidden = true;

  // hydration
  rings.water.set(wt.pct);
  countUp($('#wPct'), wt.pct, { suffix: '%' });
  $('#wVal').textContent = `${trim(wt.consumed)} L`; $('#wGoal').textContent = `of ${trim(wt.goal)} L`;

  // sleep
  if (t.hours != null) {
    $('#slHours').textContent = t.hours.toFixed(1);
    $('#slSub').textContent = t.bed ? `${t.bed} → ${t.wake}` : 'Logged';
    bar('#slBar', Math.min(100, (t.hours / 9) * 100));
  } else { $('#slHours').textContent = '—'; $('#slSub').textContent = 'Not logged yet'; bar('#slBar', 0); }
  $('#slStars').innerHTML = [1, 2, 3, 4, 5].map((i) => `<span class="${t.quality >= i ? 'on' : ''}">★</span>`).join('');

  // bmi
  if (m) {
    $('#bmiNum').textContent = m.bmi.toFixed(1); tint($('#bmiCat'), m.category.color); $('#bmiCat').textContent = m.category.name;
    $('#bmiSub').textContent = `BMR ${m.bmr.toLocaleString()} kcal / day`;
  } else { $('#bmiNum').textContent = '—'; $('#bmiCat').textContent = 'Not calculated'; $('#bmiCat').classList.remove('tint'); $('#bmiSub').innerHTML = '<a href="/bmi.html">Calculate now</a>'; }

  // tips
  $('#tipList').innerHTML = w.tips.map((x) => `<li><span class="tip-ic ${x.kind}">${icon(tipIcon(x.kind))}</span><p>${esc(x.text)}</p></li>`).join('');

  // insights
  const I = d.insights, items = [];
  items.push(['flame', `${I.streak}-day streak`, I.streak ? 'Keep logging every day to grow it.' : 'Log water or sleep today to start one.']);
  if (I.avgScore != null) items.push(['sparkles', `${I.avgScore} average score`, `Across the last ${I.days} days`]);
  if (I.trend != null) items.push([I.trend >= 0 ? 'up' : 'down', `${Math.abs(I.trend)} point${Math.abs(I.trend) === 1 ? '' : 's'} ${I.trend >= 0 ? 'higher' : 'lower'}`, 'Compared with the previous week']);
  if (I.avgSleep != null) items.push(['moon', `${I.avgSleep} h average sleep`, `${I.sleepTargetDays} of ${I.days} nights in the 7 to 9 hour range`]);
  if (I.avgWater != null) items.push(['droplet', `${I.avgWater} L average water`, `Goal reached on ${I.goalDays} of ${I.days} days`]);
  if (I.sleepWater != null && I.sleepWater > 5) items.push(['zap', `${I.sleepWater}% more water after good sleep`, 'You hydrate better on nights with 7+ hours']);
  else if (I.bestDay) items.push(['trophy', `Best day: ${I.bestDay.score}`, dayNum(I.bestDay.date)]);
  $('#insightList').innerHTML = items.slice(0, 6).map(([ic, h, p]) => `<li><span class="ins-ic ${ic}">${icon(ic, 18)}</span><div><b>${esc(h)}</b><span>${esc(p)}</span></div></li>`).join('');

  $('#sampleBtn').hidden = !!d.profile && I.streak > 0;
  drawChart();
}

async function load() { paint(await api.get(`/api/dashboard?date=${D}`)); }

$$('[data-add]').forEach((b) => b.addEventListener('click', async () => {
  if (busy) return; busy = true;
  try {
    const r = await api.post('/api/water/add', { amount: Number(b.dataset.add), date: D });
    await load();
    if (r.justReachedGoal) { celebrate(); toast('Daily goal reached!', 'success'); }
  } catch (e) { toast(e.message, 'error'); } finally { busy = false; }
}));
$$('#metricSeg button').forEach((b) => b.addEventListener('click', () => { $$('#metricSeg button').forEach((x) => x.classList.toggle('on', x === b)); metric = b.dataset.m; drawChart(); }));
$$('#rangeSeg button').forEach((b) => b.addEventListener('click', () => { $$('#rangeSeg button').forEach((x) => x.classList.toggle('on', x === b)); range = Number(b.dataset.d); drawChart(); }));
$('#sampleBtn').onclick = async (e) => {
  setBusy(e.currentTarget, true, 'Loading...');
  try { await api.post('/api/sample', { date: D }); await load(); toast('Loaded sample data', 'success'); } catch (err) { toast(err.message, 'error'); }
  setBusy(e.currentTarget, false);
};
document.addEventListener('themechange', drawChart);

try { await load(); } catch (e) { toast(e.message, 'error'); }
