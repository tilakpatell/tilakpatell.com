// The walkway’s canvas cabinets, drawn: Space Mortyball (the cruiser, Morty’s
// head, the Federation’s Gromflomites and the odd Mega Seed against the
// stars) and Cronenberg Crush (nine portals and whoever comes out of them).
// Flat colour and a dark line, as the show draws; a 2D canvas, no WebGL.
// The rules are ./mortyball.js and ./cronenberg.js; ./Arcade.jsx calls
// these once a frame with the canvas’s size in its own pixels.
//
//   drawMortyball(ctx, game, w, h, t, sparks)
//   drawCronenberg(ctx, game, w, h, t, { cursor, zaps })
//   fitField(w, h, fw, fh) → { s, ox, oy }   the field scaled into the canvas, centred
//   cellAt(x, y, w, h) → a portal’s cell under a point, or null

import { FIELD, TUNING as BALL } from './mortyball';
import { GRID, heightOf } from './cronenberg';

const INK = '#1b1424';
const TAU = Math.PI * 2;

// the field fitted inside the canvas, as large as it goes and centred
// (`fitInside` in proofs/Proofs/Arcade.lean: its corners land inside the canvas)
export function fitField(w, h, fw = FIELD.w, fh = FIELD.h) {
  const s = Math.min(w / fw, h / fh);
  return { s, ox: (w - fw * s) / 2, oy: (h - fh * s) / 2 };
}

// a few hundred stars, the same every frame (a seeded spread)
const STARS = Array.from({ length: 120 }, (_, i) => {
  const a = Math.sin(i * 127.1) * 43758.5453;
  const b = Math.sin(i * 311.7) * 43758.5453;
  return { x: a - Math.floor(a), y: b - Math.floor(b), r: 0.6 + ((i * 7) % 5) * 0.25, tw: (i * 0.37) % TAU };
});

function stars(ctx, w, h, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0b1030');
  sky.addColorStop(1, '#1a0b2e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  for (const st of STARS) {
    ctx.globalAlpha = 0.45 + 0.4 * Math.sin(t * 1.7 + st.tw);
    ctx.fillStyle = '#e8f4ff';
    ctx.beginPath();
    ctx.arc(st.x * w, st.y * h, st.r * (w / 400), 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// a Gromflomite’s head: the insect’s green, two great black eyes, feelers;
// an officer darker, with his cap’s band, cracked once hit
function gromflomite(ctx, x, y, w, h, kind, hp, line) {
  const officer = kind === 'officer';
  ctx.fillStyle = officer ? '#4f8f3a' : '#86cf5a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = line;
  roundRect(ctx, x, y, w, h, h * 0.45);
  ctx.fill();
  ctx.stroke();
  // feelers
  ctx.beginPath();
  ctx.moveTo(x + w * 0.38, y + h * 0.1);
  ctx.quadraticCurveTo(x + w * 0.3, y - h * 0.35, x + w * 0.22, y - h * 0.3);
  ctx.moveTo(x + w * 0.62, y + h * 0.1);
  ctx.quadraticCurveTo(x + w * 0.7, y - h * 0.35, x + w * 0.78, y - h * 0.3);
  ctx.stroke();
  if (officer) {
    ctx.fillStyle = '#2f5aa8';
    ctx.fillRect(x + w * 0.12, y + h * 0.08, w * 0.76, h * 0.2);
  }
  for (const ex of [0.33, 0.67]) {
    ctx.fillStyle = '#0d0a12';
    ctx.beginPath();
    ctx.ellipse(x + w * ex, y + h * 0.58, w * 0.12, h * 0.26, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + w * ex - w * 0.04, y + h * 0.48, h * 0.07, 0, TAU);
    ctx.fill();
  }
  if (officer && hp === 1) {
    ctx.strokeStyle = '#f4ecff';
    ctx.lineWidth = line * 0.7;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.8, y + h * 0.15);
    ctx.lineTo(x + w * 0.7, y + h * 0.45);
    ctx.lineTo(x + w * 0.82, y + h * 0.6);
    ctx.stroke();
  }
}

// a Mega Seed, as the pilot has them: a brown teardrop, round at the foot and
// pointed at the top, its husk furrowed, with a warm glow round it so it
// reads as the prize it is
function megaSeed(ctx, cx, cy, size, t, line) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.sin(t * 3) * 0.25);
  const h = size * 0.62;
  const w = size * 0.42;
  const drop = () => {
    ctx.beginPath();
    ctx.moveTo(0, -h);
    ctx.bezierCurveTo(w * 0.55, -h * 0.55, w * 1.05, h * 0.05, w * 0.9, h * 0.5);
    ctx.bezierCurveTo(w * 0.7, h * 1.02, -w * 0.7, h * 1.02, -w * 0.9, h * 0.5);
    ctx.bezierCurveTo(-w * 1.05, h * 0.05, -w * 0.55, -h * 0.55, 0, -h);
  };
  ctx.shadowColor = '#ffb85a';
  ctx.shadowBlur = size * 0.7;
  ctx.fillStyle = '#8a5432';
  drop();
  ctx.fill();
  ctx.shadowBlur = 0;
  // (the husk's furrows, from the point down)
  ctx.save();
  drop();
  ctx.clip();
  ctx.strokeStyle = '#5a3018';
  ctx.lineWidth = Math.max(1, line * 0.6);
  for (const k of [-0.55, -0.2, 0.15, 0.5]) {
    ctx.beginPath();
    ctx.moveTo(k * w * 0.3, -h * 0.85);
    ctx.quadraticCurveTo(k * w * 1.3, 0, k * w * 0.9, h * 0.95);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = line;
  drop();
  ctx.stroke();
  ctx.restore();
}

// the cruiser from behind: the hull, the glass, the green under it
function cruiser(ctx, cx, cy, w, h, wide, t, line) {
  ctx.save();
  ctx.translate(cx, cy);
  if (wide) {
    ctx.shadowColor = '#ffcf4a';
    ctx.shadowBlur = h * 1.2;
  }
  ctx.fillStyle = 'rgba(157, 255, 90, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, h * 0.9, w * 0.38, h * 0.35, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#c4cad2';
  ctx.strokeStyle = INK;
  ctx.lineWidth = line;
  ctx.beginPath();
  ctx.ellipse(0, h * 0.35, w / 2, h * 0.5, 0, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();
  ctx.fillStyle = '#9fd4e6';
  ctx.beginPath();
  ctx.ellipse(0, h * 0.05, w * 0.22, h * 0.55, 0, Math.PI, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // the lights round its rim
  for (let i = -2; i <= 2; i++) {
    ctx.fillStyle = (Math.floor(t * 6) + i) % 2 ? '#ff5a6a' : '#ffd23a';
    ctx.beginPath();
    ctx.arc(i * w * 0.17, h * 0.42, h * 0.11, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

// Morty’s head: his skin, his brown hair, worried eyes
function mortyHead(ctx, cx, cy, r, line) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = line;
  ctx.fillStyle = '#f5d0a9';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7a4a24';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.15, r * 0.98, Math.PI * 1.08, Math.PI * 1.92);
  ctx.closePath();
  ctx.fill();
  for (const ex of [-0.38, 0.38]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + ex * r, cy + r * 0.1, r * 0.3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(cx + ex * r, cy + r * 0.12, r * 0.08, 0, TAU);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.62, r * 0.18, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
}

export function drawMortyball(ctx, g, w, h, t, sparks = []) {
  stars(ctx, w, h, t);
  const { s, ox, oy } = fitField(w, h);
  const X = (x) => ox + x * s;
  const Y = (y) => oy + y * s;
  const line = Math.max(1.5, s * 0.004);
  // the field’s edge
  ctx.strokeStyle = 'rgba(157, 255, 90, 0.35)';
  ctx.lineWidth = line;
  ctx.strokeRect(X(0), Y(0), FIELD.w * s, FIELD.h * s);
  for (const b of g.bricks) {
    if (b.kind === 'seed') {
      ctx.fillStyle = 'rgba(255, 180, 58, 0.18)';
      roundRect(ctx, X(b.x), Y(b.y), b.w * s, b.h * s, b.h * s * 0.45);
      ctx.fill();
      megaSeed(ctx, X(b.x + b.w / 2), Y(b.y + b.h / 2), b.h * s * 0.95, t, line);
    } else gromflomite(ctx, X(b.x), Y(b.y), b.w * s, b.h * s, b.kind, b.hp, line);
  }
  // the sparks of a knock-out, fading as they fly
  for (const sp of sparks) {
    const age = t - sp.at;
    if (age < 0 || age > 0.6) continue;
    ctx.globalAlpha = 1 - age / 0.6;
    ctx.fillStyle = sp.colour;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + sp.at;
      ctx.beginPath();
      ctx.arc(X(sp.x + Math.cos(a) * age * 0.2), Y(sp.y + Math.sin(a) * age * 0.2), s * 0.008, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  const P = BALL.paddle;
  cruiser(ctx, X(g.paddle.x), Y(P.y), g.paddle.w * s, P.h * s * 1.6, g.wideT > 0, t, line);
  mortyHead(ctx, X(g.ball.x), Y(g.ball.y), BALL.ball.r * s * 1.15, line);
}

// ── Cronenberg Crush ──

// the nine portals’ middles and size in the canvas
export function grid(w, h) {
  const top = h * 0.06;
  const size = Math.min(w / GRID, (h - top) / GRID);
  const ox = (w - size * GRID) / 2;
  const oy = top + (h - top - size * GRID) / 2;
  return { size, ox, oy, at: (cell) => ({ x: ox + ((cell % GRID) + 0.5) * size, y: oy + (Math.floor(cell / GRID) + 0.5) * size }) };
}

export function cellAt(x, y, w, h) {
  const { size, ox, oy } = grid(w, h);
  const c = Math.floor((x - ox) / size);
  const r = Math.floor((y - oy) / size);
  return c >= 0 && c < GRID && r >= 0 && r < GRID ? r * GRID + c : null;
}

function portal(ctx, x, y, rx, ry, t, line) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#1f6b1f';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#9dff5a';
  ctx.lineWidth = line * 1.6;
  ctx.shadowColor = '#9dff5a';
  ctx.shadowBlur = rx * 0.35;
  ctx.stroke();
  ctx.shadowBlur = 0;
  // the swirl
  ctx.strokeStyle = '#c9ff5a';
  ctx.lineWidth = line;
  for (let i = 0; i < 3; i++) {
    const k = 0.3 + i * 0.22;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * k, ry * k, 0, t * (2 + i) + i, t * (2 + i) + i + Math.PI * 1.2);
    ctx.stroke();
  }
  ctx.restore();
}

// whoever’s out of a portal, from its middle up, `up` of the way risen
function creature(ctx, kind, who, x, y, size, up, t, line) {
  const r = size * 0.24;
  const cy = y - r * 0.4 - up * r * 1.1;
  ctx.strokeStyle = INK;
  ctx.lineWidth = line;
  if (kind === 'cronen') {
    // a Cronenberg: a lump of pink flesh, too many eyes, a reaching arm
    const wob = Math.sin(t * 6 + x) * r * 0.06;
    ctx.fillStyle = '#e8879a';
    ctx.beginPath();
    ctx.moveTo(x - r * 1.1, cy + r);
    ctx.bezierCurveTo(x - r * 1.4, cy - r * 0.4, x - r * 0.4, cy - r * 1.4 + wob, x + r * 0.3, cy - r * 1.1);
    ctx.bezierCurveTo(x + r * 1.3, cy - r * 0.9, x + r * 1.3, cy + r * 0.2 - wob, x + r * 1.1, cy + r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c45a78';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.5, cy + r * 0.3, r * 0.35, r * 0.2, 0.4, 0, TAU);
    ctx.fill();
    for (const [ex, ey, er] of [[-0.45, -0.45, 0.26], [0.2, -0.6, 0.18], [0.55, -0.1, 0.22], [-0.1, 0.05, 0.14]]) {
      ctx.fillStyle = '#fffbe8';
      ctx.beginPath();
      ctx.arc(x + ex * r, cy + ey * r, er * r, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(x + ex * r + Math.sin(t * 2 + ex) * er * r * 0.3, cy + ey * r, er * r * 0.4, 0, TAU);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(x - r * 1.0, cy + r * 0.2);
    ctx.quadraticCurveTo(x - r * 1.8, cy - r * 0.3 + wob * 3, x - r * 1.6, cy - r * 1.0);
    ctx.lineWidth = r * 0.22;
    ctx.strokeStyle = '#e8879a';
    ctx.stroke();
    ctx.lineWidth = line;
    ctx.strokeStyle = INK;
    return;
  }
  if (kind === 'meeseeks') {
    ctx.fillStyle = '#6ec6f0';
    ctx.beginPath();
    ctx.ellipse(x, cy - r * 0.2, r * 0.75, r * 1.05, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    for (const ex of [-0.3, 0.3]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x + ex * r, cy - r * 0.45, r * 0.2, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(x + ex * r, cy - r * 0.45, r * 0.07, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#5a1a2a';
    ctx.beginPath();
    ctx.ellipse(x, cy + r * 0.25, r * 0.3, r * 0.22, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    return;
  }
  // a Smith who hasn’t been turned: their face and hair, and a heart over them (spare them)
  const hair = { jerry: '#7a4a24', beth: '#e8b04a', summer: '#d8582a' }[who] ?? '#7a4a24';
  ctx.fillStyle = '#f5d0a9';
  ctx.beginPath();
  ctx.ellipse(x, cy, r * 0.75, r * 0.9, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.ellipse(x, cy - r * 0.45, r * 0.8, r * 0.55, 0, Math.PI, TAU);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (who !== 'jerry') {
    ctx.beginPath();
    ctx.ellipse(x - r * 0.72, cy + r * 0.1, r * 0.18, r * 0.6, 0.15, 0, TAU);
    ctx.ellipse(x + r * 0.72, cy + r * 0.1, r * 0.18, r * 0.6, -0.15, 0, TAU);
    ctx.fill();
  }
  for (const ex of [-0.28, 0.28]) {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(x + ex * r, cy + r * 0.05, r * 0.08, 0, TAU);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x, cy + r * 0.35, r * 0.18, 0.2, Math.PI - 0.2);
  ctx.stroke();
  const hy = cy - r * 1.35 - Math.sin(t * 5) * r * 0.08;
  ctx.fillStyle = '#ff5a8a';
  ctx.beginPath();
  ctx.moveTo(x, hy + r * 0.22);
  ctx.bezierCurveTo(x - r * 0.4, hy - r * 0.05, x - r * 0.18, hy - r * 0.35, x, hy - r * 0.12);
  ctx.bezierCurveTo(x + r * 0.18, hy - r * 0.35, x + r * 0.4, hy - r * 0.05, x, hy + r * 0.22);
  ctx.fill();
}

export function drawCronenberg(ctx, g, w, h, t, { cursor = null, zaps = [] } = {}) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#3a1030');
  sky.addColorStop(1, '#160818');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const { size, at } = grid(w, h);
  const line = Math.max(1.5, size * 0.012);
  for (let cell = 0; cell < GRID * GRID; cell++) {
    const { x, y } = at(cell);
    const rx = size * 0.36;
    const ry = size * 0.14;
    const py = y + size * 0.26;
    portal(ctx, x, py, rx, ry, t, line);
    const o = g.out.find((q) => q.cell === cell);
    if (o) {
      // (risen out of the portal: clipped at its middle, so it comes up out of the swirl)
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - size / 2, y - size / 2, size, py - (y - size / 2));
      ctx.clip();
      creature(ctx, o.kind, o.who, x, py, size, heightOf(o), t, line);
      ctx.restore();
    }
    if (cursor === cell) {
      ctx.strokeStyle = '#ffd23a';
      ctx.lineWidth = line * 1.5;
      const k = size * 0.44;
      const c = size * 0.12;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(x + sx * k, y + sy * (k - c));
        ctx.lineTo(x + sx * k, y + sy * k);
        ctx.lineTo(x + sx * (k - c), y + sy * k);
        ctx.stroke();
      }
    }
  }
  // the portal gun’s zaps, from the foot of the screen, gone in a blink; a fizzle a puff
  for (const z of zaps) {
    const age = t - z.at;
    if (age < 0 || age > 0.25) continue;
    const { x, y } = at(z.cell);
    ctx.globalAlpha = 1 - age / 0.25;
    if (z.fizzle) {
      ctx.fillStyle = '#9a8aa8';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(x + Math.cos(i * 1.3) * size * 0.1 * (1 + age * 8), y + size * 0.1 - age * size * 0.6, size * 0.05, 0, TAU);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = z.oops ? '#ff5a6a' : '#c9ff5a';
      ctx.lineWidth = line * 2.2;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = size * 0.2;
      ctx.beginPath();
      ctx.moveTo(w / 2, h);
      const steps = 6;
      for (let i = 1; i <= steps; i++) {
        const k = i / steps;
        const jag = i < steps ? (i % 2 ? 1 : -1) * size * 0.06 : 0;
        ctx.lineTo(w / 2 + (x - w / 2) * k + jag, h + (y - h) * k);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }
  ctx.globalAlpha = 1;
}
