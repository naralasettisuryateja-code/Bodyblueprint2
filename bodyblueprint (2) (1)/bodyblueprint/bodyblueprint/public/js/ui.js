// Shared UI: nav/footer, theme, toasts, icons, animations.
import { api } from './api.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clamp = (x, a = 0, b = 100) => Math.max(a, Math.min(b, x));
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- icons (Lucide-style, inline) ---------- */
const P = {
  droplet: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  up: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  down: '<polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  scale: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
  menu: '<line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/>',
  arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  undo: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
  server: '<rect width="20" height="8" x="2" y="2" rx="2"/><rect width="20" height="8" x="2" y="14" rx="2"/><path d="M6 6h.01M6 18h.01"/>',
  layout: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18M9 21V9"/>',
};
export const icon = (name, size = 18) =>
  `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;

/* ---------- nav + footer ---------- */
const LINKS = [
  ['dashboard', '/dashboard.html', 'Dashboard'], ['bmi', '/bmi.html', 'BMI &amp; BMR'], ['water', '/water.html', 'Water'],
  ['sleep', '/sleep.html', 'Sleep'], ['wellness', '/wellness.html', 'Wellness'], ['about', '/about.html', 'About'],
];
const LOGO = `<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b8cff"/><stop offset="1" stop-color="#2dd4bf"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#lg)"/><path d="M4 17h6l3-7 4 13 3-9 2 3h6" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function mountNav(active) {
  const host = $('#nav') || document.body.insertBefore(Object.assign(document.createElement('div'), { id: 'nav' }), document.body.firstChild);
  host.outerHTML = `<header class="nav"><div class="nav-in">
    <a class="brand" href="/">${LOGO}<span>Body<b>Blueprint</b></span></a>
    <nav class="links" aria-label="Main">${LINKS.map(([k, h, t]) => `<a href="${h}" class="${k === active ? 'active' : ''}">${t}</a>`).join('')}</nav>
    <div class="nav-right">
      <button class="icon-btn" id="themeBtn" aria-label="Toggle light/dark theme" title="Toggle theme"></button>
      <div id="authSlot"></div>
      <button class="icon-btn burger" id="burger" aria-label="Menu">${icon('menu', 22)}</button>
    </div></div></header>`;
  const paintTheme = () => { $('#themeBtn').innerHTML = icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon', 19); };
  paintTheme();
  $('#themeBtn').onclick = () => {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('bb-theme', t); } catch { /* private mode */ }
    paintTheme();
    document.dispatchEvent(new CustomEvent('themechange'));
  };
  $('#burger').onclick = () => document.body.classList.toggle('nav-open');
  $$('.links a').forEach((a) => a.addEventListener('click', () => document.body.classList.remove('nav-open')));
}

function mountFoot() {
  const host = $('#foot') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'foot' }));
  host.outerHTML = `<footer class="foot"><div class="wrap foot-in">
    <div class="foot-brand">${LOGO}<span>Body<b>Blueprint</b></span></div>
    <p>General educational wellness information only. Not medical advice.</p>
    <p class="faint">Built with Node.js, SQLite &amp; vanilla JavaScript</p></div></footer>`;
}

function paintAuth(user) {
  const slot = $('#authSlot');
  if (!user) { slot.innerHTML = `<a class="btn btn-sm" href="/login.html">Sign in</a>`; return; }
  slot.innerHTML = `<div class="user"><button class="avatar" id="userBtn" aria-haspopup="true" aria-label="Account menu">${esc(user.name.trim()[0]?.toUpperCase() || '?')}</button>
    <div class="menu" id="userMenu" hidden><div class="menu-head"><strong>${esc(user.name)}</strong><span>${esc(user.email)}</span></div>
    <button class="menu-item" id="logoutBtn">${icon('logout', 16)} Sign out</button></div></div>`;
  $('#userBtn').onclick = (e) => { e.stopPropagation(); $('#userMenu').hidden = !$('#userMenu').hidden; };
  document.addEventListener('click', () => { const m = $('#userMenu'); if (m) m.hidden = true; });
  $('#logoutBtn').onclick = async () => { await api.post('/api/auth/logout'); location.href = '/'; };
}

/** Call once per page. guard=true redirects to the login page when signed out. */
export async function boot({ page, guard = false } = {}) {
  mountNav(page); mountFoot();
  let me = { user: null, demoEnabled: false };
  try { me = await api.get('/api/auth/me'); } catch { /* server down: pages show their own errors */ }
  if (guard && !me.user) {
    location.replace('/login.html?next=' + encodeURIComponent(location.pathname));
    await new Promise(() => {});
  }
  paintAuth(me.user);
  initReveal();
  return me;
}

/* ---------- toasts ---------- */
export function toast(message, type = 'info') {
  let box = $('.toasts');
  if (!box) box = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'toasts', role: 'status', ariaLive: 'polite' }));
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = `${icon(type === 'error' ? 'alert' : type === 'success' ? 'check' : 'info', 18)}<span>${esc(message)}</span>`;
  box.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 3800);
}

/* ---------- motion helpers ---------- */
export function countUp(el, to, { decimals = 0, duration = 900, prefix = '', suffix = '' } = {}) {
  const fmt = (v) => prefix + v.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix;
  const from = Number(el.dataset.v ?? 0) || 0;
  el.dataset.v = to;
  if (reduceMotion() || from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const tick = (t) => {
    const p = Math.min(1, (t - t0) / duration), e = 1 - Math.pow(1 - p, 3);
    el.textContent = fmt(from + (to - from) * e);
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export function initReveal() {
  const els = $$('.reveal:not(.in)');
  if (reduceMotion() || !('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
  const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
  els.forEach((e) => io.observe(e));
}

export function celebrate() {
  if (reduceMotion()) return;
  const box = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'confetti' }));
  const colors = ['#5b8cff', '#2dd4bf', '#a78bfa', '#fbbf24', '#fb7185', '#38bdf8'];
  for (let i = 0; i < 70; i++) {
    const p = document.createElement('i');
    p.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % colors.length]};animation-delay:${Math.random() * 0.5}s;animation-duration:${2 + Math.random() * 1.6}s;--dx:${(Math.random() - 0.5) * 240}px;--rot:${Math.random() * 900}deg;width:${6 + Math.random() * 6}px;height:${8 + Math.random() * 8}px`;
    box.appendChild(p);
  }
  setTimeout(() => box.remove(), 4200);
}

export function setBusy(btn, busy, label) {
  if (!btn) return;
  if (busy) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.classList.add('busy'); if (label) btn.textContent = label; }
  else { btn.disabled = false; btn.classList.remove('busy'); if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
}

export const fmtLong = (d) => new Date(d + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
export const dayShort = (d) => new Date(d + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short' });
export const dayNum = (d) => new Date(d + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
export const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
export const statusColor = (tone) => ({ great: 'var(--green)', good: 'var(--amber)', low: 'var(--rose)' }[tone] || 'var(--muted)');
export const tipIcon = (k) => ({ sleep: 'moon', water: 'droplet', bmi: 'scale', ok: 'sparkles', info: 'info' }[k] || 'info');
