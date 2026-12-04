// The castle’s pictures of places and things (./paint.js calls them): a
// landscape (a loch under hills, a moor, a valley, a sea in a storm, a winter
// village, a forest, a ruin, mountains, a river at dusk), a still life (fruit
// and pewter, game, a vanitas, flowers, a kitchen’s things, books and a globe,
// a potion-maker’s shelf), a hunt across country, a feast in a hall. Each is
// built in layers the way a painter builds it: the sky, the far land fading
// into it, the near land in strokes, the dark foreground; or a dark ground, a
// ledge, the things on it lit from the left. Invented places and tables only.
//
//   landscape(g, rnd, w, h, s)   stillLife(…)   hunt(…)   feast(…)
//   s: rules/paintings.js’s subject (theme, sky)

import { blob, css, dab, ellipse, folds, glaze, lay, lift, mix, rgb, shadeEgg } from './brush';
import { head } from './heads';

const SKIES = {
  day: ['#3e6a9a', '#8eb0c8', '#e8dcb8', '#f4ead0'],
  dusk: ['#1e2a4a', '#6a5a7a', '#e0905a', '#f4c880'],
  grey: ['#5a6670', '#8a949a', '#c8c4b4', '#e0d8c4'],
  storm: ['#22282e', '#4a525a', '#9a9a8a', '#d8d0b0'],
  night: ['#080c1a', '#1a2440', '#3a4a6a', '#c8d0e0'],
};

const noise = (rnd) => {
  const ph = Array.from({ length: 6 }, () => rnd() * 100);
  return (x) => Math.sin(x * 0.004 + ph[0]) * 0.5 + Math.sin(x * 0.011 + ph[1]) * 0.28 + Math.sin(x * 0.027 + ph[2]) * 0.14 + Math.sin(x * 0.061 + ph[3]) * 0.08;
};

function sky(g, rnd, w, h, horizon, kind = 'day') {
  const [top, high, low, glow] = SKIES[kind] ?? SKIES.day;
  const grad = g.createLinearGradient(0, 0, 0, horizon);
  grad.addColorStop(0, top);
  grad.addColorStop(0.55, high);
  grad.addColorStop(0.92, low);
  grad.addColorStop(1, glow);
  g.fillStyle = grad;
  g.fillRect(0, 0, w, horizon + 4);
  if (kind === 'night') {
    for (let i = 0; i < 120; i++) ellipse(g, rnd() * w, rnd() * horizon * 0.8, 0.8 + rnd() * 1.4, 0.8 + rnd() * 1.4, '#f4f0e0', 0.3 + rnd() * 0.6);
    const mx = w * (0.2 + rnd() * 0.6);
    blob(g, mx, horizon * 0.25, 90, '#c8d0e0', 0.35);
    ellipse(g, mx, horizon * 0.25, 22, 22, '#f0ecd8');
  }
  // the clouds: lit above, grey under, laid in loose horizontal strokes
  const n = kind === 'storm' ? 16 : kind === 'grey' ? 14 : kind === 'night' ? 4 : 9;
  for (let i = 0; i < n; i++) {
    const cx = rnd() * w;
    const cy = horizon * (0.12 + rnd() * 0.6);
    const cw = 80 + rnd() * 220;
    const ch = cw * (0.18 + rnd() * 0.15);
    const litC = kind === 'dusk' ? mix(glow, '#ffffff', 0.2) : kind === 'storm' ? '#a8a49a' : kind === 'night' ? '#3a4660' : '#f8f2e4';
    const dark = kind === 'dusk' ? mix(top, high, 0.6) : kind === 'storm' ? '#1a1e24' : mix(high, '#5a6070', 0.5);
    for (let k = 0; k < 9; k++) glaze(g, cx + (rnd() - 0.5) * cw, cy + (rnd() - 0.3) * ch, cw * (0.25 + rnd() * 0.2), ch * (0.4 + rnd() * 0.3), dark, 0.35);
    for (let k = 0; k < 9; k++) glaze(g, cx + (rnd() - 0.5) * cw * 0.9, cy - ch * 0.25 + (rnd() - 0.5) * ch * 0.6, cw * (0.2 + rnd() * 0.15), ch * (0.3 + rnd() * 0.2), litC, 0.45);
    lay(g, rnd, { box: [cx - cw * 0.6, cy - ch * 0.6, cx + cw * 0.6, cy + ch * 0.5], n: 26, len: 40, wid: 8, a: 0.22, ang: () => 0.05, colour: (x, y) => mix(litC, dark, Math.max(0, Math.min(1, (y - cy + ch * 0.4) / ch))) });
  }
  lay(g, rnd, { box: [0, 0, w, horizon], n: 200, len: 70, wid: 18, a: 0.12, ang: () => 0.04, colour: (x, y) => mix(top, low, y / horizon) });
}

// a band of land: its top a ridge from the noise, filled, then stroked in its own colours
function ridge(g, rnd, w, h, { base, amp, colour, haze = null, hazeK = 0, n = 220, len = 40, strokes = true, peaks = 1 }) {
  const f = noise(rnd);
  const col = haze ? mix(colour, haze, hazeK) : rgb(colour);
  const top = (x) => base - amp * (0.5 + 0.5 * f(x * peaks));
  const path = (p) => {
    p.moveTo(0, h + 2);
    for (let x = 0; x <= w; x += 6) p.lineTo(x, top(x));
    p.lineTo(w, h + 2);
    p.closePath();
  };
  g.beginPath();
  path(g);
  g.fillStyle = css(col);
  g.fill();
  if (strokes)
    lay(g, rnd, { path, box: [0, base - amp, w, h], n, len, wid: len * 0.25, a: 0.5, ang: (x) => Math.atan((top(x + 4) - top(x - 4)) / 8) * 0.6, colour: (x, y) => mix(lift(col, 1.18), lift(col, 0.72), Math.min(1, Math.max(0, (y - top(x)) / (amp + 60)) + (x / w - 0.5) * 0.3)) });
  return top;
}

export function tree(g, rnd, x, y, s, { leaf = '#3a5a2a', bare = false, snow = false, conifer = false } = {}) {
  g.strokeStyle = css('#2a1e14');
  g.lineCap = 'round';
  g.lineWidth = s * 0.08;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + s * 0.03, y - s * 0.6);
  g.stroke();
  if (bare) {
    const branch = (bx, by, a, l, d) => {
      if (d > 4 || l < 3) return;
      const ex = bx + Math.cos(a) * l;
      const ey = by + Math.sin(a) * l;
      g.lineWidth = Math.max(0.6, s * 0.05 * (1 - d * 0.2));
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(ex, ey);
      g.stroke();
      branch(ex, ey, a - 0.4 - rnd() * 0.3, l * 0.7, d + 1);
      branch(ex, ey, a + 0.4 + rnd() * 0.3, l * 0.7, d + 1);
    };
    branch(x, y - s * 0.5, -Math.PI / 2, s * 0.35, 0);
    if (snow) for (let i = 0; i < 20; i++) dab(g, x + (rnd() - 0.5) * s * 0.8, y - s * (0.6 + rnd() * 0.5), s * 0.08, 1.5, 0, '#f0f0f4', 0.8, rnd);
    return;
  }
  const c = rgb(leaf);
  if (conifer) {
    for (let k = 0; k < 6; k++) {
      const ty = y - s * (0.3 + k * 0.16);
      const tw = s * (0.4 - k * 0.055);
      g.beginPath();
      g.moveTo(x - tw, ty);
      g.lineTo(x, ty - s * 0.28);
      g.lineTo(x + tw, ty);
      g.closePath();
      g.fillStyle = css(mix(lift(c, 0.5), c, k / 6));
      g.fill();
      if (snow) {
        g.strokeStyle = css('#e8ecf0', 0.8);
        g.lineWidth = s * 0.02;
        g.beginPath();
        g.moveTo(x - tw * 0.8, ty - s * 0.03);
        g.lineTo(x, ty - s * 0.25);
        g.stroke();
      }
    }
    return;
  }
  // a crown in clumps: dark inside, lit on the left and the top
  for (let k = 0; k < 5; k++) {
    const cx = x + (rnd() - 0.5) * s * 0.55;
    const cy = y - s * (0.75 + rnd() * 0.45);
    const r = s * (0.22 + rnd() * 0.14);
    const form = shadeEgg(cx, cy, r, r * 0.85, [lift(c, 1.5), c, lift(c, 0.35)]);
    lay(g, rnd, { path: (p) => p.ellipse(cx, cy, r, r * 0.85, 0, 0, Math.PI * 2), box: [cx - r, cy - r, cx + r, cy + r], n: Math.max(12, Math.round(r * 1.2)), len: r * 0.35, wid: r * 0.2, a: 0.9, ang: () => rnd() * 3, colour: form });
  }
}

function tower(g, rnd, x, y, s, { stone = '#6a6258', ruin = false } = {}) {
  const c = rgb(stone);
  const w0 = s * 0.28;
  const ht = s * (ruin ? 0.9 : 1.2);
  const body = (p) => {
    p.moveTo(x - w0, y);
    p.lineTo(x - w0, y - ht);
    if (ruin) {
      for (let i = 0; i <= 6; i++) p.lineTo(x - w0 + (i / 6) * w0 * 2, y - ht + (i % 2 ? s * 0.05 : 0) + Math.sin(i * 2.1) * s * 0.12 + (i > 3 ? s * 0.2 : 0));
    } else for (let i = 0; i <= 6; i++) p.lineTo(x - w0 + (i / 6) * w0 * 2, y - ht - (i % 2 ? s * 0.06 : 0));
    p.lineTo(x + w0, y);
    p.closePath();
  };
  g.beginPath();
  body(g);
  g.fillStyle = css(c);
  g.fill();
  lay(g, rnd, { path: body, box: [x - w0, y - ht - s * 0.1, x + w0, y], n: 60, len: s * 0.08, wid: s * 0.03, a: 0.7, ang: () => 0, colour: (px) => (px < x ? lift(c, 1.25) : lift(c, 0.6)) });
  if (!ruin) {
    g.fillStyle = css(lift(c, 0.5));
    g.beginPath();
    g.moveTo(x - w0 * 1.1, y - ht);
    g.lineTo(x, y - ht - s * 0.45);
    g.lineTo(x + w0 * 1.1, y - ht);
    g.fill();
  }
  for (let i = 0; i < 3; i++) ellipse(g, x - w0 * 0.3 + (i % 2) * w0 * 0.6, y - ht * (0.3 + i * 0.22), s * 0.02, s * 0.04, '#140e0a');
}

function water(g, rnd, w, y0, y1, skyKind) {
  const [top, high, low, glow] = SKIES[skyKind] ?? SKIES.day;
  const grad = g.createLinearGradient(0, y0, 0, y1);
  grad.addColorStop(0, low);
  grad.addColorStop(0.3, high);
  grad.addColorStop(1, css(lift(top, 0.7)));
  g.fillStyle = grad;
  g.fillRect(0, y0, w, y1 - y0);
  lay(g, rnd, { box: [0, y0, w, y1], n: 360, len: 50, wid: 4, a: 0.45, ang: () => 0, colour: (x, y) => (rnd() < 0.15 ? glow : mix(high, top, (y - y0) / (y1 - y0))) });
}

const SNOW = '#e8e6e0';

export function landscape(g, rnd, w, h, s) {
  const theme = s.theme ?? 'loch';
  const kind = s.sky ?? 'day';
  const horizon = h * (theme === 'mountains' ? 0.55 : theme === 'sea' ? 0.5 : 0.48);
  sky(g, rnd, w, h, horizon, kind);
  const hz = (SKIES[kind] ?? SKIES.day)[2];
  const green = theme === 'moor' ? '#5a5232' : theme === 'winter' ? SNOW : '#4a5a2e';
  if (theme === 'sea') {
    water(g, rnd, w, horizon, h, kind);
    // the waves: rows of crests, bigger nearer
    for (let row = 0; row < 14; row++) {
      const y = horizon + (h - horizon) * Math.pow(row / 14, 1.6);
      const amp = 2 + row * 2.2;
      for (let x = -40; x < w; x += 30 + row * 8) {
        dab(g, x + rnd() * 20, y, 20 + row * 6, 1 + row * 0.3, -0.1, '#e8e4d8', kind === 'storm' ? 0.5 : 0.3, rnd);
        glaze(g, x + 10, y + amp, 20 + row * 5, amp * 0.6, '#1a2228', 0.35);
      }
    }
    // a ship under sail, heeled over
    const sx = w * (0.35 + rnd() * 0.3);
    const sy = horizon + (h - horizon) * 0.32;
    g.save();
    g.translate(sx, sy);
    g.rotate(kind === 'storm' ? -0.15 : -0.04);
    g.fillStyle = css('#2a1a10');
    g.beginPath();
    g.moveTo(-70, 0);
    g.lineTo(80, -4);
    g.lineTo(60, 22);
    g.lineTo(-55, 22);
    g.closePath();
    g.fill();
    for (const [mx, mh] of [[-30, 120], [15, 150], [55, 100]]) {
      g.fillStyle = css('#2a1e14');
      g.fillRect(mx, -mh, 3, mh);
      for (let k = 0; k < 3; k++) {
        const sw = 30 - k * 5;
        g.beginPath();
        g.moveTo(mx - sw, -mh + 10 + k * 35);
        g.quadraticCurveTo(mx + 8, -mh + 25 + k * 35, mx + sw, -mh + 10 + k * 35);
        g.lineTo(mx + sw - 2, -mh + 38 + k * 35);
        g.quadraticCurveTo(mx + 6, -mh + 50 + k * 35, mx - sw + 2, -mh + 38 + k * 35);
        g.closePath();
        g.fillStyle = css(mix('#e8dcc0', '#8a8070', 0.2 + k * 0.1));
        g.fill();
      }
    }
    g.restore();
    // a headland on one side
    const side = rnd() < 0.5 ? 0 : 1;
    g.fillStyle = css('#2a2620');
    g.beginPath();
    g.moveTo(side * w, horizon - 60);
    g.quadraticCurveTo(side ? w * 0.75 : w * 0.25, horizon - 20, side ? w * 0.68 : w * 0.32, horizon + 10);
    g.lineTo(side * w, horizon + 10);
    g.fill();
    return;
  }
  // the far hills fading into the sky, then the nearer land
  const peaks = theme === 'mountains' ? 2.4 : 1;
  ridge(g, rnd, w, h, { base: horizon + 8, amp: theme === 'mountains' ? h * 0.32 : h * 0.12, colour: '#4a5a70', haze: hz, hazeK: 0.55, n: 120, peaks });
  const mid = ridge(g, rnd, w, h, { base: horizon + h * 0.06, amp: h * 0.09, colour: theme === 'winter' ? '#c8ccd4' : '#5a6a48', haze: hz, hazeK: 0.3, n: 200 });
  if (theme === 'loch' || theme === 'river' || theme === 'mountains') {
    const y0 = horizon + h * 0.07;
    const y1 = theme === 'river' ? y0 + h * 0.08 : y0 + h * 0.14;
    water(g, rnd, w, y0, y1, kind);
  }
  if (theme === 'ruin' || theme === 'loch' || theme === 'valley') tower(g, rnd, w * (0.55 + rnd() * 0.3), mid(w * 0.7) + 6, h * 0.12, { ruin: theme === 'ruin' });
  const near = ridge(g, rnd, w, h, { base: h * 0.82, amp: h * 0.12, colour: green, n: 520, len: 50 });
  if (theme === 'winter') {
    // a village of cottages, roofs under snow, smoke going up
    for (let i = 0; i < 6; i++) {
      const x = w * (0.15 + i * 0.13) + (rnd() - 0.5) * 30;
      const y = near(x) + 30 + rnd() * 30;
      g.fillStyle = css('#5a4a3a');
      g.fillRect(x - 28, y - 30, 56, 30);
      g.fillStyle = css(SNOW);
      g.beginPath();
      g.moveTo(x - 34, y - 28);
      g.lineTo(x, y - 58);
      g.lineTo(x + 34, y - 28);
      g.fill();
      ellipse(g, x - 10, y - 14, 5, 6, '#f0c060');
      for (let k = 0; k < 6; k++) glaze(g, x + 18 + k * 4, y - 70 - k * 14, 10 + k * 3, 6 + k * 2, '#c8c4c0', 0.25);
    }
  }
  // trees on the near land and the foreground dark under them
  const nTrees = theme === 'forest' ? 26 : theme === 'moor' ? 3 : 8;
  for (let i = 0; i < nTrees; i++) {
    const x = rnd() * w;
    tree(g, rnd, x, near(x) + 10 + rnd() * 40, h * (0.12 + rnd() * 0.18), { leaf: theme === 'winter' ? '#2a3a2a' : rnd() < 0.5 ? '#3a5028' : '#4a5a2a', bare: theme === 'winter' && rnd() < 0.6, conifer: theme === 'winter' || (theme === 'mountains' && rnd() < 0.7), snow: theme === 'winter' });
  }
  if (theme === 'forest') {
    // a stag in the glade’s light
    blob(g, w * 0.5, h * 0.8, 160, '#e8d8a0', 0.3);
    const x = w * 0.5;
    const y = h * 0.86;
    ellipse(g, x, y - 34, 34, 16, '#6a4a2a');
    for (const lx of [-24, -14, 18, 26]) {
      g.fillStyle = css('#4a3020');
      g.fillRect(x + lx, y - 24, 4, 26);
    }
    ellipse(g, x + 36, y - 56, 9, 14, '#6a4a2a', 1, -0.5);
    g.strokeStyle = css('#3a2a1a');
    g.lineWidth = 2;
    for (const sd of [-1, 1]) {
      g.beginPath();
      g.moveTo(x + 38, y - 68);
      g.lineTo(x + 38 + sd * 14, y - 96);
      g.lineTo(x + 38 + sd * 24, y - 104);
      g.moveTo(x + 38 + sd * 8, y - 84);
      g.lineTo(x + 38 + sd * 18, y - 86);
      g.stroke();
    }
  }
  // the foreground: dark earth and grass, a figure or two on the path, small
  const fore = (p) => {
    p.moveTo(0, h);
    p.lineTo(0, h * 0.9);
    p.quadraticCurveTo(w * 0.3, h * 0.86, w * 0.55, h * 0.94);
    p.quadraticCurveTo(w * 0.8, h * 0.98, w, h * 0.9);
    p.lineTo(w, h);
  };
  g.beginPath();
  fore(g);
  g.fillStyle = css(theme === 'winter' ? '#b8b8b8' : '#2a2618');
  g.fill();
  lay(g, rnd, { path: fore, box: [0, h * 0.84, w, h], n: 200, len: 30, wid: 4, a: 0.7, ang: () => -Math.PI / 2 + (rnd() - 0.5) * 0.8, colour: () => (theme === 'winter' ? mix('#f0f0f0', '#8a8a90', rnd()) : mix('#1a160e', '#6a6a3a', rnd() * 0.7)) });
  if (theme !== 'forest') {
    const fx = w * (0.3 + rnd() * 0.4);
    const fy = near(fx) + 40;
    ellipse(g, fx, fy - 18, 6, 16, '#3a2a2a');
    ellipse(g, fx, fy - 38, 5, 5, '#c8a080');
    ellipse(g, fx + 3, fy - 21, 3, 9, '#8a2020', 0.9);
  }
}

// ── still lifes
function ball(g, rnd, x, y, r, colour, { shine = 0.8 } = {}) {
  const c = rgb(colour);
  ellipse(g, x, y, r, r, lift(c, 0.6));
  lay(g, rnd, { path: (p) => p.arc(x, y, r, 0, Math.PI * 2), box: [x - r, y - r, x + r, y + r], n: Math.max(12, Math.round(r * 1.4)), len: r * 0.5, wid: r * 0.2, a: 0.9, ang: (px, py) => Math.atan2(py - y, px - x) + Math.PI / 2, colour: shadeEgg(x, y, r, r, [lift(c, 1.45), c, lift(c, 0.28)]) });
  ellipse(g, x - r * 0.38, y - r * 0.4, r * 0.14, r * 0.1, '#fff8e8', shine);
}

// a vessel turned on a lathe: its half-widths up its height, shaded as a cylinder lit from the left
function vessel(g, rnd, x, y, prof, colour, { metal = false, glass = false, liquid = null } = {}) {
  const c = rgb(colour);
  const hgt = prof.length - 1;
  const step = prof.step ?? 12;
  const path = (p) => {
    p.moveTo(x - prof[0], y);
    prof.forEach((r, i) => p.lineTo(x - r, y - i * step));
    for (let i = hgt; i >= 0; i--) p.lineTo(x + prof[i], y - i * step);
    p.closePath();
  };
  const maxR = Math.max(...prof);
  if (glass) {
    g.beginPath();
    path(g);
    g.fillStyle = css(c, 0.25);
    g.fill();
    if (liquid) {
      g.save();
      g.beginPath();
      path(g);
      g.clip();
      g.fillStyle = css(liquid, 0.85);
      g.fillRect(x - maxR, y - hgt * step * 0.5, maxR * 2, hgt * step * 0.5);
      glaze(g, x + maxR * 0.3, y - hgt * step * 0.25, maxR * 0.5, hgt * step * 0.2, lift(liquid, 1.6), 0.5);
      g.restore();
    }
    g.strokeStyle = css('#e8f0f0', 0.5);
    g.lineWidth = 1.5;
    g.beginPath();
    path(g);
    g.stroke();
    dab(g, x - maxR * 0.5, y - hgt * step * 0.55, hgt * step * 0.4, 3, Math.PI / 2, '#ffffff', 0.7, rnd);
    return;
  }
  const colourAt = (px) => {
    const u = (px - x) / maxR;
    if (metal) {
      const band = Math.sin((u + 0.4) * 3.2);
      return band > 0.85 ? lift(c, 1.9) : mix(lift(c, 0.3), lift(c, 1.25), (band + 1) / 2);
    }
    return mix(lift(c, 1.4), lift(c, 0.35), Math.max(0, Math.min(1, (u + 0.6) / 1.4)));
  };
  g.beginPath();
  path(g);
  g.fillStyle = css(c);
  g.fill();
  lay(g, rnd, { path, box: [x - maxR, y - hgt * step, x + maxR, y], n: 40 + hgt * 6, len: step * 1.4, wid: maxR * 0.15, a: 0.9, ang: () => Math.PI / 2, colour: (px) => colourAt(px) });
  ellipse(g, x, y - hgt * step, prof[hgt], prof[hgt] * 0.22, lift(c, 0.3));
}

function ledge(g, rnd, w, h, y, { top = '#5a3a24', face = '#3a2414', cloth = null }) {
  g.fillStyle = css(top);
  g.fillRect(0, y, w, h * 0.05);
  lay(g, rnd, { path: (p) => p.rect(0, y, w, h * 0.05), box: [0, y, w, y + h * 0.05], n: 80, len: 60, wid: 6, a: 0.6, ang: () => 0, colour: (x) => mix(lift(top, 1.3), lift(top, 0.6), x / w) });
  g.fillStyle = css(face);
  g.fillRect(0, y + h * 0.05, w, h);
  lay(g, rnd, { path: (p) => p.rect(0, y + h * 0.05, w, h), box: [0, y + h * 0.05, w, h], n: 120, len: 120, wid: 14, a: 0.15, ang: () => 0, colour: () => mix(face, '#000', rnd() * 0.3) });
  if (cloth) {
    const x0 = w * (0.05 + rnd() * 0.15);
    const path = (p) => {
      p.moveTo(x0, y - 2);
      p.lineTo(x0 + w * 0.34, y - 2);
      p.quadraticCurveTo(x0 + w * 0.3, y + h * 0.12, x0 + w * 0.26, h);
      p.lineTo(x0 + w * 0.1, h);
      p.quadraticCurveTo(x0 + w * 0.05, y + h * 0.1, x0, y - 2);
    };
    g.beginPath();
    path(g);
    g.fillStyle = css(lift(cloth, 0.6));
    g.fill();
    folds(g, rnd, { path, box: [x0, y, x0 + w * 0.34, h], cloth, n: 360, wid: 8, len: 60, fold: 4, sheen: 0.4 });
  }
}

export function stillLife(g, rnd, w, h, s) {
  const theme = s.theme ?? 'fruit';
  const tone = '#2a2018';
  const glow = g.createRadialGradient(w * 0.3, h * 0.3, 10, w * 0.5, h * 0.5, w * 0.9);
  glow.addColorStop(0, css('#5a4430'));
  glow.addColorStop(0.5, css(tone));
  glow.addColorStop(1, css('#0e0a06'));
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);
  lay(g, rnd, { box: [0, 0, w, h], n: 260, len: 110, wid: 30, a: 0.12, ang: () => -0.5, colour: () => mix(tone, '#6a5030', rnd() * 0.5) });
  const y = h * 0.72;
  ledge(g, rnd, w, h, y, { cloth: theme === 'fruit' || theme === 'flowers' ? (rnd() < 0.5 ? '#e8e0d0' : '#6a1a1a') : theme === 'game' ? '#2a3a5a' : null, top: theme === 'kitchen' ? '#6a6058' : '#5a3a24', face: theme === 'kitchen' ? '#3a3430' : '#3a2414' });
  const cx = w * 0.5;
  // (the things themselves painted at over half again their drawn size, about the ledge’s middle, so they fill the picture)
  g.save();
  g.translate(cx, y);
  g.scale(1.6, 1.6);
  g.translate(-cx, -y);
  if (theme === 'fruit' || theme === 'kitchen') {
    vessel(g, rnd, cx + w * 0.18, y + 2, theme === 'kitchen' ? [60, 66, 68, 66, 60, 50, 40, 32] : [30, 40, 46, 48, 44, 34, 24, 20, 22, 26, 22], theme === 'kitchen' ? '#b0643a' : '#8d8f92', { metal: true });
    // (a plate tipped toward us, a basket of fruit, a lemon half-peeled)
    ellipse(g, cx - w * 0.15, y + 2, w * 0.18, h * 0.025, '#6a6a6c');
    const fruit = theme === 'kitchen' ? ['#c8a060', '#d8b880', '#8a4a2a', '#e8d8a0'] : ['#a8321e', '#c8a032', '#6a8a2a', '#e0c040', '#8a2a2a'];
    for (let i = 0; i < 9; i++) ball(g, rnd, cx - w * 0.28 + (i % 5) * w * 0.07 + (rnd() - 0.5) * 12, y - 26 - Math.floor(i / 5) * 46 - rnd() * 10, 26 + rnd() * 14, fruit[i % fruit.length]);
    if (theme === 'fruit') for (let i = 0; i < 16; i++) ball(g, rnd, cx + w * 0.02 + (i % 4) * 14, y - 14 - Math.floor(i / 4) * 14, 9, '#4a2a4a', { shine: 0.9 });
    else {
      g.fillStyle = css('#c89a58');
      g.beginPath();
      g.ellipse(cx - w * 0.35, y - 30, 80, 34, -0.1, 0, Math.PI * 2);
      g.fill();
      lay(g, rnd, { path: (p) => p.ellipse(cx - w * 0.35, y - 30, 80, 34, -0.1, 0, Math.PI * 2), box: [cx - w * 0.35 - 80, y - 64, cx - w * 0.35 + 80, y + 4], n: 80, len: 30, wid: 10, a: 0.7, ang: () => 0, colour: shadeEgg(cx - w * 0.35, y - 30, 80, 34, ['#f0d090', '#c08a48', '#5a3a1a']) });
    }
  } else if (theme === 'game') {
    // a brace of birds hung by their feet, a hare laid on the ledge
    for (const bx of [cx - w * 0.15, cx + w * 0.05]) {
      g.strokeStyle = css('#3a2a1a');
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(bx, 0);
      g.lineTo(bx, h * 0.15);
      g.stroke();
      const c = bx < cx ? '#6a5a4a' : '#7a4a2a';
      const body = (p) => p.ellipse(bx, h * 0.32, w * 0.05, h * 0.15, 0.1, 0, Math.PI * 2);
      lay(g, rnd, { path: body, box: [bx - w * 0.06, h * 0.15, bx + w * 0.06, h * 0.48], n: 200, len: 14, wid: 4, a: 0.9, ang: () => Math.PI / 2, colour: shadeEgg(bx, h * 0.32, w * 0.05, h * 0.15, [lift(c, 1.5), c, lift(c, 0.3)]) });
      ellipse(g, bx + 4, h * 0.5, 12, 10, '#2a3a3a');
      if (bx > cx) ellipse(g, bx + 4, h * 0.47, 10, 4, '#e8e8e0');
    }
    const hare = (p) => p.ellipse(cx + w * 0.1, y - 26, w * 0.22, 32, 0, 0, Math.PI * 2);
    lay(g, rnd, { path: hare, box: [cx - w * 0.12, y - 58, cx + w * 0.32, y + 6], n: 400, len: 14, wid: 3, a: 0.9, ang: () => 0.1, colour: shadeEgg(cx + w * 0.1, y - 26, w * 0.22, 32, ['#c8a880', '#8a6a4a', '#3a2a1a']) });
    ellipse(g, cx - w * 0.14, y - 30, 30, 22, '#8a6a4a');
    ellipse(g, cx - w * 0.2, y - 20, 50, 8, '#7a5a3a', 1, 0.2);
  } else if (theme === 'vanitas') {
    // a skull on a closed book, a candle guttered out, an hourglass, a watch
    g.fillStyle = css('#4a2014');
    g.fillRect(cx - w * 0.22, y - 50, w * 0.34, 50);
    g.fillStyle = css('#e8dcc0');
    g.fillRect(cx - w * 0.21, y - 12, w * 0.32, 8);
    ball(g, rnd, cx - w * 0.05, y - 120, 70, '#d8ccb0', { shine: 0.4 });
    ellipse(g, cx - w * 0.05 - 26, y - 116, 18, 16, '#1a1208');
    ellipse(g, cx - w * 0.05 + 24, y - 116, 16, 15, '#1a1208');
    g.fillStyle = css('#b8a888');
    g.fillRect(cx - w * 0.05 - 30, y - 70, 60, 20);
    vessel(g, rnd, cx + w * 0.2, y + 2, [16, 16, 12, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10], '#efe6d2');
    vessel(g, rnd, cx - w * 0.24, y + 2, Object.assign([30, 26, 10, 26, 30], { step: 30 }), '#e0e8e8', { glass: true, liquid: '#d8c090' });
  } else if (theme === 'flowers') {
    vessel(g, rnd, cx, y + 2, [36, 44, 48, 46, 38, 28, 22, 24, 30], '#3a4a5a', { metal: false });
    const cols = ['#c83a3a', '#f0e8d8', '#e8a030', '#8a3a7a', '#e87080', '#f4d060'];
    for (let i = 0; i < 26; i++) {
      const a = -Math.PI / 2 + (rnd() - 0.5) * 2.2;
      const l = 120 + rnd() * 170;
      const fx = cx + Math.cos(a) * l * 0.9;
      const fy = y - 100 + Math.sin(a) * l;
      g.strokeStyle = css('#2a4a1a');
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx, y - 100);
      g.quadraticCurveTo(cx + (fx - cx) * 0.3, fy + 60, fx, fy);
      g.stroke();
      ellipse(g, (cx + fx) / 2 + 10, (y - 100 + fy) / 2, 16, 6, '#3a5a2a', 0.9, a);
      const c = cols[i % cols.length];
      const r = 14 + rnd() * 16;
      for (let k = 0; k < 7; k++) {
        const pa = (k / 7) * Math.PI * 2 + rnd();
        ellipse(g, fx + Math.cos(pa) * r * 0.5, fy + Math.sin(pa) * r * 0.5, r * 0.55, r * 0.35, k % 2 ? c : lift(c, 1.25), 0.9, pa);
      }
      ellipse(g, fx, fy, r * 0.25, r * 0.25, lift(c, 0.5));
    }
    for (let i = 0; i < 3; i++) ellipse(g, cx + w * (0.2 + i * 0.06), y - 4, 12, 7, cols[i], 0.9, rnd());
  } else if (theme === 'books') {
    const colours = ['#5a1a14', '#2a3a1a', '#1a2a4a', '#6a4a1a', '#3a1a2a'];
    for (let i = 0; i < 6; i++) {
      const bw = w * (0.3 - i * 0.02);
      const bh = 26 + rnd() * 14;
      const by = y - (i + 1) * 34;
      g.fillStyle = css(colours[i % 5]);
      g.fillRect(cx - w * 0.28 + (rnd() - 0.5) * 20, by, bw * 0.8, bh);
      g.fillStyle = css('#e0d4b4');
      g.fillRect(cx - w * 0.28 + bw * 0.8 - 10, by + 4, 8, bh - 8);
      g.fillStyle = css('#c8a040', 0.8);
      g.fillRect(cx - w * 0.28, by + bh * 0.45, bw * 0.2, 3);
    }
    // a globe on its stand
    const gx = cx + w * 0.17;
    const gy = y - 150;
    ball(g, rnd, gx, gy, 90, '#b89a5a', { shine: 0.5 });
    g.strokeStyle = css('#4a6a5a', 0.6);
    g.lineWidth = 3;
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      g.ellipse(gx, gy, 90 * Math.abs(Math.cos(k * 0.6 + 0.3)), 90, 0, 0, Math.PI * 2);
      g.stroke();
    }
    g.strokeStyle = css('#8a6a2a');
    g.lineWidth = 6;
    g.beginPath();
    g.arc(gx, gy, 100, Math.PI * 0.6, Math.PI * 2.4);
    g.stroke();
    g.fillStyle = css('#3a2414');
    g.fillRect(gx - 8, gy + 100, 16, y - gy - 100);
  } else if (theme === 'potions') {
    const liquids = ['#3a8a4a', '#8a2a6a', '#c8a020', '#2a6a9a', '#a83a1a'];
    const shapes = [[22, 34, 36, 30, 12, 10, 12], [40, 46, 44, 30, 14, 12], [18, 18, 18, 18, 18, 18, 14, 10, 12], [30, 34, 34, 34, 30, 10, 10], [36, 30, 22, 12, 10]];
    shapes.forEach((p, i) => vessel(g, rnd, w * (0.24 + i * 0.12), y + 2, Object.assign(p, { step: 20 }), '#d8e8e0', { glass: true, liquid: liquids[i] }));
    vessel(g, rnd, w * 0.56, y + 2, [40, 50, 52, 48], '#6a6a64');
  }
  g.restore();
}

// ── a hunt across open country: riders, hounds running, a stag ahead of them
export function hunt(g, rnd, w, h, s) {
  landscape(g, rnd, w, h, { theme: 'valley', sky: s.sky ?? 'day' });
  const ground = h * 0.86;
  const horseAt = (x, y, k, coat, rider) => {
    const sc = h * 0.11 * k;
    ellipse(g, x, y + sc * 0.62, sc * 0.6, sc * 0.08, '#000', 0.3);
    for (const [lx, ph] of [[-0.4, 0.6], [-0.25, -0.5], [0.3, 0.8], [0.45, -0.3]]) {
      g.strokeStyle = css(lift(coat, 0.6));
      g.lineWidth = sc * 0.07;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x + lx * sc, y + sc * 0.1);
      g.lineTo(x + lx * sc + Math.sin(ph) * sc * 0.25, y + sc * 0.4);
      g.lineTo(x + lx * sc + Math.sin(ph) * sc * 0.4, y + sc * 0.6);
      g.stroke();
    }
    ball(g, rnd, x, y, sc * 0.28, coat, { shine: 0.2 });
    ellipse(g, x, y, sc * 0.5, sc * 0.2, coat);
    ellipse(g, x + sc * 0.5, y - sc * 0.22, sc * 0.1, sc * 0.24, coat, 1, -0.9);
    ellipse(g, x + sc * 0.68, y - sc * 0.36, sc * 0.16, sc * 0.08, coat, 1, 0.4);
    glaze(g, x - sc * 0.1, y - sc * 0.08, sc * 0.3, sc * 0.08, lift(coat, 1.5), 0.6);
    if (rider) {
      ellipse(g, x - sc * 0.02, y - sc * 0.3, sc * 0.11, sc * 0.2, rider);
      ellipse(g, x, y - sc * 0.55, sc * 0.065, sc * 0.075, '#d8a888');
      ellipse(g, x, y - sc * 0.61, sc * 0.08, sc * 0.03, '#1a1410');
      g.fillStyle = css('#1a1410');
      g.fillRect(x - sc * 0.05, y - sc * 0.7, sc * 0.1, sc * 0.09);
    }
  };
  // the stag well ahead, then the hounds, then the field
  const sx = w * 0.82;
  ellipse(g, sx, ground - 30, 30, 13, '#7a5030');
  for (const lx of [-20, -8, 14, 24]) dab(g, sx + lx, ground - 12, 26, 3, Math.PI / 2 + (lx < 0 ? 0.5 : -0.5), '#5a3a20', 1, rnd);
  ellipse(g, sx + 32, ground - 48, 8, 12, '#7a5030', 1, -0.6);
  g.strokeStyle = css('#3a2a1a');
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(sx + 32, ground - 58);
  g.lineTo(sx + 22, ground - 84);
  g.moveTo(sx + 32, ground - 58);
  g.lineTo(sx + 44, ground - 82);
  g.stroke();
  for (let i = 0; i < 9; i++) {
    const x = w * (0.46 + rnd() * 0.24);
    const y = ground - 10 + rnd() * 18;
    const c = rnd() < 0.5 ? '#e8e0d0' : '#8a5a30';
    ellipse(g, x, y, 18, 6, c);
    ellipse(g, x + 18, y - 5, 6, 5, c);
    ellipse(g, x + 8, y - 2, 6, 4, '#3a2a1a', 0.6);
    dab(g, x - 8, y + 8, 14, 2, 2.3, c, 1, rnd);
    dab(g, x + 10, y + 8, 14, 2, 0.8, c, 1, rnd);
  }
  const coats = ['#5a3a22', '#2a1e14', '#8a6a48', '#c8c0b0', '#6a4024'];
  const riders = ['#8a1a1a', '#1e2e4a', '#24402a', '#8a1a1a', '#2a1a14'];
  for (let i = 0; i < 5; i++) horseAt(w * (0.12 + i * 0.07) + rnd() * 20, ground - 40 - (i % 2) * 18, 1 - i * 0.06, coats[i], riders[i]);
}

// ── a feast in a hall: a long table under candles, the diners along it, a dish carried in
export function feast(g, rnd, w, h, s) {
  const wall = s.tone ?? '#2a1e14';
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, css(lift(wall, 0.6)));
  grad.addColorStop(0.6, css(lift(wall, 1.4)));
  grad.addColorStop(1, css(lift(wall, 0.4)));
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  // arches along the back wall, a window in each
  for (let i = 0; i < 5; i++) {
    const ax = w * (0.1 + i * 0.2);
    g.fillStyle = css(lift(wall, 0.5));
    g.beginPath();
    g.moveTo(ax - 50, h * 0.48);
    g.lineTo(ax - 50, h * 0.2);
    g.quadraticCurveTo(ax, h * 0.02, ax + 50, h * 0.2);
    g.lineTo(ax + 50, h * 0.48);
    g.fill();
    if (i % 2) {
      g.fillStyle = css('#2a3a5a');
      g.fillRect(ax - 22, h * 0.14, 44, h * 0.2);
    }
  }
  lay(g, rnd, { box: [0, 0, w, h * 0.55], n: 200, len: 80, wid: 20, a: 0.15, ang: () => 0.3, colour: () => mix(wall, '#c89060', rnd() * 0.4) });
  // the diners: a row of heads and shoulders behind the table, lit from the candles
  const n = s.monks ? 7 : 9;
  const tableY = h * 0.64;
  for (let i = 0; i < n; i++) {
    const x = w * (0.08 + (0.84 * (i + 0.5)) / n);
    const r = h * 0.045;
    const y = tableY - r * 2.4 + (rnd() - 0.5) * r * 0.4;
    const dress = s.monks ? (i % 2 ? '#5a4030' : '#4a3424') : ['#6a1a1a', '#1e2e4a', '#24402a', '#5a3a14', '#3a1e3a'][i % 5];
    const body = (p) => p.ellipse(x, y + r * 2.4, r * 2.0, r * 1.6, 0, Math.PI, Math.PI * 2);
    g.beginPath();
    body(g);
    g.fillStyle = css(dress);
    g.fill();
    folds(g, rnd, { path: body, box: [x - r * 2, y + r * 0.8, x + r * 2, y + r * 2.4], cloth: dress, n: 60, wid: r * 0.3, len: r, fold: 3 });
    head(g, rnd, { cx: x, cy: y, r, skin: ['fair', 'rosy', 'olive', 'brown', 'fair'][i % 5], hair: s.monks ? '#5a3a20' : ['#2a1a10', '#8a5a2a', '#d8d0c0', '#4a2e1a'][i % 4], style: s.monks ? 'bald' : rnd() < 0.5 ? 'short' : 'long', beard: s.monks ? 'none' : rnd() < 0.4 ? 'full' : 'none', turn: (rnd() - 0.5) * 0.6, age: rnd(), sex: s.monks ? 'm' : rnd() < 0.5 ? 'f' : 'm', look: (rnd() - 0.5) * 2 });
    // a goblet raised
    if (rnd() < 0.6) {
      g.fillStyle = css('#c9a24a');
      g.fillRect(x + r * 1.2, y - r * 0.2, r * 0.35, r * 0.6);
      g.fillRect(x + r * 1.32, y + r * 0.4, r * 0.1, r * 0.5);
    }
  }
  // the table: a white cloth, its front in folds, dishes and candles on it
  g.fillStyle = css('#d8d0bc');
  g.fillRect(w * 0.03, tableY, w * 0.94, h * 0.05);
  const front = (p) => p.rect(w * 0.03, tableY + h * 0.05, w * 0.94, h * 0.2);
  folds(g, rnd, { path: front, box: [w * 0.03, tableY + h * 0.05, w * 0.97, tableY + h * 0.25], cloth: '#b8b09c', n: 600, wid: 5, len: 70, fold: 14, sheen: 0.15 });
  for (let i = 0; i < 6; i++) {
    const x = w * (0.12 + i * 0.15);
    ellipse(g, x, tableY + h * 0.02, 34, 9, '#8d8f92');
    ball(g, rnd, x - 8, tableY - 4, 12, ['#a8321e', '#c8a032', '#6a8a2a'][i % 3]);
    ball(g, rnd, x + 10, tableY - 2, 10, '#8a2a2a');
  }
  ball(g, rnd, w * 0.5, tableY - 14, 40, '#8a5a30', { shine: 0.6 });
  for (let i = 0; i < 4; i++) {
    const x = w * (0.2 + i * 0.2);
    g.fillStyle = css('#efe6d2');
    g.fillRect(x - 4, tableY - 60, 8, 56);
    blob(g, x, tableY - 70, 70, '#ffb050', 0.35);
    ellipse(g, x, tableY - 68, 4, 10, '#fff0b0');
  }
  g.fillStyle = css('#1a120a');
  g.fillRect(0, tableY + h * 0.25, w, h);
}
