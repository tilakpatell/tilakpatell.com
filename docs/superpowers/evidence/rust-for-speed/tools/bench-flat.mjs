// Cybertron's flat planet: a frame as Planet.jsx drew it (a float32 map of
// five numbers a pixel, cleared, % 1, Math.floor, Math.min) against
// src/components/cybertron/flatPlanet.js's, the same bytes checked, timed in
// three interleaved rounds of 200 frames, medians.
//
//   node docs/superpowers/evidence/rust-for-speed/tools/bench-flat.mjs
import { discOf, shade, TH, TW } from '../../../../../src/components/cybertron/flatPlanet.js';

function mapAsItWas(size) {
  const light = [-0.55, -0.45, 0.7];
  const ll = Math.hypot(...light);
  const R = size * 0.4;
  const c = size / 2;
  const cells = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x - c) / R;
      const ny = (y - c) / R;
      const d2 = nx * nx + ny * ny;
      if (d2 > 1) continue;
      const nz = Math.sqrt(1 - d2);
      const v = Math.min(TH - 1, Math.max(0, Math.floor((0.5 + Math.asin(ny) / Math.PI) * TH)));
      const lit = Math.max(0, (nx * light[0] + ny * light[1] + nz * light[2]) / ll);
      cells.push((y * size + x) * 4, Math.atan2(nx, nz) / (Math.PI * 2) + 0.5, v, 0.12 + lit * 0.95, Math.pow(1 - nz, 3));
    }
  }
  return Float32Array.from(cells);
}
function frameAsItWas(d, map, tex, spin, flick) {
  d.fill(0);
  for (let i = 0; i < map.length; i += 5) {
    const p = map[i];
    const tu = Math.floor(((map[i + 1] + spin) % 1) * TW);
    const t = (map[i + 2] * TW + tu) * 4;
    const lit = map[i + 3];
    const rim = map[i + 4];
    d[p] = Math.min(255, tex.albedo[t] * lit + tex.glow[t] * flick + rim * 60);
    d[p + 1] = Math.min(255, tex.albedo[t + 1] * lit + tex.glow[t + 1] * flick + rim * 110);
    d[p + 2] = Math.min(255, tex.albedo[t + 2] * lit + tex.glow[t + 2] * flick + rim * 170);
    d[p + 3] = 255;
  }
}

const tex = {
  albedo: new Uint8ClampedArray(TW * TH * 4).map((_, i) => (i * 2654435761) >>> 24),
  glow: new Uint8ClampedArray(TW * TH * 4).map((_, i) => ((i * 40503) >>> 8) & 255),
};
const med = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
for (const size of [360, 480, 640]) {
  const old = mapAsItWas(size);
  const disc = discOf(size);
  const a = new Uint8ClampedArray(size * size * 4);
  const b = new Uint8ClampedArray(size * size * 4);
  frameAsItWas(a, old, tex, 0.6, 0.9);
  shade(b, disc, tex.albedo, tex.glow, 0.6, 0.9);
  const same = a.every((v, i) => v === b[i]);
  const run = (draw) => {
    let spin = 0.18;
    for (let k = 0; k < 30; k++) draw((spin = (spin + 0.0002) % 1));
    const t0 = performance.now();
    for (let k = 0; k < 200; k++) draw((spin = (spin + 0.0002) % 1));
    return (performance.now() - t0) / 200;
  };
  const before = [];
  const after = [];
  for (let r = 0; r < 3; r++) {
    before.push(run((s) => frameAsItWas(a, old, tex, s, 0.9)));
    after.push(run((s) => shade(b, disc, tex.albedo, tex.glow, s, 0.9)));
  }
  console.log(`${size} px (${disc.n} in the disc): ${med(before).toFixed(2)} ms -> ${med(after).toFixed(2)} ms a frame, ${(med(before) / med(after)).toFixed(2)}x, the same bytes: ${same}`);
}
