// The castle’s pictures on paper (./paint.js calls them): a map of an
// invented coast or isles, drawn in ink and washed in colour, with its rhumb
// lines, a compass rose, a cartouche and a sea beast; a chart of the stars
// in a ring of the months; a plate of a plant (its leaves, flower, seed and
// root, its name below) and a plate of a beast, in the manner of the old
// natural histories. Every coast, plant and beast is invented; the words are
// made-up Latin-ish names.
//
//   map(g, rnd, w, h, s)   stars(…)   botany(…)   creature(…)

import { blob, css, dab, ellipse, glaze, lay, letter, lift, mix, paper, rgb, shadeEgg } from './brush';

const INK = '#2a1e12';
const SYL = ['ar', 'mel', 'dun', 'ross', 'ith', 'ven', 'gar', 'loch', 'bra', 'mor', 'tal', 'kin', 'ser', 'ow', 'ny', 'ca', 'ul', 'phe'];
const word = (rnd, n = 2) => {
  let s = '';
  for (let i = 0; i < n; i++) s += SYL[Math.floor(rnd() * SYL.length)];
  return s[0].toUpperCase() + s.slice(1);
};

// a coastline: a closed wandering loop round a middle, its radius from layered noise
function island(cx, cy, r, rnd, n = 180) {
  const ph = Array.from({ length: 5 }, () => rnd() * 10);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + 0.28 * Math.sin(a * 2 + ph[0]) + 0.16 * Math.sin(a * 5 + ph[1]) + 0.08 * Math.sin(a * 11 + ph[2]) + 0.05 * Math.sin(a * 23 + ph[3]) + 0.03 * Math.sin(a * 47 + ph[4]);
    pts.push([cx + Math.cos(a) * r * k * 1.25, cy + Math.sin(a) * r * k * 0.85]);
  }
  return pts;
}
const trace = (g, pts) => {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
};

function rose(g, x, y, r) {
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const l = i % 4 === 0 ? r : i % 2 === 0 ? r * 0.65 : r * 0.42;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.lineTo(x + Math.cos(a + side * 0.18) * l * 0.25, y + Math.sin(a + side * 0.18) * l * 0.25);
      g.closePath();
      g.fillStyle = css(side < 0 ? (i % 4 === 0 ? '#8a2a1a' : INK) : '#e8dcbc');
      g.fill();
      g.strokeStyle = css(INK, 0.8);
      g.lineWidth = 0.8;
      g.stroke();
    }
  }
  g.beginPath();
  g.arc(x, y, r * 0.12, 0, Math.PI * 2);
  g.fillStyle = css('#c8a040');
  g.fill();
  letter(g, 'N', x, y - r - 14, { size: 22, italic: false, weight: 700 });
}

function seaBeast(g, rnd, x, y, s) {
  // a long beast’s coils through the waves, a fin along it
  g.strokeStyle = css('#3a5a4a');
  g.lineWidth = s * 0.12;
  g.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    g.arc(x + k * s * 0.7, y, s * 0.3, Math.PI, 0);
    g.stroke();
  }
  ellipse(g, x - s * 0.4, y - s * 0.05, s * 0.2, s * 0.12, '#3a5a4a', 1, -0.3);
  ellipse(g, x - s * 0.46, y - s * 0.09, s * 0.03, s * 0.03, '#e8dcbc');
  for (let k = 0; k < 4; k++) dab(g, x + s * (k * 0.5 - 0.2), y + s * 0.05, s * 0.4, 1.2, 0, INK, 0.6, rnd);
}

export function map(g, rnd, w, h, s) {
  paper(g, rnd, w, h);
  const sea = '#b8c0a8';
  g.fillStyle = css(sea, 0.35);
  g.fillRect(40, 40, w - 80, h - 80);
  // the rhumb lines from two roses
  const roses = [[w * 0.78, h * 0.72], [w * 0.2, h * 0.25]];
  g.strokeStyle = css(INK, 0.2);
  g.lineWidth = 0.8;
  for (const [rx, ry] of roses)
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      g.beginPath();
      g.moveTo(rx, ry);
      g.lineTo(rx + Math.cos(a) * w * 1.5, ry + Math.sin(a) * w * 1.5);
      g.stroke();
    }
  // the land: isles, or one coast running off the sheet
  const lands = [];
  const theme = s.theme ?? 'isles';
  if (theme === 'coast' || theme === 'estate') lands.push(island(w * 0.35, h * 0.55, w * 0.32, rnd, 260));
  else if (theme === 'lake') lands.push(island(w * 0.5, h * 0.5, w * 0.42, rnd, 260));
  else for (let i = 0; i < 4; i++) lands.push(island(w * (0.25 + rnd() * 0.5), h * (0.25 + rnd() * 0.5), w * (0.05 + rnd() * 0.12), rnd));
  for (const pts of lands) {
    // (the coast shaded in fine lines out into the sea, the land washed green, the edge inked)
    for (let k = 6; k > 0; k--) {
      g.save();
      trace(g, pts);
      g.strokeStyle = css(INK, 0.08);
      g.lineWidth = k * 4;
      g.stroke();
      g.restore();
    }
    trace(g, pts);
    g.fillStyle = css(theme === 'lake' ? '#c8c090' : '#b8b07a');
    g.fill();
    g.save();
    trace(g, pts);
    g.clip();
    for (let i = 0; i < 40; i++) blob(g, pts[0][0] + (rnd() - 0.6) * w * 0.6, pts[0][1] + (rnd() - 0.5) * h * 0.6, 30 + rnd() * 60, rnd() < 0.5 ? '#8a9a5a' : '#c8b880', 0.3);
    // hills as little inked humps, woods as dots
    for (let i = 0; i < 40; i++) {
      const hx = pts[0][0] + (rnd() - 0.7) * w * 0.5;
      const hy = pts[0][1] + (rnd() - 0.5) * h * 0.5;
      g.strokeStyle = css(INK, 0.6);
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(hx - 10, hy);
      g.quadraticCurveTo(hx, hy - 14, hx + 10, hy);
      g.stroke();
      if (rnd() < 0.4) for (let k = 0; k < 5; k++) ellipse(g, hx + 20 + rnd() * 20, hy + rnd() * 12, 3, 3, '#4a5a2a', 0.8);
    }
    g.restore();
    trace(g, pts);
    g.strokeStyle = css(INK, 0.85);
    g.lineWidth = 1.6;
    g.stroke();
  }
  if (theme === 'lake') {
    const inner = island(w * 0.5, h * 0.5, w * 0.2, rnd);
    trace(g, inner);
    g.fillStyle = css('#8ab0b0', 0.8);
    g.fill();
    g.strokeStyle = css(INK, 0.8);
    g.stroke();
  }
  // towns, names, the roses, the beast, the cartouche, the border
  for (let i = 0; i < 7; i++) {
    const p = lands[i % lands.length][Math.floor(rnd() * 100)];
    const tx = p[0] + (lands.length > 1 ? 0 : (w * 0.35 - p[0]) * 0.3);
    const ty = p[1] + (h * 0.5 - p[1]) * 0.25;
    g.fillStyle = css('#8a2a1a');
    g.fillRect(tx - 4, ty - 4, 8, 8);
    letter(g, word(rnd), tx + 8, ty - 10, { size: 16, align: 'left' });
  }
  for (const [rx, ry] of roses) rose(g, rx, ry, 52);
  seaBeast(g, rnd, w * 0.62, h * 0.2, 70);
  const cw = w * 0.34;
  const ch = h * 0.13;
  const cx = w * 0.06;
  const cy = h - ch - 60;
  g.fillStyle = css('#efe2c0');
  g.fillRect(cx, cy, cw, ch);
  g.strokeStyle = css(INK, 0.9);
  g.lineWidth = 2;
  g.strokeRect(cx, cy, cw, ch);
  g.strokeRect(cx + 6, cy + 6, cw - 12, ch - 12);
  letter(g, `Tabula ${word(rnd, 3)}`, cx + cw / 2, cy + ch * 0.38, { size: 26, weight: 700 });
  letter(g, `nova et accurata descriptio`, cx + cw / 2, cy + ch * 0.7, { size: 15 });
  // (a scale of miles)
  for (let i = 0; i < 5; i++) {
    g.fillStyle = css(i % 2 ? '#efe2c0' : INK);
    g.fillRect(w * 0.6 + i * 30, h - 70, 30, 8);
  }
  g.strokeStyle = css(INK, 0.9);
  g.lineWidth = 3;
  g.strokeRect(30, 30, w - 60, h - 60);
  g.lineWidth = 1;
  g.strokeRect(40, 40, w - 80, h - 80);
  for (let x = 40; x < w - 40; x += 40) {
    g.fillStyle = css(Math.floor(x / 40) % 2 ? INK : '#efe2c0');
    g.fillRect(x, 32, 40, 6);
    g.fillRect(x, h - 38, 40, 6);
  }
}

export function stars(g, rnd, w, h, s) {
  paper(g, rnd, w, h, { colour: '#dccaa0' });
  const planets = s.theme === 'planets';
  const cx = w / 2;
  const cy = h / 2;
  const R = Math.min(w, h) * 0.42;
  if (planets) {
    // the planets on their rings round the sun, each a shaded ball
    blob(g, cx, cy, R * 0.25, '#f0c040', 0.8);
    ellipse(g, cx, cy, R * 0.09, R * 0.09, '#e8a020');
    for (let i = 0; i < 6; i++) {
      const r = R * (0.2 + i * 0.15);
      g.strokeStyle = css(INK, 0.6);
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(cx, cy, r * 1.3, r * 0.9, 0, 0, Math.PI * 2);
      g.stroke();
      const a = rnd() * Math.PI * 2;
      const px = cx + Math.cos(a) * r * 1.3;
      const py = cy + Math.sin(a) * r * 0.9;
      const pr = 8 + rnd() * 14;
      const c = ['#8a6a4a', '#c8a070', '#4a6a9a', '#a84a2a', '#c8b080', '#8aa0a0'][i];
      ellipse(g, px, py, pr, pr, c);
      ellipse(g, px - pr * 0.3, py - pr * 0.3, pr * 0.4, pr * 0.4, lift(c, 1.4), 0.6);
      letter(g, word(rnd), px, py + pr + 14, { size: 14 });
    }
    letter(g, `Systema ${word(rnd, 2)}`, cx, h * 0.06, { size: 30, weight: 700 });
    return;
  }
  // a planisphere: the sky’s disc in deep blue, a graticule in gold, the stars and the figures’ lines, the months round it
  const sky = g.createRadialGradient(cx, cy, 10, cx, cy, R);
  sky.addColorStop(0, '#24345a');
  sky.addColorStop(1, '#101a34');
  g.fillStyle = sky;
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.clip();
  lay(g, rnd, { box: [cx - R, cy - R, cx + R, cy + R], n: 200, len: 60, wid: 16, a: 0.12, ang: () => 0.3, colour: () => mix('#101a34', '#3a4a7a', rnd()) });
  g.strokeStyle = css('#c8a040', 0.5);
  g.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    g.beginPath();
    g.arc(cx, cy, (R * i) / 5, 0, Math.PI * 2);
    g.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    g.stroke();
  }
  // (the ecliptic, off the middle)
  g.strokeStyle = css('#e0a040', 0.7);
  g.lineWidth = 2;
  g.beginPath();
  g.arc(cx + R * 0.18, cy - R * 0.1, R * 0.7, 0, Math.PI * 2);
  g.stroke();
  for (let i = 0; i < 260; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * R;
    const m = rnd();
    ellipse(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.8 + m * m * 3, 0.8 + m * m * 3, '#f4ecd0', 0.6 + m * 0.4);
  }
  // figures: a few stars joined, a name by them
  for (let k = 0; k < 9; k++) {
    const a0 = rnd() * Math.PI * 2;
    const r0 = (0.2 + rnd() * 0.7) * R;
    let x = cx + Math.cos(a0) * r0;
    let y = cy + Math.sin(a0) * r0;
    g.strokeStyle = css('#d8c890', 0.6);
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(x, y);
    for (let i = 0; i < 5; i++) {
      x += (rnd() - 0.5) * 70;
      y += (rnd() - 0.5) * 70;
      g.lineTo(x, y);
      ellipse(g, x, y, 3, 3, '#fff6d8');
    }
    g.stroke();
    letter(g, word(rnd), x, y + 16, { size: 13, c: '#e8d8a0' });
  }
  g.restore();
  // the rim: a ring of the months, ticks, and the title above
  g.strokeStyle = css(INK);
  g.lineWidth = 3;
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, R * 1.12, 0, Math.PI * 2);
  g.stroke();
  const MONTHS = ['Ianuar', 'Februar', 'Martius', 'Aprilis', 'Maius', 'Iunius', 'Iulius', 'August', 'Septemb', 'Octob', 'Novemb', 'Decemb'];
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2;
    g.lineWidth = i % 10 ? 0.8 : 2;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    g.lineTo(cx + Math.cos(a) * R * (i % 10 ? 1.03 : 1.05), cy + Math.sin(a) * R * (i % 10 ? 1.03 : 1.05));
    g.stroke();
  }
  MONTHS.forEach((m, i) => {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    g.save();
    g.translate(cx + Math.cos(a) * R * 1.085, cy + Math.sin(a) * R * 1.085);
    g.rotate(a + Math.PI / 2);
    letter(g, m, 0, 0, { size: 14, italic: false });
    g.restore();
  });
  letter(g, s.theme === 'south' ? 'Hemisphaerium Australe' : 'Hemisphaerium Boreale', cx, h * 0.035, { size: 24, weight: 700 });
}

// ── natural history: a plant
function leaf(g, rnd, x, y, len, wid, ang, c) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.4, -wid, len, 0);
  g.quadraticCurveTo(len * 0.4, wid, 0, 0);
  const grad = g.createLinearGradient(0, -wid, 0, wid);
  grad.addColorStop(0, css(lift(c, 1.3)));
  grad.addColorStop(1, css(lift(c, 0.6)));
  g.fillStyle = grad;
  g.fill();
  g.strokeStyle = css(lift(c, 0.4), 0.8);
  g.lineWidth = 1;
  g.stroke();
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(len * 0.95, 0);
  for (let i = 1; i < 6; i++) {
    g.moveTo((len * i) / 6, 0);
    g.lineTo((len * i) / 6 + len * 0.08, -wid * 0.5);
    g.moveTo((len * i) / 6, 0);
    g.lineTo((len * i) / 6 + len * 0.08, wid * 0.5);
  }
  g.strokeStyle = css(lift(c, 1.5), 0.6);
  g.stroke();
  g.restore();
}

function bloom(g, rnd, x, y, r, c, petals = 6) {
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2 + rnd() * 0.3;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(r * 0.4, -r * 0.45, r * 1.0, -r * 0.3, r, 0);
    g.bezierCurveTo(r * 1.0, r * 0.3, r * 0.4, r * 0.45, 0, 0);
    const grad = g.createLinearGradient(0, 0, r, 0);
    grad.addColorStop(0, css(lift(c, 0.6)));
    grad.addColorStop(1, css(lift(c, 1.25)));
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = css(lift(c, 0.4), 0.7);
    g.lineWidth = 0.8;
    g.stroke();
    g.restore();
  }
  ellipse(g, x, y, r * 0.2, r * 0.2, '#c8a020');
  for (let i = 0; i < 8; i++) ellipse(g, x + (rnd() - 0.5) * r * 0.3, y + (rnd() - 0.5) * r * 0.3, 1.5, 1.5, '#5a3a10');
}

function plateFrame(g, rnd, w, h, title, no) {
  g.strokeStyle = css(INK, 0.7);
  g.lineWidth = 1.5;
  g.strokeRect(50, 50, w - 100, h - 100);
  letter(g, `Tab. ${no}`, w - 70, 80, { size: 18, align: 'right', italic: false });
  letter(g, title, w / 2, h - 90, { size: 30 });
  letter(g, `${word(rnd)} del. · ${word(rnd)} sculp.`, w / 2, h - 60, { size: 13 });
}

export function botany(g, rnd, w, h, s) {
  paper(g, rnd, w, h);
  const theme = s.theme ?? 'bulb';
  const green = ['#4a6a2a', '#3a5a3a', '#5a7a3a', '#4a5a2a'][Math.floor(rnd() * 4)];
  const flower = ['#a83a5a', '#e8c040', '#6a4a9a', '#e07030', '#f0e8e0', '#c82a2a'][Math.floor(rnd() * 6)];
  const cx = w / 2;
  const base = h * 0.74;
  // the root or bulb below the line of the soil
  g.strokeStyle = css('#8a6a4a', 0.8);
  g.lineWidth = 1.2;
  for (let i = 0; i < 18; i++) {
    g.beginPath();
    g.moveTo(cx, base);
    let x = cx;
    let y = base;
    for (let k = 0; k < 6; k++) {
      x += (rnd() - 0.5) * 30;
      y += 8 + rnd() * 10;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  if (theme === 'bulb' || theme === 'lily') {
    const form = shadeEgg(cx, base - 10, 60, 50, ['#efe0c0', '#c8a880', '#6a4a30']);
    lay(g, rnd, { path: (p) => p.ellipse(cx, base - 10, 60, 50, 0, 0, Math.PI * 2), box: [cx - 60, base - 60, cx + 60, base + 40], n: 120, len: 20, wid: 6, a: 0.9, ang: (x) => Math.PI / 2 + (x - cx) / 80, colour: form });
  }
  if (theme === 'mushroom') {
    for (const [dx, sc] of [[-110, 0.7], [0, 1], [120, 0.8]]) {
      const x = cx + dx;
      const sw = 30 * sc;
      const sh = 220 * sc;
      g.fillStyle = css('#e8dcc0');
      g.fillRect(x - sw / 2, base - sh, sw, sh);
      glaze(g, x + sw * 0.3, base - sh / 2, sw * 0.3, sh * 0.5, '#8a7a5a', 0.5);
      const cap = shadeEgg(x, base - sh, 110 * sc, 60 * sc, ['#e86a4a', '#a8321e', '#4a140a']);
      lay(g, rnd, { path: (p) => p.ellipse(x, base - sh, 110 * sc, 60 * sc, 0, Math.PI, Math.PI * 2), box: [x - 110 * sc, base - sh - 60 * sc, x + 110 * sc, base - sh], n: 120, len: 30, wid: 8, a: 0.9, ang: (px) => (px - x) / 200, colour: cap });
      for (let i = 0; i < 12; i++) ellipse(g, x + (rnd() - 0.5) * 160 * sc, base - sh - rnd() * 45 * sc, 6 * sc, 4 * sc, '#f4ece0');
    }
  } else if (theme === 'cactus') {
    const body = (p) => p.ellipse(cx, base - 160, 70, 170, 0, 0, Math.PI * 2);
    lay(g, rnd, { path: body, box: [cx - 70, base - 330, cx + 70, base + 10], n: 300, len: 30, wid: 8, a: 0.9, ang: () => Math.PI / 2, colour: shadeEgg(cx, base - 160, 70, 170, [lift(green, 1.5), green, lift(green, 0.4)]) });
    for (let i = 0; i < 60; i++) dab(g, cx + (rnd() - 0.5) * 120, base - rnd() * 320, 10, 1, rnd() * 3, '#f4ece0', 0.8, rnd);
    bloom(g, rnd, cx + 10, base - 340, 40, flower, 9);
  } else if (theme === 'tree') {
    // a fruiting branch, laid across the sheet
    g.strokeStyle = css('#5a3a24');
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(w * 0.12, h * 0.6);
    g.bezierCurveTo(w * 0.35, h * 0.45, w * 0.6, h * 0.5, w * 0.88, h * 0.3);
    g.stroke();
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      const x = w * (0.15 + t * 0.7);
      const y = h * (0.58 - t * 0.26);
      leaf(g, rnd, x, y, 90 + rnd() * 50, 26, (i % 2 ? -1 : 1) * (0.8 + rnd() * 0.6) - 0.4, green);
    }
    for (let i = 0; i < 5; i++) {
      const x = w * (0.3 + i * 0.12);
      const y = h * (0.56 - i * 0.04) + 30;
      const f = shadeEgg(x, y, 28, 30, [lift(flower, 1.4), flower, lift(flower, 0.35)]);
      lay(g, rnd, { path: (p) => p.arc(x, y, 28, 0, Math.PI * 2), box: [x - 30, y - 30, x + 30, y + 30], n: 50, len: 12, wid: 5, a: 0.95, ang: (px, py) => Math.atan2(py - y, px - x) + Math.PI / 2, colour: f });
    }
  } else {
    // a stem rising with leaves up it and a flower or two at its head (a fern unrolling, a thistle’s head)
    const top = h * 0.16;
    g.strokeStyle = css(lift(green, 0.7));
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(cx, base);
    g.bezierCurveTo(cx - 40, base - 200, cx + 40, top + 200, cx, top + 60);
    g.stroke();
    if (theme === 'vine' || theme === 'climber') {
      g.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.arc(cx + (i % 2 ? 50 : -50), base - 60 - i * 70, 18, 0, Math.PI * 1.6);
        g.stroke();
      }
    }
    const nLeaves = theme === 'fern' ? 22 : 8;
    for (let i = 0; i < nLeaves; i++) {
      const t = i / nLeaves;
      const y = base - (base - top - 60) * t;
      const side = i % 2 ? 1 : -1;
      const len = theme === 'fern' ? 170 * (1 - t * 0.7) : 120 + rnd() * 50;
      leaf(g, rnd, cx + (Math.sin(t * 3) * 20), y, len, theme === 'fern' ? 14 : 34, side > 0 ? -0.5 - rnd() * 0.3 : Math.PI + 0.5 + rnd() * 0.3, green);
    }
    if (theme === 'thistle') {
      const f = shadeEgg(cx, top + 70, 45, 50, ['#a0b070', '#5a7a3a', '#2a3a1a']);
      lay(g, rnd, { path: (p) => p.arc(cx, top + 70, 45, 0, Math.PI * 2), box: [cx - 45, top + 20, cx + 45, top + 120], n: 80, len: 14, wid: 5, a: 0.9, ang: () => 0.6, colour: f });
      for (let i = 0; i < 40; i++) dab(g, cx + (rnd() - 0.5) * 70, top + 20 - rnd() * 60, 50, 2, -Math.PI / 2 + (rnd() - 0.5) * 1.2, flower, 0.9, rnd);
    } else if (theme === 'pod') {
      for (let i = 0; i < 3; i++) {
        const px = cx + (i - 1) * 80;
        const py = top + 80 + i * 30;
        ellipse(g, px, py, 24, 70, lift(green, 0.9), 1, (i - 1) * 0.4);
        for (let k = 0; k < 4; k++) ellipse(g, px, py - 45 + k * 30, 9, 9, '#c8b060');
      }
    } else bloom(g, rnd, cx, top + 60, theme === 'lily' ? 80 : 60, flower, theme === 'lily' ? 6 : 8);
    // (the parts dissected beside it: a petal, a seed, a section)
    bloom(g, rnd, w * 0.16, h * 0.2, 26, flower, 5);
    ellipse(g, w * 0.84, h * 0.22, 14, 20, '#8a6a3a');
    letter(g, 'a', w * 0.16, h * 0.27, { size: 16 });
    letter(g, 'b', w * 0.84, h * 0.27, { size: 16 });
  }
  plateFrame(g, rnd, w, h, `${word(rnd, 2)} ${word(rnd, 2).toLowerCase()}`, 10 + Math.floor(rnd() * 80));
}

// ── natural history: a beast, side on, its parts lettered
export function creature(g, rnd, w, h, s) {
  paper(g, rnd, w, h);
  const theme = s.theme ?? 'hare';
  const cx = w / 2;
  const cy = h * 0.48;
  const coat = { hare: '#8a6a4a', serpent: '#4a6a3a', lizard: '#6a8a3a', moth: '#a08a5a', owl: '#8a6a40', toad: '#6a6a3a', crab: '#b8502a', drake: '#5a3a4a' }[theme] ?? '#8a6a4a';
  const c = rgb(coat);
  const furry = (px, py, rx, ry, n, ang = () => 0.2) => lay(g, rnd, { path: (p) => p.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2), box: [px - rx, py - ry, px + rx, py + ry], n, len: Math.min(rx, ry) * 0.3, wid: 2.5, a: 0.9, ang, colour: shadeEgg(px, py, rx, ry, [lift(c, 1.5), c, lift(c, 0.3)]) });
  const hatch = (px, py, rx, ry) => {
    g.save();
    g.beginPath();
    g.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    g.clip();
    g.strokeStyle = css(INK, 0.25);
    g.lineWidth = 0.8;
    for (let k = -ry * 2; k < ry * 2; k += 6) {
      g.beginPath();
      g.moveTo(px + rx * 0.2, py + k);
      g.lineTo(px + rx, py + k - rx * 0.4);
      g.stroke();
    }
    g.restore();
  };
  if (theme === 'hare' || theme === 'toad') {
    const toad = theme === 'toad';
    furry(cx - 20, cy + 40, toad ? 170 : 160, toad ? 90 : 100, 900);
    hatch(cx - 20, cy + 40, 160, 100);
    furry(cx + (toad ? 160 : 150), cy - (toad ? 0 : 40), toad ? 80 : 70, toad ? 60 : 60, 300);
    if (!toad) {
      // long ears, and a short horn: a horned hare, as the old books swore there were
      furry(cx + 120, cy - 170, 22, 90, 160, () => Math.PI / 2);
      furry(cx + 160, cy - 160, 20, 84, 140, () => Math.PI / 2);
      g.fillStyle = css('#d8c8a0');
      g.beginPath();
      g.moveTo(cx + 170, cy - 90);
      g.lineTo(cx + 200, cy - 190);
      g.lineTo(cx + 190, cy - 88);
      g.fill();
      for (let i = 0; i < 6; i++) dab(g, cx + 180, cy - 100 - i * 14, 14, 1, 0.2, '#8a7a5a', 0.8, rnd);
    } else for (let i = 0; i < 40; i++) ellipse(g, cx + (rnd() - 0.6) * 300, cy + (rnd() - 0.3) * 140, 6, 5, '#4a4a1a', 0.7);
    ellipse(g, cx + (toad ? 180 : 180), cy - (toad ? 20 : 50), 11, 11, toad ? '#c8a020' : '#1a1008');
    ellipse(g, cx + (toad ? 180 : 180), cy - (toad ? 20 : 50), 5, 5, '#100804');
    for (const lx of [-120, 40]) furry(cx + lx, cy + 150, 30, 50, 120);
  } else if (theme === 'serpent' || theme === 'lizard' || theme === 'drake') {
    // a long body along an S, its scales in rows; legs for the lizard and the drake, wings for the drake
    const pts = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      pts.push([w * (0.12 + t * 0.76), cy + Math.sin(t * Math.PI * (theme === 'serpent' ? 3 : 1.4)) * 110, (theme === 'serpent' ? 34 : 50) * Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.9 + 0.2)]);
    }
    if (theme === 'drake')
      for (const sd of [-1, 1]) {
        g.beginPath();
        g.moveTo(cx, cy - 20);
        g.lineTo(cx + sd * 60 - 40, cy - 280);
        for (let k = 0; k < 4; k++) g.quadraticCurveTo(cx + sd * 30 + k * 40 - 60, cy - 180, cx + sd * 10 + k * 45 - 30, cy - 220 + k * 50);
        g.closePath();
        g.fillStyle = css(lift(c, sd > 0 ? 1.3 : 0.8), 0.85);
        g.fill();
        g.strokeStyle = css(INK, 0.6);
        g.stroke();
      }
    for (const [x, y, r] of pts) {
      ellipse(g, x, y, r, r, c);
      ellipse(g, x - r * 0.2, y - r * 0.35, r * 0.6, r * 0.4, lift(c, 1.4), 0.5);
      for (let k = 0; k < 3; k++) {
        g.strokeStyle = css(lift(c, 0.4), 0.5);
        g.lineWidth = 0.8;
        g.beginPath();
        g.arc(x + (rnd() - 0.5) * r, y + (rnd() - 0.5) * r, r * 0.25, 0, Math.PI);
        g.stroke();
      }
    }
    const [hx, hy, hr] = pts[60];
    ellipse(g, hx + 30, hy, hr * 1.6 + 20, hr + 14, c);
    ellipse(g, hx + 30, hy - 8, 7, 7, '#e8c020');
    ellipse(g, hx + 30, hy - 8, 2, 6, '#100804');
    if (theme !== 'serpent') for (const t of [0.3, 0.55]) for (const sd of [-1, 1]) dab(g, w * (0.12 + t * 0.76) + sd * 10, cy + 90 + Math.sin(t * Math.PI * 1.4) * 60, 90, 8, Math.PI / 2 + sd * 0.4, lift(c, 0.8), 1, rnd);
  } else if (theme === 'moth') {
    for (const sd of [-1, 1]) {
      for (const [dy, rx, ry] of [[-60, 220, 140], [90, 160, 110]]) {
        const wx = cx + sd * rx * 0.85;
        const wy = cy + dy;
        ellipse(g, wx, wy, rx, ry, lift(c, 0.9), 1, sd * 0.3);
        lay(g, rnd, { path: (p) => p.ellipse(wx, wy, rx, ry, sd * 0.3, 0, Math.PI * 2), box: [wx - rx, wy - ry, wx + rx, wy + ry], n: 300, len: 16, wid: 3, a: 0.6, ang: () => sd * 0.5, colour: () => mix(c, rnd() < 0.5 ? '#3a2a1a' : '#e8d8b0', rnd() * 0.6) });
        ellipse(g, wx, wy, ry * 0.35, ry * 0.35, '#2a1a10');
        ellipse(g, wx, wy, ry * 0.25, ry * 0.25, '#c8a040');
        ellipse(g, wx, wy, ry * 0.12, ry * 0.12, '#1a0e08');
      }
      g.strokeStyle = css(INK);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx, cy - 150);
      g.quadraticCurveTo(cx + sd * 40, cy - 240, cx + sd * 90, cy - 260);
      g.stroke();
    }
    ellipse(g, cx, cy, 30, 160, '#4a3a2a');
    furry(cx, cy, 30, 160, 200, () => Math.PI / 2);
  } else if (theme === 'owl') {
    furry(cx, cy + 30, 150, 210, 1200, () => Math.PI / 2);
    furry(cx, cy - 190, 120, 100, 500);
    for (const sd of [-1, 1]) {
      ellipse(g, cx + sd * 50, cy - 190, 46, 46, '#e8dcc0');
      ellipse(g, cx + sd * 50, cy - 190, 26, 26, '#e8a020');
      ellipse(g, cx + sd * 50, cy - 190, 14, 14, '#100804');
      ellipse(g, cx + sd * 45, cy - 196, 5, 5, '#ffffff');
      g.fillStyle = css(lift(c, 0.6));
      g.beginPath();
      g.moveTo(cx + sd * 60, cy - 270);
      g.lineTo(cx + sd * 110, cy - 340);
      g.lineTo(cx + sd * 100, cy - 260);
      g.fill();
    }
    g.fillStyle = css('#5a4a2a');
    g.beginPath();
    g.moveTo(cx - 12, cy - 160);
    g.lineTo(cx + 12, cy - 160);
    g.lineTo(cx, cy - 120);
    g.fill();
    for (let i = 0; i < 60; i++) dab(g, cx + (rnd() - 0.5) * 220, cy - 60 + rnd() * 260, 14, 2, 0.4, '#3a2a1a', 0.5, rnd);
  } else if (theme === 'crab') {
    furry(cx, cy, 200, 120, 400);
    for (const sd of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        g.strokeStyle = css(lift(c, 0.8));
        g.lineWidth = 12;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(cx + sd * 150, cy + 20 + k * 25);
        g.lineTo(cx + sd * 250, cy - 20 + k * 40);
        g.lineTo(cx + sd * 300, cy + 60 + k * 45);
        g.stroke();
      }
      furry(cx + sd * 220, cy - 180, 80, 50, 200);
      ellipse(g, cx + sd * 40, cy - 130, 10, 10, '#100804');
    }
  }
  // the scale bar and the letters on the parts
  g.strokeStyle = css(INK);
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(w * 0.15, h * 0.8);
  g.lineTo(w * 0.35, h * 0.8);
  g.stroke();
  letter(g, 'unc. vi', w * 0.25, h * 0.82, { size: 13 });
  plateFrame(g, rnd, w, h, `${word(rnd, 2)} ${word(rnd, 3).toLowerCase()}`, 10 + Math.floor(rnd() * 80));
}
