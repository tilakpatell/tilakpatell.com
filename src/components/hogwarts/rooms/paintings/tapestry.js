// The castle’s tapestries (./paint.js calls this): a woven picture, so its
// ground is a field of small flowers (millefleur) or a hall’s colours, its
// figures flat and bold as wool makes them, a border of leaves round it, and
// over all the weave: the warp’s ribs running up it and the weft’s steps
// across, so it reads as cloth and never as paint. Invented scenes only: a
// hunt in a wood, a lady’s garden, a beast in a fence, a coat of arms, a feast.
//
//   tapestry(g, rnd, w, h, s)

import { css, ellipse, lift, mix } from './brush';
import { tree } from './scenes';

const WOOL = { ground: '#2a3a2a', red: '#8a2a20', blue: '#2a3a5a', gold: '#b8903a', cream: '#d8c8a0', brown: '#5a3a22' };

function flowers(g, rnd, x0, y0, x1, y1, n) {
  const cols = [WOOL.cream, WOOL.red, '#c8a040', '#6a4a7a', '#d87050', '#8aa060'];
  for (let i = 0; i < n; i++) {
    const x = x0 + rnd() * (x1 - x0);
    const y = y0 + rnd() * (y1 - y0);
    const c = cols[Math.floor(rnd() * cols.length)];
    g.strokeStyle = css('#3a5a2a');
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, y + 14);
    g.lineTo(x, y);
    g.stroke();
    for (let k = 0; k < 5; k++) ellipse(g, x + Math.cos(k * 1.26) * 5, y + Math.sin(k * 1.26) * 5, 4, 3, c, 1, k * 1.26);
    ellipse(g, x, y, 2.5, 2.5, '#e8c040');
  }
}

// a figure as wool draws it: a long gown, a round head, a hat or a veil
function figure(g, x, y, s, { gown, hat = null, arm = 0 }) {
  g.fillStyle = css(gown);
  g.beginPath();
  g.moveTo(x - s * 0.15, y - s * 0.75);
  g.lineTo(x - s * 0.32, y);
  g.lineTo(x + s * 0.32, y);
  g.lineTo(x + s * 0.15, y - s * 0.75);
  g.closePath();
  g.fill();
  g.fillStyle = css(lift(gown, 0.6));
  for (let i = 0; i < 4; i++) g.fillRect(x - s * 0.2 + i * s * 0.12, y - s * 0.55, s * 0.03, s * 0.55);
  // the face in three wools, as a weaver shades it: lit, its colour, its shadow side; hair, brows, a mouth
  const fy = y - s * 0.85;
  ellipse(g, x, fy, s * 0.1, s * 0.12, '#b8876a');
  ellipse(g, x - s * 0.02, fy - s * 0.01, s * 0.075, s * 0.1, '#dcae8e');
  ellipse(g, x - s * 0.04, fy - s * 0.04, s * 0.03, s * 0.035, '#f0cdb0');
  ellipse(g, x + s * 0.05, fy + s * 0.02, s * 0.03, s * 0.06, '#a0705a', 0.8);
  g.fillStyle = css(hat ? '#4a2a18' : '#6a4422');
  g.beginPath();
  g.ellipse(x, fy - s * 0.06, s * 0.105, s * 0.075, 0, Math.PI, Math.PI * 2);
  g.fill();
  g.fillRect(x - s * 0.105, fy - s * 0.06, s * 0.035, s * 0.14);
  for (const sd of [-1, 1]) {
    ellipse(g, x + sd * s * 0.038, fy - s * 0.005, s * 0.016, s * 0.011, '#f4ece0');
    ellipse(g, x + sd * s * 0.038, fy - s * 0.005, s * 0.008, s * 0.009, '#2a1a10');
    g.fillStyle = css('#4a2a18');
    g.fillRect(x + sd * s * 0.038 - s * 0.02, fy - s * 0.03, s * 0.04, s * 0.006);
  }
  g.fillStyle = css('#8a4a3a');
  g.fillRect(x - s * 0.025, fy + s * 0.06, s * 0.05, s * 0.01);
  g.fillStyle = css('#a8705a');
  g.fillRect(x + s * 0.005, fy + s * 0.005, s * 0.012, s * 0.04);
  if (hat) {
    g.fillStyle = css(hat);
    g.fillRect(x - s * 0.13, y - s * 1.02, s * 0.26, s * 0.08);
  }
  g.strokeStyle = css(gown);
  g.lineWidth = s * 0.06;
  g.beginPath();
  g.moveTo(x + s * 0.1, y - s * 0.65);
  g.lineTo(x + s * 0.32, y - s * (0.6 + arm * 0.3));
  g.stroke();
}

function beast(g, x, y, s, c, { horn = false } = {}) {
  ellipse(g, x, y - s * 0.4, s * 0.5, s * 0.22, c);
  for (const lx of [-0.35, -0.2, 0.25, 0.4]) {
    g.fillStyle = css(lift(c, 0.8));
    g.fillRect(x + lx * s, y - s * 0.25, s * 0.06, s * 0.3);
  }
  ellipse(g, x + s * 0.55, y - s * 0.7, s * 0.14, s * 0.22, c, 1, -0.5);
  ellipse(g, x + s * 0.68, y - s * 0.85, s * 0.18, s * 0.09, c, 1, 0.3);
  ellipse(g, x + s * 0.66, y - s * 0.88, s * 0.02, s * 0.02, '#1a1008');
  if (horn) {
    g.fillStyle = css(WOOL.gold);
    g.beginPath();
    g.moveTo(x + s * 0.62, y - s * 0.92);
    g.lineTo(x + s * 0.9, y - s * 1.3);
    g.lineTo(x + s * 0.68, y - s * 0.9);
    g.fill();
  }
  g.strokeStyle = css(lift(c, 0.8));
  g.lineWidth = s * 0.04;
  g.beginPath();
  g.moveTo(x - s * 0.5, y - s * 0.45);
  g.quadraticCurveTo(x - s * 0.75, y - s * 0.5, x - s * 0.7, y - s * 0.2);
  g.stroke();
}

export function tapestry(g, rnd, w, h, s) {
  const theme = s.theme ?? 'garden';
  const bw = Math.min(w, h) * 0.07;
  const field = theme === 'heraldic' ? WOOL.red : theme === 'feast' ? '#3a2a20' : WOOL.ground;
  g.fillStyle = css(field);
  g.fillRect(0, 0, w, h);
  const x0 = bw;
  const y0 = bw;
  const x1 = w - bw;
  const y1 = h - bw;
  if (theme === 'heraldic') {
    // a field of small lions’ heads (no house’s: a quartered shield of the castle’s own invention)
    for (let y = y0 + 20; y < y1; y += 60) for (let x = x0 + 20 + ((y / 60) % 2) * 30; x < x1; x += 60) ellipse(g, x, y, 6, 6, WOOL.gold, 0.6);
    const cx = w / 2;
    const cy = h / 2;
    const sw = Math.min(x1 - x0, y1 - y0) * 0.32;
    const shield = (p) => {
      p.moveTo(cx - sw, cy - sw * 1.1);
      p.lineTo(cx + sw, cy - sw * 1.1);
      p.lineTo(cx + sw, cy + sw * 0.2);
      p.quadraticCurveTo(cx + sw, cy + sw * 1.1, cx, cy + sw * 1.4);
      p.quadraticCurveTo(cx - sw, cy + sw * 1.1, cx - sw, cy + sw * 0.2);
      p.closePath();
    };
    g.save();
    g.beginPath();
    shield(g);
    g.clip();
    const q = [WOOL.blue, WOOL.gold, WOOL.gold, WOOL.blue];
    q.forEach((c, i) => {
      g.fillStyle = css(c);
      g.fillRect(cx - sw + (i % 2) * sw, cy - sw * 1.1 + Math.floor(i / 2) * sw * 1.25, sw, sw * 1.25);
    });
    for (const [qx, qy, c] of [[cx - sw / 2, cy - sw * 0.5, WOOL.gold], [cx + sw / 2, cy + sw * 0.75, WOOL.gold]]) {
      ellipse(g, qx, qy, sw * 0.2, sw * 0.2, c);
      g.fillStyle = css(WOOL.blue);
      g.fillRect(qx - sw * 0.03, qy - sw * 0.35, sw * 0.06, sw * 0.7);
    }
    for (const [qx, qy] of [[cx + sw / 2, cy - sw * 0.5], [cx - sw / 2, cy + sw * 0.75]]) {
      g.fillStyle = css(WOOL.blue);
      g.beginPath();
      g.moveTo(qx, qy - sw * 0.3);
      g.lineTo(qx + sw * 0.25, qy + sw * 0.2);
      g.lineTo(qx - sw * 0.25, qy + sw * 0.2);
      g.fill();
    }
    g.restore();
    g.strokeStyle = css(WOOL.cream);
    g.lineWidth = 8;
    g.beginPath();
    shield(g);
    g.stroke();
    // (two beasts holding it up, a scroll under it)
    beast(g, cx - sw * 1.5, cy + sw * 0.6, sw * 0.9, WOOL.cream);
    g.save();
    g.translate(cx + sw * 1.5, 0);
    g.scale(-1, 1);
    beast(g, 0, cy + sw * 0.6, sw * 0.9, WOOL.cream, { horn: true });
    g.restore();
    g.fillStyle = css(WOOL.cream);
    g.fillRect(cx - sw * 1.2, cy + sw * 1.55, sw * 2.4, sw * 0.3);
  } else {
    flowers(g, rnd, x0, y0, x1, y1, Math.round(((x1 - x0) * (y1 - y0)) / 900));
    const ground = y1 - (y1 - y0) * 0.12;
    if (theme === 'hunt') {
      for (let i = 0; i < 4; i++) tree(g, rnd, x0 + ((x1 - x0) * (i + 0.5)) / 4, ground - (y1 - y0) * 0.35, (y1 - y0) * 0.35, { leaf: '#3a5a3a' });
      beast(g, x0 + (x1 - x0) * 0.68, ground, (y1 - y0) * 0.22, '#a07040');
      for (let i = 0; i < 3; i++) beast(g, x0 + (x1 - x0) * (0.25 + i * 0.1), ground + 10, (y1 - y0) * 0.1, WOOL.cream);
      figure(g, x0 + (x1 - x0) * 0.15, ground, (y1 - y0) * 0.4, { gown: WOOL.blue, hat: WOOL.red, arm: 1 });
    } else if (theme === 'garden' || theme === 'feast') {
      const n = theme === 'feast' ? 5 : 3;
      if (theme === 'feast') {
        g.fillStyle = css(WOOL.cream);
        g.fillRect(x0 + 20, ground - (y1 - y0) * 0.25, x1 - x0 - 40, (y1 - y0) * 0.05);
      }
      for (let i = 0; i < n; i++) figure(g, x0 + ((x1 - x0) * (i + 0.5)) / n, ground, (y1 - y0) * 0.55, { gown: [WOOL.red, WOOL.blue, '#6a4a7a', WOOL.gold, WOOL.brown][i % 5], hat: i % 2 ? WOOL.gold : null, arm: rnd() });
    } else if (theme === 'unicorn') {
      // a white beast with one horn inside a round fence, a tree over it
      const cx = (x0 + x1) / 2;
      tree(g, rnd, cx, ground - (y1 - y0) * 0.3, (y1 - y0) * 0.45, { leaf: '#3a6a3a' });
      beast(g, cx - (y1 - y0) * 0.1, ground, (y1 - y0) * 0.3, '#e8e0d0', { horn: true });
      g.strokeStyle = css(WOOL.brown);
      g.lineWidth = 6;
      g.beginPath();
      g.ellipse(cx, ground - 20, (x1 - x0) * 0.32, (y1 - y0) * 0.08, 0, 0, Math.PI);
      g.stroke();
      for (let i = 0; i < 14; i++) {
        const a = (i / 13) * Math.PI;
        g.fillStyle = css(WOOL.brown);
        g.fillRect(cx + Math.cos(a) * (x1 - x0) * 0.32 - 3, ground - 20 + Math.sin(a) * (y1 - y0) * 0.08 - 40, 6, 40);
      }
    }
  }
  // the border: a band of leaves and blossoms, gold edged
  const band = (bx, by, bwid, bh) => {
    g.fillStyle = css(WOOL.blue);
    g.fillRect(bx, by, bwid, bh);
    const along = bwid > bh;
    const len = along ? bwid : bh;
    for (let t = 0; t < len; t += 28) {
      const x = along ? bx + t : bx + bwid / 2;
      const y = along ? by + bh / 2 : by + t;
      ellipse(g, x, y, 12, 6, '#4a6a3a', 1, along ? 0.6 : 2.2);
      ellipse(g, x + (along ? 14 : 0), y + (along ? 0 : 14), 5, 5, t % 56 ? WOOL.red : WOOL.cream);
    }
  };
  band(0, 0, w, bw);
  band(0, h - bw, w, bw);
  band(0, 0, bw, h);
  band(w - bw, 0, bw, h);
  g.strokeStyle = css(WOOL.gold);
  g.lineWidth = 4;
  g.strokeRect(bw, bw, w - bw * 2, h - bw * 2);
  g.strokeRect(2, 2, w - 4, h - 4);
  // the weave over all: the warp’s ribs up it, the weft’s little steps across, faded toward the light
  g.globalAlpha = 0.16;
  g.fillStyle = '#000';
  for (let x = 0; x < w; x += 5) g.fillRect(x, 0, 1.6, h);
  g.globalAlpha = 0.1;
  g.fillStyle = '#fff';
  for (let y = 0; y < h; y += 4) for (let x = (y / 4) % 2 ? 0 : 2.5; x < w; x += 5) g.fillRect(x, y, 2.5, 1.5);
  g.globalAlpha = 1;
  g.fillStyle = css(mix('#c8b890', '#ffffff', 0.2), 0.12);
  g.fillRect(0, 0, w, h);
}
