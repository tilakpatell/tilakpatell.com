// The Falcon's little screens (./falcon.js hangs them on its consoles, in
// hoods): what each draws on its canvas, `draw(ctx, w, h, t)`, about as
// often as its screen asks (../kit.js's screen).

import { rng } from '../kit';

// little screens: a scope with a sweep, a tactical grid, a column of numbers
const AMBER = '#ffb347';
const GREEN = '#7dffa8';
const CYAN = '#8fd4ff';

// CRT phosphor glass finish: dark smoked edges, horizontal scanlines, subtle bezel shadow
function crtFinish(g, w, h) {
  const step = Math.max(2, Math.round(h / 120));
  g.fillStyle = 'rgba(0,0,0,0.34)';
  for (let y = 0; y < h; y += step) g.fillRect(0, y, w, 1);

  const cx = w / 2;
  const cy = h / 2;
  const vig = g.createRadialGradient(cx, cy, Math.min(w, h) * 0.22, cx, cy, Math.max(w, h) * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(0.7, 'rgba(0,0,0,0.22)');
  vig.addColorStop(1, 'rgba(0,0,0,0.78)');
  g.fillStyle = vig;
  g.fillRect(0, 0, w, h);

  g.strokeStyle = 'rgba(0,0,0,0.7)';
  g.lineWidth = Math.max(3, Math.round(w * 0.025));
  g.strokeRect(0, 0, w, h);
}

export function scope(g, w, h, t) {
  g.fillStyle = '#020906';
  g.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  const rad = Math.min(w, h) * 0.43;

  g.strokeStyle = 'rgba(125,255,168,0.32)';
  g.lineWidth = Math.max(1, w / 220);
  for (let r = 1; r <= 3; r++) {
    g.beginPath();
    g.arc(cx, cy, (r * rad) / 3, 0, Math.PI * 2);
    g.stroke();
  }
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    const inner = i % 6 === 0 ? rad * 0.86 : rad * 0.93;
    g.beginPath();
    g.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
    g.lineTo(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(cx - rad, cy);
  g.lineTo(cx + rad, cy);
  g.moveTo(cx, cy - rad);
  g.lineTo(cx, cy + rad);
  g.stroke();

  const a = t * 1.8;
  const gr = g.createConicGradient ? g.createConicGradient(a - 0.6, cx, cy) : null;
  if (gr) {
    gr.addColorStop(0, 'rgba(125,255,168,0)');
    gr.addColorStop(0.09, 'rgba(125,255,168,0.42)');
    gr.addColorStop(0.1, 'rgba(125,255,168,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(cx, cy, rad, 0, Math.PI * 2);
    g.fill();
  }

  // Vector-lock brackets around primary contact
  const tx = cx + Math.cos(t * 0.45) * rad * 0.42;
  const ty = cy + Math.sin(t * 0.35) * rad * 0.36;
  const b = Math.max(5, w * 0.038);
  g.strokeStyle = GREEN;
  g.lineWidth = Math.max(1.2, w / 160);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      g.beginPath();
      g.moveTo(tx + sx * b, ty + sy * (b * 0.45));
      g.lineTo(tx + sx * b, ty + sy * b);
      g.lineTo(tx + sx * (b * 0.45), ty + sy * b);
      g.stroke();
    }
  }
  g.fillStyle = GREEN;
  for (const [bx, by] of [
    [0.32, 0.34],
    [0.68, 0.62],
  ]) {
    g.globalAlpha = 0.45 + 0.55 * Math.sin(t * 3.2 + bx * 9);
    g.fillRect(bx * w - 2, by * h - 2, 4, 4);
  }
  g.globalAlpha = 0.85;
  g.font = `${Math.round(h * 0.095)}px monospace`;
  g.fillText('RNG', w * 0.06, h * 0.13);
  g.fillText('LOCK', w * 0.68, h * 0.92);
  g.globalAlpha = 1;
  crtFinish(g, w, h);
}

export function grid(g, w, h, t) {
  g.fillStyle = '#090401';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,179,71,0.72)';
  g.lineWidth = Math.max(1, w / 210);
  // Hyperspace vector corridor surging forward
  const vy = h * 0.32;
  for (let i = -6; i <= 6; i++) {
    g.beginPath();
    g.moveTo(w / 2 + i * (w * 0.022), vy);
    g.lineTo(w / 2 + i * w * 0.18, h);
    g.stroke();
  }
  for (let k = 0; k < 9; k++) {
    const f = ((k + ((t * 1.7) % 1)) / 9) ** 2;
    const y = vy + f * (h - vy);
    g.beginPath();
    g.moveTo(w / 2 - (w * 0.52) * f - 6, y);
    g.lineTo(w / 2 + (w * 0.52) * f + 6, y);
    g.stroke();
  }

  // Nav-computer alignment ring & converging vector chevrons
  const cx = w / 2;
  const cy = h * 0.48;
  const lockPulse = 0.5 + 0.5 * Math.sin(t * 4.5);
  const gap = w * (0.12 + 0.05 * (1 - lockPulse));
  g.strokeStyle = AMBER;
  g.lineWidth = Math.max(1.4, w / 160);
  g.beginPath();
  g.arc(cx, cy, Math.min(w, h) * 0.16, 0, Math.PI * 2);
  g.stroke();
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(cx + s * (gap + w * 0.08), cy - h * 0.06);
    g.lineTo(cx + s * gap, cy);
    g.lineTo(cx + s * (gap + w * 0.08), cy + h * 0.06);
    g.stroke();
  }

  g.fillStyle = AMBER;
  g.font = `${Math.round(h * 0.105)}px monospace`;
  g.fillText(`VEC ${String(1000 + (Math.floor(t * 47) % 9000)).padStart(4, '0')}`, w * 0.06, h * 0.15);
  g.fillText('HYP', w * 0.74, h * 0.15);
  crtFinish(g, w, h);
}

export function numbers(g, w, h, t) {
  g.fillStyle = '#02060b';
  g.fillRect(0, 0, w, h);
  const fs = Math.round(h * 0.098);
  g.font = `${fs}px monospace`;
  g.fillStyle = 'rgba(143,212,255,0.22)';
  g.fillRect(w * 0.05, h * 0.06, w * 0.9, h * 0.12);
  g.fillStyle = CYAN;
  g.fillText('NAV-VECTOR', w * 0.08, h * 0.145);

  const r = rng(Math.floor(t * 3));
  const axes = ['X1', 'Y2', 'Z3', 'V4', 'H5', 'C6'];
  for (let i = 0; i < 6; i++) {
    const s = Array.from({ length: 5 }, () => '0123456789ABCDEF'[Math.floor(r() * 16)]).join('');
    g.globalAlpha = i === 5 ? 0.5 + 0.5 * Math.sin(t * 9) : 0.88;
    g.fillText(`${axes[i]} ${s}`, w * 0.07, h * (0.28 + i * 0.1));
  }
  // Vector lock bar along bottom
  g.globalAlpha = 0.85;
  g.strokeStyle = CYAN;
  g.lineWidth = Math.max(1, w / 220);
  g.strokeRect(w * 0.07, h * 0.85, w * 0.86, h * 0.08);
  const fill = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.2));
  g.fillRect(w * 0.08, h * 0.865, w * 0.84 * fill, h * 0.05);
  g.globalAlpha = 1;
  crtFinish(g, w, h);
}
