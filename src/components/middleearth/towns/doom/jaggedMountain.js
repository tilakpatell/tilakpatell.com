// Orodruin broken into a volcanic basalt peak: props.js's smooth gullied cone
// (shape.at) is lifted here with fractured ridged crags, stepped escarpments,
// sharp asymmetric spurs running down the flanks, and a serrated caldera rim.
// Pure functions of the ground's own (x, z, y): the road's corridor and the
// lava gullies blend back to the smooth shape in props.js's ground().
//
//   jagLift([y, heat], x, z, r) → [y', heat]

import { rockHeight, valueNoise3 } from '../../nodes/fx/jaggedRockNode';

const TAU = Math.PI * 2;
const sm = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const RIM_R = 52;

export function jagLift([y0, heat], x, z, r) {
  const phi = Math.atan2(z, x);
  const flank = sm(46, 95, r) * (1 - sm(380, 570, r));
  if (flank <= 0 && r > 80) return [y0, heat];
  const calm = 1 - Math.min(1, heat * 1.4);
  let y = y0;

  // fractured crags: ridged multifractal, big plates and small breaks
  const big = rockHeight(x, y0 * 0.6, z, { scale: 38, octaves: 4, seed: 3, sharp: 1.5 });
  const small = rockHeight(x, y0 * 0.6, z, { scale: 10, octaves: 3, seed: 7, sharp: 1.2 });
  y += ((big - 0.36) * 52 + (small - 0.36) * 8) * flank * calm;

  // sharp asymmetric spurs: a sawtooth of the bearing, steep on one side
  const warp = valueNoise3(phi * 3.1, r * 0.01, 0, 11) * 0.22;
  const f = (((phi / TAU) * 11 + warp) % 1 + 1) % 1;
  y += (Math.pow(f, 2.6) - 0.28) * 26 * sm(90, 240, r) * (1 - sm(380, 560, r)) * calm;

  // stepped escarpments: cliff then ledge, ledges' height drifting with the angle
  const S = 24;
  const q = (y + valueNoise3(x * 0.01, 0, z * 0.01, 5) * 10) / S;
  const step = Math.floor(q) + sm(0.3, 0.78, q - Math.floor(q));
  y += (step * S - y) * 0.5 * sm(70, 150, r) * (1 - sm(330, 520, r)) * calm;

  // the caldera rim broken into serrated teeth
  const teeth = 1 - Math.abs(valueNoise3(phi * 9, 0, 0, 13));
  const ring = Math.exp(-(((r - RIM_R) / 15) ** 2));
  y += (Math.pow(teeth, 2.4) * 40 - 14 + (rockHeight(x, 0, z, { scale: 6, octaves: 2, seed: 4 }) - 0.35) * 14) * ring;
  return [y, heat];
}
