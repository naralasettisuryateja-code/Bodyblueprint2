import { boot, $, $$, countUp, toast, setBusy } from '../ui.js';
import { api, today } from '../api.js';
import { gauge } from '../charts.js';

await boot({ page: 'bmi', guard: true });
const g = gauge($('#gauge'));

function show(m, profile) {
  g.set(m.bmi);
  countUp($('#bmiVal'), m.bmi, { decimals: 1 });
  const chip = $('#bmiInfo'); chip.textContent = `${m.category.name} (WHO adult category)`; chip.classList.add('tint'); chip.style.setProperty('--c', m.category.color);
  countUp($('#bmrVal'), m.bmr);
  $('#rangeVal').textContent = `${m.healthyRange.min}-${m.healthyRange.max} kg`;
  $('#waterVal').textContent = `${m.suggestedWater} L`;
  countUp($('#calCut'), m.cutting); countUp($('#calMaint'), m.maintenance); countUp($('#calBulk'), m.bulking);
  $$('#whoTable tbody tr').forEach((r) => r.classList.toggle('current', r.dataset.cat === m.category.key));
  $('#calGrid').classList.add('lit');
}

try {
  const { profile, metrics } = await api.get('/api/profile');
  if (profile) {
    $('#height').value = profile.height; $('#weight').value = profile.weight; $('#age').value = profile.age; $('#sex').value = profile.sex;
    setTimeout(() => show(metrics), 250);
  }
} catch (e) { toast(e.message, 'error'); }

$('#bmiForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('#formMsg'); msg.textContent = ''; msg.className = 'form-msg';
  $$('.invalid').forEach((i) => i.classList.remove('invalid'));
  const btn = $('#calcBtn'); setBusy(btn, true, 'Calculating...');
  try {
    const r = await api.put('/api/profile', {
      height: $('#height').value, weight: $('#weight').value, age: $('#age').value, sex: $('#sex').value, date: today(),
    });
    show(r.metrics); toast('Saved to your profile', 'success');
  } catch (err) {
    msg.textContent = err.message; msg.classList.add('err');
    if (err.field && document.getElementById(err.field)) document.getElementById(err.field).classList.add('invalid');
  } finally { setBusy(btn, false); }
});
