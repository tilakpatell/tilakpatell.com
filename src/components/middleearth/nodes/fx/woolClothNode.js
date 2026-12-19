// Woven wool and linen on a node material, in TSL: a twill whose thread
// relief rides the normal (its slope worked out, not sampled), fibre breakup in
// the roughness, soft fold shadows that deepen where the cloth bunches, and a
// cool bounce in what faces down, so a white robe is white in the sun and a
// quiet blue-grey in its own shade instead of glowing. Read from the object's
// own space, so the cloth keeps its weave as the figure moves; it fades out
// where a thread is smaller than a pixel.
//
//   applyWoolCloth(material, { thread, relief, folds, bounce, fuzz }) → the node material
//     (thread: threads to the metre; relief: how far the weave tilts the normal; folds: fold shadow, 0–1;
//      bounce: the colour of the shade, as a multiplier; fuzz: the nap's roughness lift)

import { abs, cos, dot, float, fwidth, materialColor, materialNormal, mix, modelViewMatrix, mx_noise_float, normalLocal, normalWorld, normalize, positionLocal, sin, smoothstep, vec3, vec4 } from 'three/tsl';
import { asNode, keyed } from '../../../../lib/three/hookNodes';

export const WOOL = { thread: 520, relief: 0.5, folds: 0.32, bounce: [0.8, 0.9, 1.08], fuzz: 0.12 };
const WARP = [0.8, 0.0, 0.6];
const WEFT = [0.0, 1.0, 0.0];

export function applyWoolCloth(material, opts = {}) {
  const { thread, relief, folds, bounce, fuzz } = { ...WOOL, ...opts };
  const n = asNode(material);
  const P = positionLocal;
  const a = dot(P, vec3(...WARP)).mul(thread);
  const b = dot(P, vec3(...WEFT)).mul(thread);
  // (the twill: the warp rides over two weft and under one, a diagonal on the pair of waves)
  const near = smoothstep(0.9, 0.25, fwidth(a).add(fwidth(b)).mul(0.5)); // 1 up close
  const over = sin(a.add(b.mul(0.5))).mul(0.5).add(0.5);
  const under = sin(b.sub(a.mul(0.5)).mul(1.0)).mul(0.5).add(0.5);
  const weave = over.mul(under);
  // its slope, a wave a thread across each way
  const da = cos(a.add(b.mul(0.5))).mul(under).mul(0.5);
  const db = cos(b.sub(a.mul(0.5))).mul(over).mul(0.5);
  const slope = vec3(...WARP).mul(da).add(vec3(...WEFT).mul(db.add(da.mul(0.25)))).mul(relief);
  const tilt = slope.sub(normalLocal.mul(dot(slope, normalLocal)));
  // fibre: broken, a little different in each patch
  const fibre = mx_noise_float(P.mul(vec3(900, 60, 900))).mul(near);
  // the folds: long soft ridges down the cloth, deep where the noise crests
  const ridge = abs(mx_noise_float(P.mul(vec3(7, 1.6, 7)).add(vec3(0.0, 2.0, 0.0))));
  const fold = smoothstep(0.3, 0.0, ridge).mul(folds);
  const patch = mx_noise_float(P.mul(2.3)).mul(0.04);
  // (down-facing cloth is lit by what's under it: cool and a little darker)
  const down = normalWorld.y.mul(0.5).add(0.5);
  const shade = mix(vec3(...bounce), vec3(1, 1, 1), smoothstep(0.1, 0.8, down));

  const base = vec4(n.colorNode ?? materialColor);
  const thr = weave.sub(0.5).mul(0.16).mul(near).add(fibre.mul(0.03)).add(patch).add(1);
  n.colorNode = vec4(base.rgb.mul(shade).mul(thr).mul(fold.oneMinus()), base.a);
  n.roughnessNode = float(0.82).add(fibre.mul(fuzz)).add(fold.mul(0.06)).clamp(0.5, 1);
  n.normalNode = normalize((n.normalNode ?? materialNormal).sub(modelViewMatrix.mul(vec4(tilt.mul(near), 0)).xyz));
  return keyed(n, `wool:${thread}:${relief}:${folds}`);
}
