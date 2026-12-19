// Highland cloud for the sky dome (sky.js): not two blurred blobs but a layered, warped deck of cumulus with
// crisp edges, a high thin cirrus above it, and the numbers to light them: how far each pixel is toward the sun's
// side of its cloud (the sunlit rim), how deep in it (the slate-blue core), and a silver lining where the cloud
// is thin against the light. Pure TSL over the dome's own noise (the seed explicit, noiseNodes.js), the detail
// octaves faded where the screen's footprint would alias them, and fewer of them on the low tiers.
//
//   highlandClouds({ noise, dir, u, tier }) → { cover, lit, core, rim, cirrus }  (all 0…1 nodes)
//     noise(vec3) → −1…1; dir the view direction; u the sky's uniforms (cloud, drift, windDir, sunDir)

import { clamp, dot, float, fwidth, max, normalize, pow, smoothstep, vec2, vec3 } from 'three/tsl';

export const CLOUD = { scale: 1.5, warp: 0.34, octaves: { low: 2, mid: 3, high: 4, ultra: 4 } };

export function highlandClouds({ noise, dir, u, tier = 'high' }) {
  const up = max(dir.y, 0);
  // (the deck: the view's direction put onto a ceiling over the land, drifting on the wind)
  const flat = dir.xz.div(up.add(0.07)).mul(CLOUD.scale);
  const p = flat.add(u.windDir.mul(u.drift));
  const at = (q, k, z) => noise(vec3(q.mul(k), z)).mul(0.5).add(0.5);
  // (the shapes bent by a slow warp, so the heaps lean and tear as weather does)
  const q = p.add(vec2(at(p, 0.8, 3.7), at(p, 0.8, 9.2)).sub(0.5).mul(CLOUD.warp * 2));
  // each detail octave fades where a pixel would cover more than half its wavelength
  const foot = fwidth(q.x).add(fwidth(q.y));
  const fade = (k) => smoothstep(0.55, 0.12, foot.mul(k));
  const n = CLOUD.octaves[tier] ?? 3;
  const body = at(q, 0.62, 0.3);
  const d1 = at(q, 1.9, 1.1);
  const d2 = at(q, 4.4, 2.3);
  let dens = body.mul(0.58).add(d1.mul(0.24));
  dens = dens.add(d2.mul(0.12).mul(fade(4.4)).mul(n >= 3 ? 1 : 0));
  if (n >= 4) dens = dens.add(at(q, 10.2, 3.1).mul(0.06).mul(fade(10.2)));
  // (the cover's: a fair day broken cloud, a wet one a lid; the edge a sharp but not a cut one)
  const thr = float(0.64).sub(u.cloud.mul(0.3));
  const cover = smoothstep(thr, thr.add(0.1), dens).mul(smoothstep(0.0, 0.16, dir.y));
  const core = smoothstep(thr.add(0.04), thr.add(0.3), dens);
  // the same field read a step toward the sun: thinner there, the cloud's edge is on the sun's side and lit
  const toSun = normalize(vec2(u.sunDir.x, u.sunDir.z).add(0.0001));
  const qs = q.add(toSun.mul(0.09));
  let dens2 = at(qs, 0.62, 0.3).mul(0.58).add(at(qs, 1.9, 1.1).mul(0.24));
  dens2 = dens2.add(n >= 3 ? at(qs, 4.4, 2.3).mul(0.12).mul(fade(4.4)) : 0);
  const facing = clamp(dens.sub(dens2).mul(7).add(0.5), 0, 1);
  const sunSide = pow(clamp(dot(dir, u.sunDir).mul(0.5).add(0.5), 0, 1), 3);
  const lit = clamp(facing.mul(0.95).add(sunSide.mul(0.22)).sub(core.mul(0.62)).add(0.1), 0, 1);
  const rim = facing.mul(core.oneMinus()).mul(sunSide.mul(0.8).add(0.2));
  // a high thin sheet, stretched along the wind: silver streaks over the blue
  const along = vec2(u.windDir.x, u.windDir.y);
  const across = vec2(along.y.negate(), along.x);
  const cp = vec2(dot(flat, along), dot(flat, across));
  const cir = at(vec2(cp.x.mul(0.5).add(u.drift.mul(0.4)), cp.y.mul(2.6)), 1.0, 5.5).mul(0.7).add(at(cp.mul(vec2(1.4, 6)), 1.0, 8.1).mul(0.3));
  const cirrus = smoothstep(0.52, 0.78, cir).mul(smoothstep(0.1, 0.45, dir.y)).mul(cover.oneMinus()).mul(0.55);
  return { cover, lit, core, rim, cirrus, dens };
}
