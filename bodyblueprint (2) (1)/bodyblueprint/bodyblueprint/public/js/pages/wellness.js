import { boot, $, $$, esc, icon, tipIcon, statusColor, countUp, toast, dayNum, dayShort } from '../ui.js';
import { api, today } from '../api.js';
import { ring, chart } from '../charts.js';

await boot({ page: 'wellness', guard: true });
const D = today();
const r = ring($('#scoreRing'), { size: 260, stroke: 20 });
let range = 7;

function bar(id, v) { $(id).style.setProperty('--w', (v ?? 0) + '%'); }

function paint(w) {
  const s = w.score;
  if (s) {
    countUp($('#scoreVal'), s.total); r.set(s.total);
    const chip = $('#statusVal'); chip.textContent = w.status.label; chip.classList.add('tint'); chip.style.setProperty('--c', statusColor(w.status.tone));
  } else {
    $('#scoreVal').textContent = '—'; r.set(0);
    const chip = $('#statusVal'); chip.textContent = 'Not available'; chip.classList.remove('tint');
  }
  $('#bmiScoreVal').textContent = s ? `${s.bmi} / 100` : 'Not calculated';
  $('#hydVal').textContent = s ? `${s.hyd} / 100` : 'Not calculated';
  $('#sleepVal').textContent = s ? `${s.sleep} / 100` : 'Not calculated';
  bar('#bBmi', s?.bmi); bar('#bHyd', s?.hyd); bar('#bSleep', s?.sleep);
  $('#missingMsg').innerHTML = w.missing.length
    ? 'To get your score: ' + w.missing.map((m) => `<a href="${m.href}">${esc(m.text.toLowerCase())}</a>`).join(', ') + '.' : '';
  $('#tipsList').innerHTML = w.tips.map((t) => `<li><span class="tip-ic ${t.kind}">${icon(tipIcon(t.kind))}</span><p>${esc(t.text)}</p></li>`).join('');
}

async function history() {
  const { days } = await api.get(`/api/history?days=${range}&date=${D}`);
  chart($('#scoreChart'), {
    type: 'area', labels: days.map((d) => (range > 7 ? dayNum(d.date) : dayShort(d.date))), tipLabels: days.map((d) => `${dayShort(d.date)}, ${dayNum(d.date)}`),
    values: days.map((d) => d.score?.total ?? null), ticks: [0, 25, 50, 75, 100], color: '#2dd4bf', format: (v) => `${v} / 100`, label: 'Wellness score history',
  });
  $('#historyBody').innerHTML = [...days].reverse().map((d) => `<tr><td>${esc(dayShort(d.date))}, ${esc(dayNum(d.date))}</td>
    <td>${d.hours != null ? d.hours.toFixed(1) + ' h' : '-'}</td><td>${d.water != null ? d.water.toFixed(2) + ' L' : '-'}</td>
    <td>${d.weight ? d.weight + ' kg' : '-'}</td><td>${d.score ? `<span class="score-pill" style="--c:${d.score.total >= 80 ? 'var(--green)' : d.score.total >= 60 ? 'var(--amber)' : 'var(--rose)'}">${d.score.total}</span>` : '-'}</td></tr>`).join('');
}

async function load() {
  try { paint(await api.get(`/api/wellness?date=${D}`)); await history(); }
  catch (e) { toast(e.message, 'error'); }
}

$$('#rangeSeg button').forEach((b) => b.addEventListener('click', () => {
  $$('#rangeSeg button').forEach((x) => x.classList.toggle('on', x === b)); range = Number(b.dataset.d); history();
}));
$('#sampleBtn').onclick = async () => {
  try { await api.post('/api/sample', { date: D }); toast('Loaded 29 days of sample data', 'success'); await load(); } catch (e) { toast(e.message, 'error'); }
};
$('#clearBtn').onclick = async () => {
  if (!confirm('Delete all saved BodyBlueprint data (profile, water and sleep logs) from your account?')) return;
  try { await api.del('/api/data'); toast('All data deleted', 'success'); await load(); } catch (e) { toast(e.message, 'error'); }
};
document.addEventListener('themechange', () => history());
await load();
