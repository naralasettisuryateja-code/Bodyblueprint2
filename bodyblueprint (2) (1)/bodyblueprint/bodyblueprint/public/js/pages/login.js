import { boot, $, toast, setBusy } from '../ui.js';
import { api } from '../api.js';

const me = await boot({ page: 'login' });
const params = new URLSearchParams(location.search);
const safeNext = (n) => (n && n.startsWith('/') && !n.startsWith('//') ? n : '/dashboard.html');
const next = safeNext(params.get('next'));
if (me.user) location.replace(next);

let mode = params.get('mode') === 'register' ? 'register' : 'login';
const setMode = (m) => {
  mode = m;
  $('#tabLogin').classList.toggle('active', m === 'login');
  $('#tabRegister').classList.toggle('active', m === 'register');
  $('#nameField').hidden = m === 'login';
  $('#authBtn').textContent = m === 'login' ? 'Sign in' : 'Create account';
  $('#password').autocomplete = m === 'login' ? 'current-password' : 'new-password';
  $('#authMsg').textContent = '';
  $$err();
};
const $$err = () => document.querySelectorAll('.invalid').forEach((i) => i.classList.remove('invalid'));
$('#tabLogin').onclick = () => setMode('login');
$('#tabRegister').onclick = () => setMode('register');
setMode(mode);

$('#pwToggle').onclick = () => {
  const p = $('#password'), show = p.type === 'password';
  p.type = show ? 'text' : 'password'; $('#pwToggle').textContent = show ? 'Hide' : 'Show';
};

$('#authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('#authMsg'); msg.textContent = ''; msg.className = 'form-msg'; $$err();
  const body = { email: $('#email').value, password: $('#password').value };
  if (mode === 'register') body.name = $('#name').value;
  const btn = $('#authBtn'); setBusy(btn, true, mode === 'login' ? 'Signing in...' : 'Creating account...');
  try {
    await api.post(mode === 'login' ? '/api/auth/login' : '/api/auth/register', body);
    location.href = next;
  } catch (err) {
    msg.textContent = err.message; msg.classList.add('err');
    if (err.field && document.getElementById(err.field)) document.getElementById(err.field).classList.add('invalid');
    setBusy(btn, false);
  }
});

if (me.demoEnabled) {
  const d = $('#demoBtn'); d.hidden = false;
  d.onclick = async () => {
    setBusy(d, true, 'Loading demo...');
    try { await api.post('/api/auth/demo'); location.href = next; }
    catch (err) { toast(err.message, 'error'); setBusy(d, false); }
  };
}
