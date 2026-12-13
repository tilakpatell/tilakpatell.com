// The Falcon's little screens (./falcon.js hangs them on its consoles, in
// hoods): what each draws on its canvas, `draw(ctx, w, h, t)`, about as
// often as its screen asks (../kit.js's screen).

import { rng } from '../kit';

// little screens: a scope with a sweep, a tactical grid, a column of numbers
const AMBER = '#ffb347';
const GREEN = '#7dffa8';
export function scope(g, w, h, t) {
  g.fillStyle = '#05100a';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(125,255,168,0.35)';
  g.lineWidth = 1;
  const cx = w / 2;
  const cy = h / 2;
  for (let r = 1; r <= 3; r++) {
    g.beginPath();
    g.arc(cx, cy, (r * Math.min(w, h)) / 7, 0, Math.PI * 2);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(0, cy);
  g.lineTo(w, cy);
  g.moveTo(cx, 0);
  g.lineTo(cx, h);
  g.stroke();
  const a = t * 1.6;
  const gr = g.createConicGradient ? g.createConicGradient(a - 0.6, cx, cy) : null;
  if (gr) {
    gr.addColorStop(0, 'rgba(125,255,168,0)');
    gr.addColorStop(0.09, 'rgba(125,255,168,0.45)');
    gr.addColorStop(0.1, 'rgba(125,255,168,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(cx, cy, Math.min(w, h) * 0.45, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = GREEN;
  for (const [bx, by] of [
    [0.3, 0.32],
    [0.66, 0.6],
    [0.55, 0.25],
  ]) {
    g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 3 + bx * 9);
    g.fillRect(bx * w - 2, by * h - 2, 4, 4);
  }
  g.globalAlpha = 1;
}
export function grid(g, w, h, t) {
  g.fillStyle = '#100802';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,179,71,0.75)';
  g.lineWidth = 1.2;
  // a wireframe trench, scrolling
  const vy = h * 0.3;
  for (let i = -6; i <= 6; i++) {
    g.beginPath();
    g.moveTo(w / 2 + i * 6, vy);
    g.lineTo(w / 2 + i * w * 0.18, h);
    g.stroke();
  }
  for (let k = 0; k < 8; k++) {
    const f = ((k + (t * 1.5) % 1) / 8) ** 2;
    const y = vy + f * (h - vy);
    g.beginPath();
    g.moveTo(w / 2 - (w * 0.5 + 10) * f - 6, y);
    g.lineTo(w / 2 + (w * 0.5 + 10) * f + 6, y);
    g.stroke();
  }
  g.fillStyle = AMBER;
  g.font = `${Math.round(h * 0.12)}px monospace`;
  g.fillText(String(1000 + Math.floor(t * 37) % 9000).padStart(4, '0'), 6, h * 0.16);
}
export function numbers(g, w, h, t) {
  g.fillStyle = '#04080c';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#9fd8ff';
  g.font = `${Math.round(h * 0.11)}px monospace`;
  const r = rng(Math.floor(t * 2));
  for (let i = 0; i < 7; i++) {
    const s = Array.from({ length: 6 }, () => '0123456789ABCDEF'[Math.floor(r() * 16)]).join('');
    g.globalAlpha = i === 6 ? 0.5 + 0.5 * Math.sin(t * 8) : 0.85;
    g.fillText(s, 8, (i + 1) * h * 0.135);
  }
  g.globalAlpha = 1;
}
