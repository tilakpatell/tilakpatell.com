// A flame’s colour by its heat, in scene-linear HDR (no GLSL: nodes only): the
// ramp the playbook’s §5 asks of fire. A heat of 0 is soot, 0.15 a 900 K
// crimson, 0.4 a red-orange, 0.65 a 2200 K amber, 1 a 4500 K white-gold, and
// above 1 an HDR white the selective bloom takes. Each stop is dearer in
// light than the last (the hot core is several times the amber, the crimson a
// glow), so a flame’s edge fades to a dull ember rather than to a coloured card.
//
//   blackbody(heat) → vec3 node
//   tinted(heat, [r, g, b]) → vec3 node: the same ramp for a coloured fire (a cauldron’s green): the tint
//     dim at the cool end, itself in the middle, toward white at the hot end
//   isWarm(hex) → boolean: whether a colour is a flame’s own hue (orange to yellow, or red)

import * as THREE from 'three';
import { clamp, mix, smoothstep, vec3 } from 'three/tsl';

export const STOPS = Object.freeze({
  crimson: [0.3, 0.014, 0.003], // ~900 K
  redOrange: [1.0, 0.13, 0.012],
  amber: [1.0, 0.4, 0.075], // ~2200 K
  gold: [1.0, 0.66, 0.26],
  whiteGold: [1.0, 0.86, 0.62], // ~4500 K
});

export function blackbody(heat) {
  const h = clamp(heat, 0, 1.6);
  let c = mix(vec3(0, 0, 0), vec3(...STOPS.crimson), smoothstep(0.02, 0.16, h));
  c = mix(c, vec3(...STOPS.redOrange), smoothstep(0.14, 0.42, h));
  c = mix(c, vec3(...STOPS.amber), smoothstep(0.4, 0.66, h));
  c = mix(c, vec3(...STOPS.gold), smoothstep(0.62, 0.86, h));
  c = mix(c, vec3(...STOPS.whiteGold), smoothstep(0.84, 1.05, h));
  // (light given off climbs steeply with heat)
  const gain = smoothstep(0.0, 1.0, h).mul(3.6).add(0.35).add(smoothstep(1.0, 1.6, h).mul(2.4));
  return c.mul(gain);
}

export function tinted(heat, rgb) {
  const h = clamp(heat, 0, 1.6);
  const base = vec3(...rgb);
  let c = mix(vec3(0, 0, 0), base.mul(0.35), smoothstep(0.02, 0.2, h));
  c = mix(c, base, smoothstep(0.2, 0.65, h));
  c = mix(c, mix(base, vec3(1, 1, 1), 0.7), smoothstep(0.8, 1.1, h));
  return c.mul(smoothstep(0.0, 1.0, h).mul(3.2).add(0.35));
}

export function isWarm(hex) {
  const hsl = new THREE.Color(hex).getHSL({});
  return hsl.h <= 0.17 || hsl.h >= 0.95;
}
