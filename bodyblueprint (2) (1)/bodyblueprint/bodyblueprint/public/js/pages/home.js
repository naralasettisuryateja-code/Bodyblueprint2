import { boot, $, countUp, toast, setBusy } from '../ui.js';
import { api, ApiError } from '../api.js';
import { ring, gauge } from '../charts.js';

const me = await boot({ page: 'home' });

// hero preview ring (sample numbers, labelled as a preview)
const hr = ring($('#heroRing'), { size: 200, stroke: 14 });
setTimeout(() => { hr.set(86); countUp($('#heroScore'), 86, { duration: 1400 }); }, 350);

// call-to-action buttons depend on auth state
if (me.user) {
  for (const id of ['#ctaPrimary', '#ctaBottom']) { $(id).textContent = 'Open your dashboard'; $(id).href = '/dashboard.html'; }
} else if (me.demoEnabled) {
  const d = $('#demoBtn'); d.hidden = false;
  d.onclick = async () => {
    setBusy(d, true, 'Loading demo...');
    try { await api.post('/api/auth/demo'); location.href = '/dashboard.html'; }
    catch (e) { toast(e.message, 'error'); setBusy(d, false); }
  };
}

// public quick calculator (no account needed)
const g = gauge($('#quickGauge'));
$('#quickForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  const msg = $('#quickMsg'); msg.textContent = ''; msg.className = 'form-msg';
  const btn = $('#quickBtn'); setBusy(btn, true, 'Calculating...');
  try {
    const m = await api.post('/api/calc/bmi', { height: f.height, weight: f.weight, age: f.age, sex: f.sex });
    g.set(m.bmi);
    countUp($('#quickBmi'), m.bmi, { decimals: 1 });
    const chip = $('#quickCat'); chip.textContent = m.category.name; chip.classList.add('tint'); chip.style.setProperty('--c', m.category.color);
    $('#quickBmr').textContent = m.bmr ? m.bmr.toLocaleString() + ' kcal' : 'Add age & sex';
    $('#quickMaint').textContent = m.maintenance ? m.maintenance.toLocaleString() + ' kcal' : 'Add age & sex';
    $('#quickRange').textContent = `${m.healthyRange.min}-${m.healthyRange.max} kg`;
  } catch (err) {
    msg.textContent = err.message; msg.classList.add('err');
  } finally { setBusy(btn, false); }
});
