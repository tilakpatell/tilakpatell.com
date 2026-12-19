// Oak, in TSL: growth rings that run the length of the board (up a post, along
// a beam or a desk's top), darker in the late wood, open pores across them, a
// lazy wander in the line, and the roughness a little lower on the grain's
// ridges, where polish and a candle's reflection catch. Read from the world
// position so a merged mesh keeps one continuous grain; the grain follows the
// face (up the sides, along x on the tops), and fades where a ring is smaller
// than a pixel.
//
//   applyOakGrain(material, { rings, pores, depth, sheen, tint }) → the node material
//     (rings: growth rings to the metre across the grain; pores: pore density;
//      depth: how dark the late wood goes, 0–1; sheen: how much the ridges polish, 0–1;
//      tint: a multiplier on the colour, linear rgb)

import { abs, float, fwidth, materialColor, materialRoughness, mix, mx_noise_float, normalWorldGeometry, positionWorld, sin, smoothstep, vec3, vec4 } from 'three/tsl';
import { asNode, keyed } from '../../../../lib/three/hookNodes';

export const OAK = { rings: 22, pores: 1, depth: 0.42, sheen: 0.35, tint: [1, 1, 1] };

export function applyOakGrain(material, opts = {}) {
  const { rings, pores, depth, sheen, tint } = { ...OAK, ...opts };
  const n = asNode(material);
  const P = positionWorld;
  // up the sides of a post or a panel, along x on a top
  const up = abs(normalWorldGeometry.y).oneMinus();
  const lineV = vec3(P.x, P.y.mul(0.045), P.z);
  const lineH = vec3(P.x.mul(0.045), P.y, P.z);
  const q = mix(lineH, lineV, up).mul(rings);
  const drift = mx_noise_float(q.mul(0.21).add(vec3(3.1, 1.7, 5.3))).mul(1.6);
  const wave = sin(mx_noise_float(q).mul(3.3).add(drift).mul(6.2832).mul(0.5)).mul(0.5).add(0.5);
  const late = smoothstep(0.55, 0.95, wave);
  const near = smoothstep(0.9, 0.3, fwidth(q.x).add(fwidth(q.y)).add(fwidth(q.z)).mul(2.5));
  // pores: short dark dashes across the late wood
  const pore = smoothstep(0.35, 0.7, mx_noise_float(mix(lineH, lineV, up).mul(vec3(1.6, 1.6, 1.6).mul(rings * 3 * pores)))).mul(late).mul(near);
  const shade = late.mul(depth).mul(near).add(pore.mul(0.18)).oneMinus();
  const base = vec4(n.colorNode ?? materialColor);
  n.colorNode = vec4(base.rgb.mul(shade).mul(vec3(...tint)), base.a);
  const rough = n.roughnessNode ?? materialRoughness;
  n.roughnessNode = float(rough).sub(late.oneMinus().mul(sheen).mul(0.18).mul(near)).add(pore.mul(0.1)).clamp(0.25, 1);
  return keyed(n, `oak:${rings}:${pores}:${depth}:${sheen}:${tint.join(',')}`);
}
