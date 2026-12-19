// Molten rock in TSL: braided, turbulent fissures of blackbody light in a
// crust of charred basalt. Heat 0..1 maps to a temperature ramp,
//   0 pitch-black crust -> ~900 K deep crimson -> ~2200 K molten orange
//   -> ~4500 K white-hot core,
// emitted in HDR (about 1.4x, 3.5x, 8x) so only the hot veins pass the
// selective bloom threshold. World-space (a 3D lattice), so a ribbon, a
// plane and a mountain flank all read the same fire.
//
//   blackbody(k)                    → linear rgb emissive for heat k (0..1), HDR
//   magmaHeat({ p, t, edge, bias, scale, braid }) → heat 0..1 of a braided fissure net at world p
//   applyMagmaCracks(material, { edge, scale, gain, mask }) → node material with hairline
//                                    glowing cracks added as emissive (plains, rock flanks)

import { abs, clamp, float, mix, mx_noise_float, positionWorld, pow, sin, smoothstep, vec3 } from 'three/tsl';
import { asNode, keyed } from '../../../../lib/three/hookNodes';

// emissive gains of the three stops (HDR; the bloom threshold sits above ~2.2)
export const MAGMA_GAIN = { crimson: 1.4, orange: 3.5, white: 8 };

export const blackbody = (k) => {
  const crust = vec3(0.012, 0.008, 0.007);
  let c = mix(crust, vec3(0.62, 0.028, 0.006).mul(MAGMA_GAIN.crimson), smoothstep(0.06, 0.3, k));
  c = mix(c, vec3(1.0, 0.3, 0.035).mul(MAGMA_GAIN.orange), smoothstep(0.3, 0.62, k));
  return mix(c, vec3(1.0, 0.8, 0.52).mul(MAGMA_GAIN.white), smoothstep(0.62, 0.96, k));
};

const ridge = (q, e) => pow(float(1).sub(abs(mx_noise_float(q))), e);

// braided fissures: three domain-warped ridge nets at different scales (the fine
// ones branch off the coarse), pulsing slowly; `edge` (0 mid-stream .. 1 bank)
// crusts the banks and `bias` adds a molten body under the cracks.
export function magmaHeat({ p, t, edge = 0, bias = 0, scale = 1, braid = 1 }) {
  [edge, bias] = [float(edge), float(bias)];
  const w = p.mul(scale);
  const warp = vec3(mx_noise_float(w.mul(0.05).add(vec3(t.mul(0.02), 0, 0))), mx_noise_float(w.mul(0.05).add(17.3)), mx_noise_float(w.mul(0.05).add(vec3(0, 41.7, t.mul(-0.02))))).mul(7.0 * braid);
  const q = w.add(warp);
  const r1 = ridge(q.mul(0.065), 13);
  const r2 = ridge(q.mul(0.17).add(9.1), 11);
  const r3 = ridge(q.mul(0.46).add(3.3), 9);
  const net = r1.mul(0.95).add(r2.mul(0.7)).add(r3.mul(0.38));
  const turb = mx_noise_float(q.mul(0.9).add(vec3(0, t.mul(0.35), 0))).mul(0.5).add(0.5);
  const pulse = sin(t.mul(0.55).add(mx_noise_float(w.mul(0.03)).mul(6.0))).mul(0.18).add(0.82);
  const body = bias.mul(turb.mul(0.7).add(0.35)).mul(smoothstep(0.0, 0.55, mx_noise_float(q.mul(0.11)).mul(0.5).add(0.5).add(bias.mul(0.5))));
  return clamp(net.mul(pulse).mul(turb.mul(0.45).add(0.8)).add(body).mul(float(1).sub(smoothstep(0.55, 1.0, edge).mul(0.85))), 0, 1);
}

// hairline glowing cracks in whatever the material draws (plains, rock flanks): only the finest, brightest
// ridges of the net show, the rest of the surface keeps its colour
const pulseOf = (t, w) => sin(t.mul(0.5).add(mx_noise_float(w.mul(0.03)).mul(6.0))).mul(0.2).add(0.8);

export function applyMagmaCracks(material, { scale = 1, gain = 1, edge = 0.12, mask = null, time = float(0) } = {}) {
  const n = asNode(material);
  // hairlines only: very high powers of two ridge nets, domain-warped; crimson at the edge of a line, orange in its middle
  const w = positionWorld.mul(scale);
  const q = w.add(vec3(mx_noise_float(w.mul(0.06)), mx_noise_float(w.mul(0.06).add(11.1)), mx_noise_float(w.mul(0.06).add(23.7))).mul(5.0));
  const qj = q.add(vec3(mx_noise_float(w.mul(1.3)), mx_noise_float(w.mul(1.3).add(3.1)), mx_noise_float(w.mul(1.3).add(7.7))).mul(0.55));
  const patch = smoothstep(0.05, 0.45, mx_noise_float(w.mul(0.017).add(9.0)));
  const line = ridge(qj.mul(0.11), 44).max(ridge(qj.mul(0.29).add(5.5), 40).mul(0.8)).mul(patch);
  let k = smoothstep(edge, 1.0, line).mul(pulseOf(float(time), w));
  if (mask) k = k.mul(mask);
  n.emissiveNode = (n.emissiveNode ? n.emissiveNode : vec3(0)).add(blackbody(k.mul(0.5).add(0.2)).mul(k).mul(gain));
  return keyed(n, `magma:${scale}:${gain}:${edge}:${mask ? 1 : 0}`);
}
