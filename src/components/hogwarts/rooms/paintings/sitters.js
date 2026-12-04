// The castle’s portraits, painted (./heads.js for the face): a ground behind
// the sitter (dark with a glow, a hung curtain, a window on a land, a column
// and a sky), the body in its clothes hanging in folds, a collar (a ruff,
// lace, a plain band, a chain of office), a thing held, and the poses the
// staircase’s named sitters need (a bust, a half-length, a figure standing
// in a room, a knight on a pony, a dog on a cushion, a boy asleep at a desk,
// two sitters side by side, a lady in pink with a goblet, her back turned,
// an empty chair). Every sitter is invented, put together from the seed.
//
//   portrait(g, rnd, w, h, s): s { pose, ground, dress, sitter: { …heads.js’s spec }, collar, holds, look, asleep, back }

import { blob, css, dab, ellipse, folds, glaze, lay, lift, mix, rgb, shadeEgg } from './brush';
import { hairBack, head, neckOf } from './heads';

const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];

// ── the ground behind the sitter
function ground(g, rnd, w, h, { kind = 'dark', tone = '#3a2a1c', accent = '#6a2020', light = '#c8a070', hx = 0.5, hy = 0.35 }) {
  const glow = g.createRadialGradient(w * (hx - 0.05), h * hy, w * 0.05, w * hx, h * (hy + 0.1), w * 0.85);
  glow.addColorStop(0, css(mix(tone, light, 0.45)));
  glow.addColorStop(0.5, css(tone));
  glow.addColorStop(1, css(lift(tone, 0.4)));
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);
  // (scumbled: broad strokes of the ground’s own colours, loose, as a painter blocks it in)
  lay(g, rnd, { box: [0, 0, w, h], n: 420, len: 120, wid: 36, a: 0.18, ang: () => -0.6 + rnd() * 0.3, colour: (x, y) => mix(tone, light, Math.max(0, 0.5 - Math.hypot(x / w - hx, y / h - hy)) * 0.7) });
  if (kind === 'curtain') {
    const x0 = w * 0.58;
    const path = (p) => {
      p.moveTo(x0, 0);
      p.lineTo(w, 0);
      p.lineTo(w, h);
      p.lineTo(w * 0.78, h);
      p.bezierCurveTo(w * 0.7, h * 0.6, x0 + w * 0.12, h * 0.3, x0, 0);
    };
    g.beginPath();
    path(g);
    g.fillStyle = css(lift(accent, 0.5));
    g.fill();
    folds(g, rnd, { path, box: [x0, 0, w, h], cloth: accent, n: 520, wid: 16, len: 90, fold: 6 });
    // (a swag across the top, and its tassel)
    const swag = (p) => {
      p.moveTo(0, 0);
      p.lineTo(w, 0);
      p.lineTo(w, h * 0.08);
      p.bezierCurveTo(w * 0.7, h * 0.16, w * 0.3, h * 0.04, 0, h * 0.09);
    };
    g.beginPath();
    swag(g);
    g.fillStyle = css(lift(accent, 0.6));
    g.fill();
    folds(g, rnd, { path: swag, box: [0, 0, w, h * 0.16], cloth: accent, n: 200, wid: 10, len: 50, fold: 14 });
    ellipse(g, w * 0.86, h * 0.42, w * 0.022, h * 0.035, '#b8902e');
    for (let i = 0; i < 12; i++) dab(g, w * (0.85 + (i / 11) * 0.025), h * 0.47, h * 0.05, 1.5, Math.PI / 2, '#a07a26', 0.8, rnd);
  } else if (kind === 'window') {
    // an opening on one side: a sky going pale to the horizon, a far land in blue, a stone reveal
    const x0 = w * 0.66;
    const y0 = h * 0.12;
    const x1 = w * 0.94;
    const y1 = h * 0.58;
    const sky = g.createLinearGradient(0, y0, 0, y1);
    sky.addColorStop(0, '#5a7896');
    sky.addColorStop(0.7, '#c8c8b0');
    sky.addColorStop(1, '#e0cfa0');
    g.fillStyle = sky;
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (let i = 0; i < 10; i++) glaze(g, x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0) * 0.6, w * (0.04 + rnd() * 0.05), h * 0.015, '#f4ecd8', 0.5);
    g.fillStyle = css('#6a7a80');
    g.beginPath();
    g.moveTo(x0, y1);
    for (let x = x0; x <= x1; x += 4) g.lineTo(x, y1 - h * 0.06 - Math.sin(x * 0.03) * h * 0.02 - Math.sin(x * 0.011) * h * 0.03);
    g.lineTo(x1, y1);
    g.fill();
    g.fillStyle = css('#4a5a40');
    g.fillRect(x0, y1 - h * 0.035, x1 - x0, h * 0.035);
    for (const [a, b, c, d] of [[x0 - w * 0.03, y0 - h * 0.02, w * 0.03, y1 - y0 + h * 0.04], [x1, y0 - h * 0.02, w * 0.03, y1 - y0 + h * 0.04], [x0 - w * 0.03, y0 - h * 0.03, x1 - x0 + w * 0.06, h * 0.03], [x0 - w * 0.03, y1, x1 - x0 + w * 0.06, h * 0.025]]) {
      g.fillStyle = css('#5a4a3a');
      g.fillRect(a, b, c, d);
      lay(g, rnd, { path: (p) => p.rect(a, b, c, d), box: [a, b, a + c, b + d], n: 40, len: 30, wid: 8, a: 0.5, ang: () => (c > d ? 0 : Math.PI / 2), colour: () => mix('#3a2e22', '#8a7660', rnd()) });
    }
  } else if (kind === 'column') {
    const x0 = w * 0.06;
    const cw = w * 0.16;
    const path = (p) => p.rect(x0, 0, cw, h * 0.75);
    lay(g, rnd, { path, box: [x0, 0, x0 + cw, h * 0.75], n: 220, len: 60, wid: 14, a: 0.85, ang: () => Math.PI / 2, colour: (x) => mix('#2a2018', '#a08a6a', Math.sin(((x - x0) / cw) * Math.PI) * 0.8 * (x < x0 + cw * 0.45 ? 1 : 0.6)) });
    g.fillStyle = css('#3a2e22');
    g.fillRect(x0 - w * 0.02, h * 0.72, cw + w * 0.04, h * 0.05);
  }
}

// ── the body: shoulders and a coat, gown or robe, its folds, buttons or lacing
function bust(g, rnd, { cx, cy, r, h, dress, sex, open = false, trim = null }) {
  const shoulder = cy + r * 1.85;
  const half = r * (sex === 'f' ? 3.1 : 3.5);
  const path = (p) => {
    p.moveTo(cx - r * 0.6, cy + r * 1.45);
    p.bezierCurveTo(cx - r * 1.6, shoulder - r * 0.05, cx - half * 0.85, shoulder + r * 0.05, cx - half, shoulder + r * 0.9);
    p.lineTo(cx - half * 1.08, h + 4);
    p.lineTo(cx + half * 1.08, h + 4);
    p.lineTo(cx + half, shoulder + r * 0.9);
    p.bezierCurveTo(cx + half * 0.85, shoulder + r * 0.05, cx + r * 1.6, shoulder - r * 0.05, cx + r * 0.6, cy + r * 1.45);
    p.closePath();
  };
  g.beginPath();
  path(g);
  g.fillStyle = css(lift(dress, 0.5));
  g.fill();
  folds(g, rnd, { path, box: [cx - half * 1.15, cy + r * 1.4, cx + half * 1.15, h], cloth: dress, n: 900, wid: r * 0.2, len: r * 0.9, fold: 5, light: -0.9, sheen: sex === 'f' ? 0.45 : 0.25 });
  // (the far shoulder in shadow, the near lit)
  g.save();
  g.beginPath();
  path(g);
  g.clip();
  glaze(g, cx + half * 0.8, shoulder + r * 2, half * 0.7, r * 3, lift(dress, 0.2), 0.5);
  glaze(g, cx - half * 0.6, shoulder + r * 0.6, half * 0.5, r * 1.0, lift(dress, 1.5), 0.25);
  if (open) {
    // an opened robe over a doublet: the lapels’ edge
    for (const side of [-1, 1]) {
      g.strokeStyle = css(trim ?? lift(dress, 1.4), 0.8);
      g.lineWidth = r * 0.12;
      g.beginPath();
      g.moveTo(cx + side * r * 0.5, cy + r * 1.7);
      g.quadraticCurveTo(cx + side * r * 0.9, shoulder + r * 2, cx + side * r * 1.1, h);
      g.stroke();
    }
  } else {
    for (let i = 0; i < 6; i++) {
      const by = shoulder + r * (0.5 + i * 0.55);
      ellipse(g, cx + r * 0.05, by, r * 0.07, r * 0.07, '#b08a3e');
      ellipse(g, cx + r * 0.03, by - r * 0.02, r * 0.025, r * 0.025, '#fff0c0', 0.7);
    }
  }
  g.restore();
  return { shoulder, half };
}

function collar(g, rnd, { cx, cy, r, kind }) {
  const y = cy + r * 1.55;
  if (kind === 'ruff') {
    // a ruff: rows of starched linen loops round the neck, each shadowed in its fold
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < 26; i++) {
        const a = Math.PI * (0.05 + (i / 25) * 0.9);
        const x = cx - Math.cos(a) * r * (1.35 - row * 0.2);
        const yy = y + Math.sin(a) * r * (0.45 - row * 0.1) - r * 0.1;
        ellipse(g, x, yy, r * 0.17, r * 0.13, '#e8e2d4');
        glaze(g, x + r * 0.05, yy + r * 0.03, r * 0.1, r * 0.08, '#8a8070', 0.6);
        ellipse(g, x - r * 0.05, yy - r * 0.04, r * 0.06, r * 0.04, '#fffaf0', 0.8);
      }
  } else if (kind === 'lace') {
    const path = (p) => {
      p.moveTo(cx - r * 0.6, y - r * 0.15);
      p.lineTo(cx - r * 1.9, y + r * 0.5);
      p.quadraticCurveTo(cx, y + r * 1.4, cx + r * 1.9, y + r * 0.5);
      p.lineTo(cx + r * 0.6, y - r * 0.15);
      p.quadraticCurveTo(cx, y + r * 0.25, cx - r * 0.6, y - r * 0.15);
    };
    g.beginPath();
    path(g);
    g.fillStyle = css('#e4dccc');
    g.fill();
    lay(g, rnd, { path, box: [cx - r * 1.9, y - r * 0.2, cx + r * 1.9, y + r * 1.2], n: 160, len: r * 0.2, wid: r * 0.06, a: 0.6, ang: () => 0, colour: (x) => mix('#fbf6ec', '#a09888', Math.max(0, (x - cx) / (r * 2) + 0.3)) });
    // (its edge: a scalloped border of open work)
    for (let i = 0; i < 24; i++) {
      const t = i / 23;
      const x = cx - r * 1.85 + t * r * 3.7;
      const yy = y + r * 0.5 + Math.sin(t * Math.PI) * r * 0.62;
      ellipse(g, x, yy, r * 0.09, r * 0.07, '#f4efe2');
      ellipse(g, x, yy, r * 0.035, r * 0.03, '#5a4a3a', 0.6);
    }
  } else if (kind === 'band') {
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(cx, y);
      g.lineTo(cx + side * r * 0.55, y + r * 0.05);
      g.lineTo(cx + side * r * 0.4, y + r * 0.9);
      g.lineTo(cx + side * r * 0.02, y + r * 0.85);
      g.closePath();
      g.fillStyle = css(side < 0 ? '#ece6d8' : '#b8b0a0');
      g.fill();
    }
  } else if (kind === 'chain') {
    for (let i = 0; i < 30; i++) {
      const t = i / 29;
      const x = cx - r * 2.1 + t * r * 4.2;
      const yy = y + r * 0.4 + Math.sin(t * Math.PI) * r * 1.4;
      ellipse(g, x, yy, r * 0.1, r * 0.08, '#a07a2a');
      ellipse(g, x - r * 0.03, yy - r * 0.03, r * 0.04, r * 0.03, '#ffe8a0', 0.8);
    }
    ellipse(g, cx, y + r * 2.0, r * 0.28, r * 0.32, '#b08a34');
    ellipse(g, cx, y + r * 2.0, r * 0.14, r * 0.17, '#6a1a1a');
    ellipse(g, cx - r * 0.05, y + r * 1.94, r * 0.05, r * 0.05, '#ffd0c0', 0.7);
  } else if (kind === 'stock') {
    ellipse(g, cx, y + r * 0.1, r * 0.55, r * 0.25, '#e8e2d4');
    for (let i = 0; i < 5; i++) dab(g, cx + (i - 2) * r * 0.12, y + r * 0.35, r * 0.5, r * 0.08, Math.PI / 2, i % 2 ? '#d8d0c0' : '#fbf6ea', 0.8, rnd);
  }
}

// a hand holding something at the foot of the picture
function holds(g, rnd, { x, y, r, skin, what }) {
  const s = r * 0.9;
  if (what === 'book') {
    g.save();
    g.translate(x, y);
    g.rotate(-0.25);
    g.fillStyle = css('#4a2014');
    g.fillRect(-s * 1.1, -s * 0.75, s * 2.2, s * 1.5);
    g.fillStyle = css('#e8dcc0');
    g.fillRect(-s * 1.05, s * 0.6, s * 2.1, s * 0.12);
    lay(g, rnd, { path: (p) => p.rect(-s * 1.1, -s * 0.75, s * 2.2, s * 1.5), box: [-s * 1.1, -s * 0.75, s * 1.1, s * 0.75], n: 60, len: s * 0.5, wid: s * 0.12, a: 0.5, ang: () => 0, colour: (px) => mix('#7a3a24', '#2a0e08', (px / s + 1.1) / 2.2) });
    g.strokeStyle = css('#c8a040', 0.8);
    g.lineWidth = s * 0.04;
    g.strokeRect(-s * 0.9, -s * 0.55, s * 1.8, s * 1.1);
    g.restore();
  } else if (what === 'letter') {
    g.save();
    g.translate(x, y);
    g.rotate(0.2);
    g.fillStyle = css('#e8dcc0');
    g.fillRect(-s, -s * 0.6, s * 2, s * 1.2);
    g.strokeStyle = css('#3a2a1a', 0.5);
    g.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.moveTo(-s * 0.8, -s * 0.4 + i * s * 0.16);
      for (let k = 0; k < 10; k++) g.lineTo(-s * 0.8 + k * s * 0.17, -s * 0.4 + i * s * 0.16 + (rnd() - 0.5) * 2);
      g.stroke();
    }
    ellipse(g, s * 0.6, s * 0.35, s * 0.14, s * 0.14, '#8a1a1a');
    g.restore();
  } else if (what === 'skull') {
    const sk = shadeEgg(x, y - s * 0.2, s * 0.9, s * 0.8, ['#efe4c8', '#b8a888', '#4a3e30']);
    lay(g, rnd, { path: (p) => p.ellipse(x, y - s * 0.2, s * 0.9, s * 0.8, 0, 0, Math.PI * 2), box: [x - s, y - s, x + s, y + s * 0.6], n: 120, len: s * 0.3, wid: s * 0.1, a: 0.9, ang: () => 0.4, colour: sk });
    ellipse(g, x - s * 0.35, y - s * 0.1, s * 0.22, s * 0.18, '#1a1208');
    ellipse(g, x + s * 0.3, y - s * 0.1, s * 0.2, s * 0.18, '#1a1208');
    g.fillStyle = css('#b8a888');
    g.fillRect(x - s * 0.5, y + s * 0.4, s * 1.0, s * 0.3);
    for (let i = 0; i < 6; i++) g.fillRect(x - s * 0.45 + i * s * 0.17, y + s * 0.4, 1, s * 0.3);
  } else if (what === 'orb') {
    const o = shadeEgg(x, y, s * 0.8, s * 0.8, ['#e0f0ff', '#6a88a8', '#1a2434']);
    lay(g, rnd, { path: (p) => p.arc(x, y, s * 0.8, 0, Math.PI * 2), box: [x - s, y - s, x + s, y + s], n: 140, len: s * 0.4, wid: s * 0.1, a: 0.85, ang: (px, py) => Math.atan2(py - y, px - x) + Math.PI / 2, colour: o });
    ellipse(g, x - s * 0.3, y - s * 0.3, s * 0.12, s * 0.1, '#ffffff', 0.85);
  } else if (what === 'flower') {
    g.strokeStyle = css('#3a5a2a');
    g.lineWidth = s * 0.06;
    g.beginPath();
    g.moveTo(x, y + s);
    g.quadraticCurveTo(x - s * 0.2, y, x + s * 0.1, y - s * 1.2);
    g.stroke();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ellipse(g, x + s * 0.1 + Math.cos(a) * s * 0.22, y - s * 1.2 + Math.sin(a) * s * 0.22, s * 0.2, s * 0.12, i % 2 ? '#c84a5a' : '#e07080', 0.95, a);
    }
    ellipse(g, x + s * 0.1, y - s * 1.2, s * 0.1, s * 0.1, '#e8c040');
  } else if (what === 'quill') {
    g.strokeStyle = css('#e8e0d0');
    g.lineWidth = s * 0.05;
    g.beginPath();
    g.moveTo(x - s * 0.4, y + s * 0.6);
    g.lineTo(x + s * 0.8, y - s * 1.6);
    g.stroke();
    for (let i = 0; i < 18; i++) {
      const t = 0.35 + (i / 17) * 0.6;
      const px = x - s * 0.4 + t * s * 1.2;
      const py = y + s * 0.6 - t * s * 2.2;
      dab(g, px - s * 0.12, py, s * 0.28, 1.4, 0.9, '#f4ece0', 0.8, rnd);
      dab(g, px + s * 0.1, py + s * 0.05, s * 0.22, 1.2, 1.3, '#c8beb0', 0.8, rnd);
    }
  } else if (what === 'goblet') {
    g.fillStyle = css('#b08a3e');
    g.beginPath();
    g.moveTo(x - s * 0.45, y - s * 0.9);
    g.quadraticCurveTo(x - s * 0.4, y - s * 0.1, x, y);
    g.quadraticCurveTo(x + s * 0.4, y - s * 0.1, x + s * 0.45, y - s * 0.9);
    g.closePath();
    g.fill();
    g.fillRect(x - s * 0.05, y, s * 0.1, s * 0.6);
    ellipse(g, x, y + s * 0.6, s * 0.3, s * 0.08, '#8a6a2a');
    glaze(g, x - s * 0.2, y - s * 0.6, s * 0.12, s * 0.3, '#fff0b0', 0.7);
    ellipse(g, x, y - s * 0.9, s * 0.45, s * 0.1, '#5a1020');
  }
  if (what && what !== 'none') {
    // the fingers round it, lit along their tops
    const sk = rgb(skin);
    for (let i = 0; i < 4; i++) {
      const fx = x - s * 0.55 + i * s * 0.28;
      const fy = y + s * 0.55 + Math.abs(i - 1.5) * s * 0.06;
      ellipse(g, fx, fy, s * 0.15, s * 0.3, mix(sk, '#000', 0.15), 1, 0.2);
      ellipse(g, fx - s * 0.04, fy - s * 0.1, s * 0.07, s * 0.16, lift(sk, 1.15), 0.7, 0.2);
    }
  }
}

const SKIN_LIT = { fair: '#e8b898', rosy: '#e8a890', olive: '#cc9a70', brown: '#a87050', dark: '#7a4a30', pale: '#e0c8b8' };

function sitterAt(g, rnd, s, { cx, cy, r, w, h }) {
  const p = { cx, cy, r, ...s.sitter, look: s.look ?? s.sitter?.look ?? 0, asleep: s.asleep ?? false };
  hairBack(g, rnd, p);
  bust(g, rnd, { cx, cy, r, w, h, dress: s.dress, sex: p.sex, open: s.open, trim: s.trim });
  neckOf(g, rnd, p);
  collar(g, rnd, { cx, cy, r, kind: s.collar });
  head(g, rnd, { ...p, neck: false });
  if (s.holds && s.holds !== 'none') holds(g, rnd, { x: cx - r * 1.1, y: Math.min(h - r * 1.3, cy + r * 4.4), r, skin: SKIN_LIT[p.skin] ?? '#e0b090', what: s.holds });
}

// ── the poses
function horse(g, rnd, { x, y, s, coat }) {
  const c = rgb(coat);
  const form = (cx, cy, rx, ry) => shadeEgg(cx, cy, rx, ry, [lift(c, 1.4), c, lift(c, 0.35)]);
  const egg = (cx, cy, rx, ry, rot = 0) => {
    const path = (p) => p.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
    lay(g, rnd, { path, box: [cx - rx * 1.2, cy - ry * 1.4, cx + rx * 1.2, cy + ry * 1.4], n: 140, len: s * 0.12, wid: s * 0.04, a: 0.95, ang: () => rot + 0.1, colour: form(cx, cy, rx, ry) });
  };
  // legs first (the far pair darker), then the barrel, the neck and the head
  for (const [lx, far] of [[-0.42, 1], [0.32, 1], [-0.3, 0], [0.45, 0]]) {
    const col = far ? lift(c, 0.45) : c;
    g.strokeStyle = css(col);
    g.lineCap = 'round';
    g.lineWidth = s * 0.07;
    g.beginPath();
    g.moveTo(x + lx * s, y + s * 0.12);
    g.lineTo(x + lx * s + s * 0.03, y + s * 0.42);
    g.lineTo(x + lx * s, y + s * 0.62);
    g.stroke();
    ellipse(g, x + lx * s + s * 0.02, y + s * 0.64, s * 0.045, s * 0.025, '#1a1410');
  }
  egg(x, y, s * 0.55, s * 0.24);
  egg(x + s * 0.55, y - s * 0.28, s * 0.14, s * 0.32, -0.6);
  egg(x + s * 0.78, y - s * 0.5, s * 0.2, s * 0.1, 0.5);
  ellipse(g, x + s * 0.72, y - s * 0.55, s * 0.025, s * 0.02, '#100a06');
  // mane and tail
  for (let i = 0; i < 24; i++) dab(g, x + s * (0.42 + i * 0.012), y - s * (0.1 + i * 0.022), s * 0.12, s * 0.02, 2.4, lift(c, 0.3), 0.8, rnd);
  for (let i = 0; i < 18; i++) dab(g, x - s * 0.56 - rnd() * s * 0.05, y + s * (0.0 + i * 0.022), s * 0.16, s * 0.02, 1.9, lift(c, 0.3), 0.8, rnd);
}

function room(g, rnd, w, h, { wall = '#4a3a2a', floor = ['#d8c8a8', '#2a2018'], horizon = 0.66 }) {
  const y0 = h * horizon;
  const wallGrad = g.createLinearGradient(0, 0, w, 0);
  wallGrad.addColorStop(0, css(lift(wall, 1.2)));
  wallGrad.addColorStop(1, css(lift(wall, 0.5)));
  g.fillStyle = wallGrad;
  g.fillRect(0, 0, w, y0);
  lay(g, rnd, { box: [0, 0, w, y0], n: 260, len: 80, wid: 24, a: 0.2, ang: () => 0.2, colour: () => mix(wall, '#c8a070', rnd() * 0.3) });
  // a chequered floor running back to the wall, in perspective
  const vx = w * 0.5;
  for (let row = 0; row < 10; row++) {
    const t0 = row / 10;
    const t1 = (row + 1) / 10;
    const ya = y0 + (h - y0) * t0 * t0;
    const yb = y0 + (h - y0) * t1 * t1;
    for (let col = -8; col < 8; col++) {
      const xa0 = vx + (col / 8) * w * (0.3 + t0 * 1.2);
      const xa1 = vx + ((col + 1) / 8) * w * (0.3 + t0 * 1.2);
      const xb0 = vx + (col / 8) * w * (0.3 + t1 * 1.2);
      const xb1 = vx + ((col + 1) / 8) * w * (0.3 + t1 * 1.2);
      g.beginPath();
      g.moveTo(xa0, ya);
      g.lineTo(xa1, ya);
      g.lineTo(xb1, yb);
      g.lineTo(xb0, yb);
      g.closePath();
      g.fillStyle = css(mix(floor[(row + col + 16) % 2], '#1a1208', 0.35 - t0 * 0.3));
      g.fill();
    }
  }
}

export function portrait(g, rnd, w, h, s) {
  const pose = s.pose ?? 'bust';
  const gr = { kind: s.ground ?? 'dark', tone: s.tone ?? '#3a2a1c', accent: s.accent ?? '#6a2020', light: s.light ?? '#c8a070' };
  if (pose === 'standing' || pose === 'sleeper' || pose === 'empty') room(g, rnd, w, h, { wall: s.tone ?? '#4a3a2a' });
  else ground(g, rnd, w, h, { ...gr, hx: pose === 'pair' ? 0.5 : 0.42, hy: pose === 'rider' || pose === 'beast' ? 0.5 : 0.3 });
  const r = Math.min(w, h);
  if (pose === 'bust') sitterAt(g, rnd, s, { cx: w * 0.48, cy: h * 0.36, r: r * 0.17, w, h });
  else if (pose === 'half') sitterAt(g, rnd, s, { cx: w * 0.5, cy: h * 0.28, r: r * 0.13, w, h });
  else if (pose === 'pair') {
    const t = s.second ?? s.sitter;
    sitterAt(g, rnd, { ...s, sitter: { ...t, turn: 0.22 }, dress: s.dress2 ?? lift(s.dress, 0.8), collar: s.collar2 ?? s.collar, holds: null }, { cx: w * 0.7, cy: h * 0.38, r: r * 0.12, w, h });
    sitterAt(g, rnd, { ...s, sitter: { ...s.sitter, turn: -0.2 } }, { cx: w * 0.3, cy: h * 0.35, r: r * 0.125, w, h });
  } else if (pose === 'standing') {
    // a figure standing full length in a room, a table by them
    const cx = w * 0.46;
    const fr = h * 0.035;
    const cy = h * 0.2;
    g.fillStyle = css('#3a2416');
    g.fillRect(w * 0.66, h * 0.52, w * 0.24, h * 0.03);
    g.fillRect(w * 0.68, h * 0.55, w * 0.02, h * 0.2);
    g.fillRect(w * 0.86, h * 0.55, w * 0.02, h * 0.2);
    ellipse(g, w * 0.76, h * 0.5, w * 0.03, h * 0.025, '#b08a3e');
    const gown = (p) => {
      p.moveTo(cx - fr * 1.2, cy + fr * 1.6);
      p.bezierCurveTo(cx - fr * 3.6, cy + fr * 3, cx - fr * 3.8, cy + fr * 12, cx - fr * 4.6, h * 0.86);
      p.lineTo(cx + fr * 4.6, h * 0.86);
      p.bezierCurveTo(cx + fr * 3.8, cy + fr * 12, cx + fr * 3.6, cy + fr * 3, cx + fr * 1.2, cy + fr * 1.6);
      p.closePath();
    };
    glaze(g, cx + fr * 2, h * 0.87, fr * 6, fr * 0.8, '#000', 0.5);
    g.beginPath();
    gown(g);
    g.fillStyle = css(lift(s.dress, 0.5));
    g.fill();
    folds(g, rnd, { path: gown, box: [cx - fr * 4.6, cy, cx + fr * 4.6, h * 0.86], cloth: s.dress, n: 700, wid: fr * 0.5, len: fr * 3, fold: 7, light: -0.8 });
    collar(g, rnd, { cx, cy, r: fr, kind: s.collar });
    head(g, rnd, { cx, cy, r: fr, ...s.sitter, look: s.look ?? 0 });
    if (s.holds === 'staff') {
      g.strokeStyle = css('#3a2a1a');
      g.lineWidth = fr * 0.3;
      g.beginPath();
      g.moveTo(cx + fr * 3.4, h * 0.86);
      g.lineTo(cx + fr * 3.0, cy - fr * 1.5);
      g.stroke();
    }
  } else if (pose === 'rider') {
    // a knight on a stout grey pony, his lance too long for him, a hill behind
    g.fillStyle = css('#3a4a2a');
    g.beginPath();
    g.moveTo(0, h * 0.78);
    g.quadraticCurveTo(w * 0.5, h * 0.66, w, h * 0.75);
    g.lineTo(w, h);
    g.lineTo(0, h);
    g.fill();
    lay(g, rnd, { box: [0, h * 0.7, w, h], n: 200, len: 40, wid: 10, a: 0.4, ang: () => 0.1, colour: () => mix('#2a3a1e', '#6a7a40', rnd()) });
    const s1 = w * 0.42;
    horse(g, rnd, { x: w * 0.48, y: h * 0.62, s: s1, coat: s.coat ?? '#8d8f92' });
    const kr = s1 * 0.07;
    const armour = s.dress ?? '#8a8f96';
    const body = (p) => p.ellipse(w * 0.46, h * 0.47, kr * 1.4, kr * 2.4, 0, 0, Math.PI * 2);
    lay(g, rnd, { path: body, box: [w * 0.46 - kr * 1.5, h * 0.47 - kr * 2.5, w * 0.46 + kr * 1.5, h * 0.47 + kr * 2.5], n: 120, len: kr * 0.8, wid: kr * 0.3, a: 0.95, ang: () => Math.PI / 2, colour: shadeEgg(w * 0.46, h * 0.47, kr * 1.4, kr * 2.4, [lift(armour, 1.6), armour, lift(armour, 0.3)]) });
    ellipse(g, w * 0.46, h * 0.47 - kr * 3.0, kr * 0.9, kr * 1.0, lift(armour, 0.9));
    ellipse(g, w * 0.46 - kr * 0.3, h * 0.47 - kr * 3.2, kr * 0.25, kr * 0.4, lift(armour, 1.6), 0.7);
    g.fillStyle = css('#100a06');
    g.fillRect(w * 0.46 - kr * 0.7, h * 0.47 - kr * 3.05, kr * 1.4, kr * 0.12);
    for (let i = 0; i < 12; i++) dab(g, w * 0.46 + (rnd() - 0.5) * kr, h * 0.47 - kr * 4.1, kr * 0.9, kr * 0.15, -1.2 - rnd() * 0.6, s.accent ?? '#b02a2a', 0.85, rnd);
    g.strokeStyle = css('#c8b080');
    g.lineWidth = kr * 0.25;
    g.beginPath();
    g.moveTo(w * 0.36, h * 0.6);
    g.lineTo(w * 0.97, h * 0.18);
    g.stroke();
  } else if (pose === 'beast') {
    // a spaniel sat up very straight on a tasselled cushion
    const cx = w * 0.5;
    const cy = h * 0.55;
    const d = Math.min(w, h);
    ellipse(g, cx, cy + d * 0.25, d * 0.36, d * 0.09, lift(s.accent ?? '#6a1a2a', 0.7));
    lay(g, rnd, { path: (p) => p.ellipse(cx, cy + d * 0.25, d * 0.36, d * 0.09, 0, 0, Math.PI * 2), box: [cx - d * 0.36, cy + d * 0.16, cx + d * 0.36, cy + d * 0.34], n: 120, len: 30, wid: 10, a: 0.7, ang: () => 0, colour: shadeEgg(cx, cy + d * 0.25, d * 0.36, d * 0.09, [lift(s.accent ?? '#6a1a2a', 1.5), s.accent ?? '#6a1a2a', lift(s.accent ?? '#6a1a2a', 0.3)]) });
    const coat = rgb(s.coat ?? '#a07040');
    const fur = (cxx, cyy, rx, ry, n) => lay(g, rnd, { path: (p) => p.ellipse(cxx, cyy, rx, ry, 0, 0, Math.PI * 2), box: [cxx - rx, cyy - ry, cxx + rx, cyy + ry], n, len: d * 0.04, wid: d * 0.008, a: 0.9, ang: (x) => Math.PI / 2 + (x - cxx) / rx * 0.4, colour: shadeEgg(cxx, cyy, rx, ry, [lift(coat, 1.5), coat, lift(coat, 0.3)]) });
    ellipse(g, cx, cy + d * 0.05, d * 0.15, d * 0.19, lift(coat, 0.6));
    fur(cx, cy + d * 0.05, d * 0.15, d * 0.19, 500);
    // white chest
    lay(g, rnd, { path: (p) => p.ellipse(cx, cy + d * 0.0, d * 0.07, d * 0.12, 0, 0, Math.PI * 2), box: [cx - d * 0.07, cy - d * 0.12, cx + d * 0.07, cy + d * 0.12], n: 160, len: d * 0.03, wid: d * 0.006, a: 0.9, ang: () => Math.PI / 2, colour: () => mix('#f4ece0', '#a09080', rnd() * 0.5) });
    ellipse(g, cx, cy - d * 0.2, d * 0.1, d * 0.09, lift(coat, 0.6));
    fur(cx, cy - d * 0.2, d * 0.1, d * 0.09, 260);
    for (const side of [-1, 1]) {
      ellipse(g, cx + side * d * 0.1, cy - d * 0.12, d * 0.045, d * 0.11, lift(coat, 0.45), 1, side * 0.15);
      fur(cx + side * d * 0.1, cy - d * 0.12, d * 0.045, d * 0.11, 150);
    }
    ellipse(g, cx, cy - d * 0.14, d * 0.045, d * 0.035, mix(coat, '#f0e8d8', 0.6));
    ellipse(g, cx, cy - d * 0.155, d * 0.018, d * 0.013, '#140c08');
    for (const side of [-1, 1]) {
      ellipse(g, cx + side * d * 0.04, cy - d * 0.22, d * 0.013, d * 0.012, '#1a0e08');
      ellipse(g, cx + side * d * 0.04 - d * 0.004, cy - d * 0.224, d * 0.004, d * 0.004, '#fff', 0.8);
    }
    g.fillStyle = css('#8a1a1a');
    g.fillRect(cx - d * 0.07, cy - d * 0.1, d * 0.14, d * 0.015);
  } else if (pose === 'sleeper' || pose === 'empty') {
    // a desk under a window full of stars; the boy asleep on his arms at it (or the chair left empty)
    const x0 = w * 0.58;
    const y0 = h * 0.1;
    g.fillStyle = css('#0e1430');
    g.fillRect(x0, y0, w * 0.32, h * 0.34);
    for (let i = 0; i < 40; i++) ellipse(g, x0 + rnd() * w * 0.32, y0 + rnd() * h * 0.34, 1 + rnd() * 1.6, 1 + rnd() * 1.6, '#f0f0ff', 0.4 + rnd() * 0.6);
    g.strokeStyle = css('#3a2a1a');
    g.lineWidth = w * 0.012;
    g.strokeRect(x0, y0, w * 0.32, h * 0.34);
    g.beginPath();
    g.moveTo(x0 + w * 0.16, y0);
    g.lineTo(x0 + w * 0.16, y0 + h * 0.34);
    g.stroke();
    g.fillStyle = css('#3a2414');
    g.fillRect(w * 0.06, h * 0.64, w * 0.88, h * 0.05);
    g.fillRect(w * 0.1, h * 0.69, w * 0.03, h * 0.24);
    g.fillRect(w * 0.86, h * 0.69, w * 0.03, h * 0.24);
    // the telescope on the desk
    g.strokeStyle = css('#b08a3e');
    g.lineWidth = w * 0.022;
    g.beginPath();
    g.moveTo(w * 0.62, h * 0.63);
    g.lineTo(w * 0.86, h * 0.47);
    g.stroke();
    glaze(g, w * 0.5, h * 0.62, w * 0.12, h * 0.08, '#ffc870', 0.4);
    ellipse(g, w * 0.5, h * 0.6, w * 0.012, h * 0.03, '#efe6d2');
    ellipse(g, w * 0.5, h * 0.565, w * 0.008, h * 0.012, '#ffd890');
    if (pose === 'sleeper') {
      const r0 = w * 0.07;
      const cx = w * 0.32;
      const cy = h * 0.55;
      const back = (p) => p.ellipse(cx + r0 * 0.2, cy + r0 * 0.6, r0 * 2.6, r0 * 1.2, -0.1, 0, Math.PI * 2);
      g.beginPath();
      back(g);
      g.fillStyle = css(lift(s.dress, 0.5));
      g.fill();
      folds(g, rnd, { path: back, box: [cx - r0 * 2.6, cy - r0 * 0.6, cx + r0 * 2.8, cy + r0 * 1.8], cloth: s.dress, n: 300, wid: r0 * 0.2, len: r0 * 0.8 });
      head(g, rnd, { cx, cy, r: r0 * 0.75, ...s.sitter, turn: 0.15, asleep: true });
      for (const side of [-1, 1]) ellipse(g, cx + side * r0 * 1.3, cy + r0 * 1.1, r0 * 1.1, r0 * 0.38, lift(s.dress, 0.85), 1, side * 0.1);
    } else {
      const c = '#4a2a1a';
      g.fillStyle = css(c);
      g.fillRect(w * 0.26, h * 0.34, w * 0.2, h * 0.3);
      lay(g, rnd, { path: (p) => p.rect(w * 0.26, h * 0.34, w * 0.2, h * 0.3), box: [w * 0.26, h * 0.34, w * 0.46, h * 0.64], n: 60, len: 30, wid: 8, a: 0.6, ang: () => Math.PI / 2, colour: (x) => mix('#6a4a30', '#20140c', (x - w * 0.26) / (w * 0.2)) });
      g.fillRect(w * 0.24, h * 0.62, w * 0.24, h * 0.04);
    }
  } else if (pose === 'lady') {
    // a large lady in pink silk with a goblet, very pleased with herself (or her back turned, sulking)
    const cx = w * 0.5;
    const r0 = Math.min(w, h) * 0.1;
    const cy = h * 0.3;
    const gown = (p) => {
      p.moveTo(cx - r0 * 1.4, cy + r0 * 1.6);
      p.bezierCurveTo(cx - r0 * 4.8, cy + r0 * 2.2, cx - r0 * 4.6, cy + r0 * 5.5, cx - r0 * 4.4, h + 4);
      p.lineTo(cx + r0 * 4.4, h + 4);
      p.bezierCurveTo(cx + r0 * 4.6, cy + r0 * 5.5, cx + r0 * 4.8, cy + r0 * 2.2, cx + r0 * 1.4, cy + r0 * 1.6);
      p.closePath();
    };
    g.beginPath();
    gown(g);
    g.fillStyle = css(lift(s.dress, 0.6));
    g.fill();
    folds(g, rnd, { path: gown, box: [cx - r0 * 4.8, cy + r0 * 1.5, cx + r0 * 4.8, h], cloth: s.dress, n: 1100, wid: r0 * 0.22, len: r0 * 1.2, fold: 6, light: -0.8, sheen: 0.6 });
    if (s.back) {
      hairBack(g, rnd, { cx, cy, r: r0, hair: s.sitter.hair, style: 'curls' });
      ellipse(g, cx, cy, r0 * 1.15, r0 * 1.3, lift(s.sitter.hair, 0.8));
    } else {
      ellipse(g, cx, cy + r0 * 1.9, r0 * 1.8, r0 * 0.75, SKIN_LIT[s.sitter.skin] ?? '#f0c0a8');
      glaze(g, cx + r0 * 0.6, cy + r0 * 2.1, r0 * 1.2, r0 * 0.5, '#8a4a3a', 0.35);
      for (let i = 0; i < 16; i++) ellipse(g, cx - r0 * 1.2 + i * r0 * 0.16, cy + r0 * 1.6 + Math.sin((i / 15) * Math.PI) * r0 * 0.7, r0 * 0.07, r0 * 0.07, '#f4ece0');
      head(g, rnd, { cx, cy, r: r0, ...s.sitter, look: s.look ?? 0 });
      holds(g, rnd, { x: cx + r0 * 2.6, y: cy + r0 * 3.4, r: r0, skin: SKIN_LIT[s.sitter.skin] ?? '#f0c0a8', what: 'goblet' });
    }
  }
}

export const pickFrom = pick;
export { blob };
