// The portal gun's painted maps (./portalGun.js's), each a canvas drawn in
// code at the size lib/detail gives this device: the housing's wear (its
// colour and its bump: 4,096 texels as designed, 8,192 at ultra, 512 on a
// weak device), the display's red digits, the fluid's glow and the label on
// its side. Where there's no canvas (a test in Node) each is null and the gun
// is its plain materials.
//
//   SEGMENTS: which of a digit's seven bars are lit for each character it shows
//   barsOf(ch) → [a, b, c, d, e, f, g] booleans, clockwise from the top, the middle last
//   paintWear(level), paintDisplay(text, level), paintFluid(level), paintLabel(level)
//     → a canvas, or null

import { hasCanvas } from '../../../lib/canvas';
import { detailCanvas } from '../../../lib/three/textures';

// a, b, c, d, e, f, g: top, top right, bottom right, bottom, bottom left, top left, middle
export const SEGMENTS = {
  0: 'abcdef',
  1: 'bc',
  2: 'abdeg',
  3: 'abcdg',
  4: 'bcfg',
  5: 'acdfg',
  6: 'acdefg',
  7: 'abc',
  8: 'abcdefg',
  9: 'abcdfg',
  C: 'adef',
  '-': 'g',
  ' ': '',
};
export const barsOf = (ch) => {
  const lit = SEGMENTS[String(ch).toUpperCase()] ?? '';
  return [...'abcdefg'].map((s) => lit.includes(s));
};

// a small generator of its own, so a gun is painted the same every time
const rng = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

// the housing: pale enamel, a little mottled, fine scratches down to the
// metal, speckle, and grime gathered toward the edges of a panel
export function paintWear(level) {
  if (!hasCanvas()) return null;
  const S = 4096;
  const { canvas, ctx } = detailCanvas(S, S, { level });
  const r = rng(137);
  ctx.fillStyle = '#e9e9e4';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 180; i++) {
    const x = r() * S;
    const y = r() * S;
    const rad = 90 + r() * 420;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const dark = r() < 0.55;
    g.addColorStop(0, dark ? 'rgba(120,124,120,0.07)' : 'rgba(255,255,255,0.09)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // grime toward the edges
  const edge = ctx.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.74);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, 'rgba(58,62,54,0.34)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, S, S);
  // speckle
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = r() < 0.7 ? `rgba(70,74,70,${0.05 + r() * 0.12})` : `rgba(255,255,255,${0.08 + r() * 0.14})`;
    const d = 1 + r() * 5;
    ctx.fillRect(r() * S, r() * S, d, d);
  }
  // scratches: a dark cut with a bright lip beside it
  ctx.lineCap = 'round';
  for (let i = 0; i < 1100; i++) {
    const x = r() * S;
    const y = r() * S;
    const a = r() * Math.PI * 2;
    const len = 30 + r() * r() * 700;
    const bend = (r() - 0.5) * len * 0.3;
    const x2 = x + Math.cos(a) * len;
    const y2 = y + Math.sin(a) * len;
    const w = 0.8 + r() * 2.6;
    for (const [dx, colour] of [
      [0, `rgba(52,56,54,${0.18 + r() * 0.36})`],
      [w, `rgba(255,255,255,${0.16 + r() * 0.2})`],
    ]) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x + dx, y + dx);
      ctx.quadraticCurveTo((x + x2) / 2 + bend, (y + y2) / 2 - bend, x2 + dx, y2 + dx);
      ctx.stroke();
    }
  }
  // chips, where a corner has been knocked
  for (let i = 0; i < 60; i++) {
    const x = r() < 0.5 ? r() * S * 0.08 + (r() < 0.5 ? 0 : S * 0.92) : r() * S;
    const y = r() * S;
    ctx.fillStyle = `rgba(96,100,104,${0.3 + r() * 0.4})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 6 + r() * 26, 4 + r() * 14, r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

// the display: four red seven-bar digits on black glass, the unlit bars a faint ember
export function paintDisplay(text = 'C137', level) {
  if (!hasCanvas()) return null;
  const W = 1024;
  const H = 384;
  const { canvas, ctx } = detailCanvas(W, H, { level });
  ctx.fillStyle = '#060304';
  ctx.fillRect(0, 0, W, H);
  const chars = [...String(text).padEnd(4).slice(0, 4)];
  const dw = 150; // a digit's width, its bars' length
  const dh = 250;
  const t = 30; // a bar's thickness
  const gap = (W - chars.length * dw) / (chars.length + 1);
  const bar = (x, y, w, h, on) => {
    ctx.fillStyle = on ? '#ff3a2a' : 'rgba(120,16,10,0.22)';
    ctx.shadowColor = on ? '#ff2a1a' : 'transparent';
    ctx.shadowBlur = on ? 34 : 0;
    const k = Math.min(w, h) / 2;
    ctx.beginPath();
    if (w > h) {
      ctx.moveTo(x + k, y);
      ctx.lineTo(x + w - k, y);
      ctx.lineTo(x + w, y + k);
      ctx.lineTo(x + w - k, y + h);
      ctx.lineTo(x + k, y + h);
      ctx.lineTo(x, y + k);
    } else {
      ctx.moveTo(x, y + k);
      ctx.lineTo(x + k, y);
      ctx.lineTo(x + w, y + k);
      ctx.lineTo(x + w, y + h - k);
      ctx.lineTo(x + k, y + h);
      ctx.lineTo(x, y + h - k);
    }
    ctx.closePath();
    ctx.fill();
  };
  chars.forEach((ch, i) => {
    const x = gap + i * (dw + gap);
    const y = (H - dh) / 2;
    const [a, b, c, d, e, f, g] = barsOf(ch);
    const half = (dh - t) / 2;
    bar(x + t / 2, y, dw - t, t, a);
    bar(x + dw - t, y + t / 2, t, half, b);
    bar(x + dw - t, y + t / 2 + half, t, half, c);
    bar(x + t / 2, y + dh - t, dw - t, t, d);
    bar(x, y + t / 2 + half, t, half, e);
    bar(x, y + t / 2, t, half, f);
    bar(x + t / 2, y + half, dw - t, t, g);
  });
  ctx.shadowBlur = 0;
  // the glass's scan lines
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < H; y += 8) ctx.fillRect(0, y, W, 3);
  return canvas;
}

// the fluid: bright green, brighter up its middle, with bubbles; it tiles top
// to bottom, so it's scrolled to rise
export function paintFluid(level) {
  if (!hasCanvas()) return null;
  const W = 512;
  const H = 1024;
  const { canvas, ctx } = detailCanvas(W, H, { level });
  const r = rng(42);
  const side = ctx.createLinearGradient(0, 0, W, 0);
  side.addColorStop(0, '#1c8f1a');
  side.addColorStop(0.5, '#7dff4a');
  side.addColorStop(1, '#1c8f1a');
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, W, H);
  // slow swirls, drawn twice a tile apart so the join doesn't show
  for (let i = 0; i < 46; i++) {
    const x = r() * W;
    const y = r() * H;
    const rad = 40 + r() * 130;
    for (const oy of [-H, 0, H]) {
      const g = ctx.createRadialGradient(x, y + oy, 0, x, y + oy, rad);
      g.addColorStop(0, r() < 0.5 ? 'rgba(214,255,150,0.34)' : 'rgba(8,90,20,0.3)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - rad, y + oy - rad, rad * 2, rad * 2);
    }
  }
  for (let i = 0; i < 70; i++) {
    const x = r() * W;
    const y = r() * H;
    const rad = 4 + r() * r() * 22;
    for (const oy of [-H, 0, H]) {
      ctx.strokeStyle = 'rgba(236,255,214,0.85)';
      ctx.lineWidth = Math.max(1.5, rad * 0.16);
      ctx.beginPath();
      ctx.arc(x, y + oy, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.arc(x - rad * 0.35, y + oy - rad * 0.35, rad * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvas;
}

// the label on its side: a hazard band, what's in the tube, whose it is
export function paintLabel(level) {
  if (!hasCanvas()) return null;
  const W = 1024;
  const H = 512;
  const { canvas, ctx } = detailCanvas(W, H, { level });
  ctx.fillStyle = '#f1efe6';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, 92);
  ctx.clip();
  ctx.fillStyle = '#f4c61f';
  ctx.fillRect(0, 0, W, 92);
  ctx.fillStyle = '#17181a';
  for (let x = -120; x < W + 120; x += 92) {
    ctx.beginPath();
    ctx.moveTo(x, 92);
    ctx.lineTo(x + 46, 92);
    ctx.lineTo(x + 138, 0);
    ctx.lineTo(x + 92, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#17181a';
  ctx.textBaseline = 'top';
  ctx.font = '700 104px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('PORTAL FLUID', 40, 122);
  ctx.font = '600 50px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('KEEP UPRIGHT · DO NOT SHAKE', 42, 250);
  ctx.font = '500 40px "Courier New", monospace';
  ctx.fillText('DIM C-137 · UNIT 01 · 5 kV', 42, 330);
  ctx.fillText('SN 0137-RS-0001', 42, 386);
  ctx.strokeStyle = '#17181a';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, W - 28, H - 28);
  // a green drop, in a ring
  ctx.strokeStyle = '#1f8f2a';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(W - 130, 330, 84, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#35c234';
  ctx.beginPath();
  ctx.moveTo(W - 130, 268);
  ctx.bezierCurveTo(W - 70, 340, W - 86, 392, W - 130, 392);
  ctx.bezierCurveTo(W - 174, 392, W - 190, 340, W - 130, 268);
  ctx.fill();
  return canvas;
}
