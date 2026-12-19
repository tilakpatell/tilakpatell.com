// Paper and parchment's tooth, in TSL: the rag fibres that make the sheet, as a
// fine relief in the normal (its slope found by differencing the noise a hair
// apart along each axis, so it works on a flat card or a bent leaf alike),
// strands a little longer than they are wide, and the roughness broken up so a
// candle's glare slides over the page unevenly instead of in one smooth
// sheet. Read from the object's own space, so a card keeps its grain as it
// stands up; it fades out where a fibre is smaller than a pixel.
//
//   applyParchmentFibre(material, { fibre, relief, tooth }) → the node material
//     (fibre: fibres to the metre; relief: how far they tilt the normal; tooth: the roughness's wander)

import { float, fwidth, materialNormal, materialRoughness, modelViewMatrix, mx_noise_float, normalLocal, normalize, positionLocal, smoothstep, vec3, vec4 } from 'three/tsl';
import { asNode, keyed } from '../../../../lib/three/hookNodes';

export const PARCHMENT = { fibre: 900, relief: 0.35, tooth: 0.07 };
const E = 0.35; // (the step the slope is found over, in noise cells)

export function applyParchmentFibre(material, opts = {}) {
  const { fibre, relief, tooth } = { ...PARCHMENT, ...opts };
  const n = asNode(material);
  const P = positionLocal.mul(fibre);
  const strand = vec3(1, 0.22, 1);
  const height = (p) => mx_noise_float(p).mul(0.6).add(mx_noise_float(p.mul(strand).mul(2.3).add(vec3(7.3, 1.1, 4.9))).mul(0.4));
  const h0 = height(P);
  const gx = height(P.add(vec3(E, 0, 0))).sub(h0);
  const gy = height(P.add(vec3(0, E, 0))).sub(h0);
  const gz = height(P.add(vec3(0, 0, E))).sub(h0);
  const grad = vec3(gx, gy, gz);
  const tilt = grad.sub(normalLocal.mul(grad.dot(normalLocal))).mul(relief);
  const near = smoothstep(0.9, 0.25, fwidth(P.x).add(fwidth(P.y)).add(fwidth(P.z)));
  n.normalNode = normalize((n.normalNode ?? materialNormal).sub(modelViewMatrix.mul(vec4(tilt.mul(near), 0)).xyz));
  n.roughnessNode = float(n.roughnessNode ?? materialRoughness).add(h0.mul(tooth).mul(near)).clamp(0.3, 1);
  return keyed(n, `parchment:${fibre}:${relief}:${tooth}`);
}
