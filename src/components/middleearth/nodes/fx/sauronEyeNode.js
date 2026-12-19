// The Lidless Eye, in TSL: an almond of molten gold ringed in crimson, its
// iris drawn in radial fibres, a slit of black glass that follows where it
// looks and narrows in anger, curling filaments of fire off its lids, and a
// halo for the bloom that has died away before the card's edge. A 2:1 card,
// added to what is behind.
//
//   sauronEyeMaterial() → a MeshBasicNodeMaterial with .uniforms = { uTime, uLook, uAnger }

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, clamp, exp, length, max, mix, mx_noise_float, pow, smoothstep, uniform, uv, vec2, vec3 } from 'three/tsl';

// (0..1, smooth, the same everywhere)
const noise = (p) => mx_noise_float(p).mul(0.5).add(0.5);

export function sauronEyeMaterial() {
  const uniforms = { uTime: uniform(0), uLook: uniform(0), uAnger: uniform(0) };
  const { uTime, uLook, uAnger } = uniforms;
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide, blending: THREE.AdditiveBlending, fog: false });
  // x -1..1, y -0.5..0.5: one unit the same length both ways
  const p = uv().sub(0.5).mul(vec2(2, 1));
  const from = p.sub(vec2(uLook.mul(0.35), 0));
  const r = length(from);
  const dir = from.div(r.add(0.0001));
  const t = uTime;

  // the fire, warped by a slower fire: seamless round the eye
  const warp = noise(dir.mul(3).add(vec2(t.mul(0.21), r.mul(5).sub(t))));
  const coarse = noise(dir.mul(6).add(vec2(warp.mul(2.6), r.mul(9).sub(t.mul(2.4)))));
  const fine = noise(vec2(p.x.mul(9).add(warp.mul(2)), p.y.mul(15).sub(t.mul(3.3))));
  const filament = pow(coarse.mul(fine).mul(1.9), 2.2);

  // the lids: an almond, its edge licking
  const lid = pow(max(p.x.div(0.66).pow(2).oneMinus(), 0), 0.8).mul(0.25).mul(coarse.mul(0.45).add(0.78));
  const lens = smoothstep(0.62, 1.12, abs(p.y).div(lid.add(0.001))).oneMinus();

  // the iris: white-yellow round the pupil, amber, a deep crimson rim
  const fibres = noise(dir.mul(17).add(vec2(r.mul(5).sub(t.mul(0.6)), 0))).mul(0.65).add(noise(dir.mul(41).add(vec2(0, r.mul(12)))).mul(0.35));
  const amber = vec3(2.6, 0.72, 0.06);
  const inner = mix(vec3(5.2, 3.7, 1.35), amber, smoothstep(0.05, 0.2, r));
  const iris = mix(inner, vec3(0.62, 0.035, 0.006), smoothstep(0.2, 0.52, r)).mul(fibres.mul(1.25).add(0.3));

  // the slit: black, its molten edge soft, narrowing as it is angered
  const wide = mix(0.034, 0.016, uAnger).mul(pow(max(from.y.div(0.215).pow(2).oneMinus(), 0.0001), 0.75));
  const d = abs(from.x).div(wide);
  const slit = exp(pow(d, 4).negate()).mul(smoothstep(0.2, 0.225, abs(from.y)).oneMinus());
  const rim = exp(pow(d.sub(1.45), 2).mul(-3.5)).mul(smoothstep(0.17, 0.23, abs(from.y)).oneMinus());

  // the corona and the halo, gone by the card's edge
  const edge = smoothstep(0.62, 1, length(p.mul(vec2(1, 2)))).oneMinus();
  const ph = p.mul(vec2(1.5, 2.9));
  const halo = exp(length(ph).pow(2).mul(-1.5));
  const corona = mix(vec3(1.5, 0.3, 0.03), vec3(2.6, 0.2, 0.02), uAnger).mul(filament.add(0.14)).mul(halo).mul(lens.oneMinus().mul(0.85).add(0.15));

  const eye = iris.add(vec3(4.2, 1.9, 0.35).mul(rim)).mul(lens).mul(clamp(slit.oneMinus(), 0, 1));
  mat.colorNode = eye.add(corona.mul(clamp(slit.mul(lens).oneMinus(), 0, 1))).mul(edge).mul(uAnger.mul(0.6).add(1));
  mat.uniforms = uniforms;
  return mat;
}
