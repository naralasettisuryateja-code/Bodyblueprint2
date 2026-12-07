// Dependency-free SVG charts: progress ring, BMI gauge, area/bar trend charts with tooltips.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
let uid = 0;
const nid = (p) => `${p}${++uid}`;

/* ---------- progress ring ---------- */
export function ring(host, { size = 200, stroke = 14, from = 'var(--blue)', to = 'var(--teal)' } = {}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, id = nid('rg'), h = size / 2;
  host.innerHTML = `<svg viewBox="0 0 ${size} ${size}" class="ring-svg" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:${from}"/><stop offset="1" style="stop-color:${to}"/></linearGradient></defs>
    <circle class="ring-track" cx="${h}" cy="${h}" r="${r}" stroke-width="${stroke}" fill="none"/>
    <circle class="ring-bar" cx="${h}" cy="${h}" r="${r}" stroke-width="${stroke}" fill="none" stroke="url(#${id})" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c}" transform="rotate(-90 ${h} ${h})"/></svg>`;
  const bar = host.querySelector('.ring-bar');
  return {
    set(pct) {
      bar.getBoundingClientRect(); // flush so the transition runs from the current offset
      bar.style.strokeDashoffset = c * (1 - clamp(pct, 0, 100) / 100);
    },
  };
}

/* ---------- BMI gauge ---------- */
const BMI_MIN = 12, BMI_MAX = 40;
export function gauge(host) {
  const R = 118, cx = 150, cy = 150;
  const ang = (b) => Math.PI * (1 - (clamp(b, BMI_MIN, BMI_MAX) - BMI_MIN) / (BMI_MAX - BMI_MIN));
  const pt = (a, r) => [cx + r * Math.cos(a), cy - r * Math.sin(a)];
  const arc = (b1, b2) => { const [x1, y1] = pt(ang(b1), R), [x2, y2] = pt(ang(b2), R); return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${R} ${R} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`; };
  const segs = [[BMI_MIN, 18.5, '#3b82f6'], [18.5, 25, '#22b07d'], [25, 30, '#e8a317'], [30, BMI_MAX, '#dc4b4b']];
  const ticks = [18.5, 25, 30].map((v) => { const [x, y] = pt(ang(v), R + 22); return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="g-tick" text-anchor="middle" dominant-baseline="middle">${v}</text>`; }).join('');
  host.innerHTML = `<svg viewBox="0 0 300 178" class="gauge-svg" role="img" aria-label="BMI gauge">
    ${segs.map(([a, b, col]) => `<path d="${arc(a + 0.12, b - 0.12)}" fill="none" stroke="${col}" stroke-width="18" stroke-linecap="round" opacity=".92"/>`).join('')}
    ${ticks}
    <g class="needle" style="transform:rotate(0deg)"><path d="M${cx - R + 30} ${cy} L${cx} ${cy - 5} L${cx} ${cy + 5} Z" class="needle-shape"/></g>
    <circle cx="${cx}" cy="${cy}" r="9" class="needle-hub"/></svg>`;
  const needle = host.querySelector('.needle');
  return {
    set(bmi) {
      needle.getBoundingClientRect();
      needle.style.transform = `rotate(${(clamp(bmi, BMI_MIN, BMI_MAX) - BMI_MIN) / (BMI_MAX - BMI_MIN) * 180}deg)`;
    },
  };
}

/* ---------- trend charts ---------- */
function autoTicks(maxV, count = 4) {
  const raw = maxV / count, steps = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100];
  const step = steps.find((s) => s >= raw) || 100;
  const top = Math.ceil(maxV / step) * step || step;
  const out = []; for (let v = 0; v <= top + 1e-9; v += step) out.push(+v.toFixed(2));
  return out;
}

/**
 * chart(host, { type: 'area'|'bar', labels, values, color, ticks, band:[lo,hi], goal, format(v), tipLabels })
 * `values` may contain null (no data for that day).
 */
export function chart(host, o) {
  const { type = 'area', labels, values, color = '#5b8cff', band, goal, format = (v) => v, tipLabels = labels, unit = '' } = o;
  const real = values.filter((v) => v != null);
  if (!real.length) {
    host.innerHTML = `<div class="empty">No data in this range yet.<br><small>Log something and your trend will appear here.</small></div>`;
    return;
  }
  const W = Math.max(300, Math.min(640, Math.round(host.clientWidth || 640))), H = o.height || 250, pad = { l: 44, r: 14, t: 16, b: 30 };
  const ticks = o.ticks || autoTicks(Math.max(...real, goal || 0, band ? band[1] : 0));
  const lo = ticks[0], hi = ticks[ticks.length - 1];
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b, n = values.length;
  const x = (i) => type === 'bar' ? pad.l + (iw / n) * (i + 0.5) : pad.l + (n === 1 ? iw / 2 : (iw / (n - 1)) * i);
  const y = (v) => pad.t + ih - ((clamp(v, lo, hi) - lo) / (hi - lo)) * ih;
  const gid = nid('cg');

  let body = '';
  // grid + y labels
  body += ticks.map((t) => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(t)}" y2="${y(t)}" class="c-grid"/><text x="${pad.l - 10}" y="${y(t)}" class="c-axis" text-anchor="end" dominant-baseline="middle">${t}</text>`).join('');
  if (band) body += `<rect x="${pad.l}" y="${y(band[1])}" width="${iw}" height="${y(band[0]) - y(band[1])}" class="c-band"/><text x="${W - pad.r - 6}" y="${y(band[1]) + 13}" class="c-band-label" text-anchor="end">${o.bandLabel || 'target'}</text>`;
  // x labels
  const every = Math.ceil(n / 8);
  body += labels.map((l, i) => (i % every === 0 || i === n - 1) && (n <= 8 || n - 1 - i >= every / 2 || i === n - 1) ? `<text x="${x(i)}" y="${H - 8}" class="c-axis" text-anchor="middle">${l}</text>` : '').join('');

  if (type === 'bar') {
    const bw = Math.min(40, (iw / n) * 0.58);
    body += values.map((v, i) => {
      if (v == null) return `<rect x="${x(i) - bw / 2}" y="${y(lo) - 4}" width="${bw}" height="4" rx="2" class="c-empty"/>`;
      const inBand = band ? v >= band[0] && v <= band[1] : goal ? v >= goal : true;
      const h = Math.max(4, y(lo) - y(v));
      return `<rect class="c-bar${inBand ? ' ok' : ''}" x="${x(i) - bw / 2}" y="${y(lo) - h}" width="${bw}" height="${h}" rx="7" style="--d:${i * 45}ms;fill:url(#${gid}${inBand ? 'a' : 'b'})"/>`;
    }).join('');
    body = `<defs><linearGradient id="${gid}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity=".45"/></linearGradient>
      <linearGradient id="${gid}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".5"/><stop offset="1" stop-color="${color}" stop-opacity=".18"/></linearGradient></defs>` + body;
  } else {
    // split into runs of consecutive non-null points
    const runs = []; let cur = [];
    values.forEach((v, i) => { if (v == null) { if (cur.length) runs.push(cur); cur = []; } else cur.push([x(i), y(v)]); });
    if (cur.length) runs.push(cur);
    const smooth = (p) => {
      let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
      for (let i = 0; i < p.length - 1; i++) {
        const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
        const lim = (v) => clamp(v, Math.min(p1[1], p2[1]), Math.max(p1[1], p2[1]));
        d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${lim(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${lim(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
      }
      return d;
    };
    const base = y(lo);
    body += `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".38"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>`;
    for (const p of runs) {
      if (p.length > 1) {
        const d = smooth(p);
        body += `<path d="${d} L${p[p.length - 1][0]} ${base} L${p[0][0]} ${base} Z" fill="url(#${gid})" class="c-area"/>`;
        body += `<path d="${d}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" class="c-line" pathLength="1"/>`;
      }
    }
    if (n <= 16) body += values.map((v, i) => v == null ? '' : `<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="var(--card-solid)" stroke="${color}" stroke-width="2.5"/>`).join('');
  }
  if (goal) body += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(goal)}" y2="${y(goal)}" class="c-goal"/><text x="${W - pad.r - 4}" y="${y(goal) - 7}" class="c-goal-label" text-anchor="end">goal ${goal}${unit}</text>`;
  body += `<line class="c-guide" x1="0" x2="0" y1="${pad.t}" y2="${y(lo)}" opacity="0"/><circle class="c-dot" r="6" fill="${color}" stroke="var(--card-solid)" stroke-width="3" opacity="0"/>`;

  host.classList.add('chart');
  host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="chart-svg" role="img" aria-label="${o.label || 'Trend chart'}">${body}</svg><div class="c-tip" role="tooltip"></div>`;

  // tooltip
  const svg = host.querySelector('svg'), tip = host.querySelector('.c-tip'), guide = svg.querySelector('.c-guide'), dot = svg.querySelector('.c-dot');
  const show = (clientX) => {
    const r = svg.getBoundingClientRect(), vx = ((clientX - r.left) / r.width) * W;
    let best = 0, bd = Infinity;
    for (let i = 0; i < n; i++) { const d = Math.abs(x(i) - vx); if (d < bd) { bd = d; best = i; } }
    const v = values[best];
    if (v == null) { tip.style.opacity = 0; guide.setAttribute('opacity', 0); dot.setAttribute('opacity', 0); return; }
    guide.setAttribute('x1', x(best)); guide.setAttribute('x2', x(best)); guide.setAttribute('opacity', 1);
    dot.setAttribute('cx', x(best)); dot.setAttribute('cy', y(v)); dot.setAttribute('opacity', type === 'bar' ? 0 : 1);
    tip.innerHTML = `<span>${tipLabels[best]}</span><b>${format(v)}</b>`;
    const px = (x(best) / W) * r.width;
    tip.style.left = `${clamp(px, 50, r.width - 50)}px`; tip.style.top = `${(y(v) / H) * r.height - 12}px`; tip.style.opacity = 1;
  };
  svg.addEventListener('pointermove', (e) => show(e.clientX));
  svg.addEventListener('pointerdown', (e) => show(e.clientX));
  svg.addEventListener('pointerleave', () => { tip.style.opacity = 0; guide.setAttribute('opacity', 0); dot.setAttribute('opacity', 0); });
}
