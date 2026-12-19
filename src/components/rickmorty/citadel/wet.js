// Mortytown's wet street and its neon, for ./district.js: where the water
// stands on the road, how a sign's light falls off across it and up the
// wall behind, and how a tube flickers. Pure but for paintHalo's canvas.
//
// PUDDLES: [x, z, rx, rz, turn, oily], in the district's frame, the same every visit
// puddlePath(g, puddle, px, grow) adds one's outline to a canvas path
// POOL_FALL: a pool of light's falloff, as gradient stops [at, alpha]
// neonLevel(t, rate, loose) → how bright a tube burns at t, of itself
// paintHalo() → a sign's light on its wall, white on black

import { makeCanvas } from '../../../lib/paint';
import { rng } from './city';
import { MORTYTOWN, ROAD } from './mortytown';

const W = MORTYTOWN.x1 - MORTYTOWN.x0;

// bright under the sign and a long soft tail, as light falls off a lamp,
// and nothing left by the edge (a gradient cut off at its clip is a rim)
export const POOL_FALL = [0, 0.15, 0.35, 0.6, 1].map((s) => [s, (1 - s) ** 2 / (1 + 6 * s * s)]);

// The water standing on the road: a third of it along the gutters, the rest
// in the road's dips, a few with oil on them
export const PUDDLES = (() => {
  const r = rng(57);
  const out = [];
  for (let i = 0; i < 30; i++) {
    const gutter = i % 3 === 0;
    const z = gutter ? (r() < 0.5 ? ROAD.z0 + 0.9 : ROAD.z1 - 0.9) + (r() - 0.5) * 0.5 : ROAD.z0 + 1.4 + r() * (ROAD.z1 - ROAD.z0 - 2.8);
    out.push([MORTYTOWN.x0 + 3 + r() * (W - 6), z, 0.7 + r() * 1.5, gutter ? 0.3 + r() * 0.25 : 0.4 + r() * 0.7, (r() - 0.5) * 0.5, i % 4 === 1]);
  }
  return out;
})();
// one puddle's outline, in a canvas at `px` pixels a metre, grown by `grow`
export function puddlePath(g, [x, z, rx, rz, turn], px, grow = 1) {
  const cx = (x - MORTYTOWN.x0) * px;
  const cz = (z - MORTYTOWN.z0) * px;
  g.moveTo(cx + Math.cos(turn) * rx * px * grow, cz + Math.sin(turn) * rx * px * grow);
  g.ellipse(cx, cz, rx * px * grow, rz * px * grow, turn, 0, Math.PI * 2);
}

// How bright a neon tube burns at `t`, of itself: a hum, and now and then a
// stutter down to a quarter. A `loose` tube (0…1) drops out oftener, and
// sags half lit between
export function neonLevel(t, rate, loose = 0) {
  const s = Math.sin(t * rate * 7.1) * Math.sin(t * rate * 3.3);
  const cut = 0.96 - loose * 0.5;
  const off = s > cut ? 0.25 : loose && s < -cut ? 0.6 : 1;
  return off * (0.94 + 0.06 * Math.sin(t * 50 + rate));
}

// a neon sign's light on the wall behind it: brightest behind the tubes, gone by its edge
export function paintHalo() {
  const c = makeCanvas(128, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 64);
  g.translate(64, 32);
  g.scale(1, 0.5);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 64);
  for (const [s, v] of POOL_FALL) gr.addColorStop(s, `rgba(255, 255, 255, ${v})`);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, 64, 0, Math.PI * 2);
  g.fill();
  return c;
}
