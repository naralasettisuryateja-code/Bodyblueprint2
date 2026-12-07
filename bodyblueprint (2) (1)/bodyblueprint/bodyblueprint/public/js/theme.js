// Runs in <head> before first paint: applies saved theme (no flash) and loads the web font without blocking render.
(function () {
  var t = 'dark';
  try { t = localStorage.getItem('bb-theme') || 'dark'; } catch (e) {}
  document.documentElement.dataset.theme = t;
  var l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap';
  document.head.appendChild(l);
})();
