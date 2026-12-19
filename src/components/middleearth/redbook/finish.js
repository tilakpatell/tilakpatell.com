// The study's light and metal, in TSL: oxidized brass (verdigris blooming in
// the pores and the crevices of the metal, the high spots rubbed bright), a
// candle's flame (a teardrop of turbulent fire, a blue root, an orange body, a
// white-hot core well over 1 so it blooms), and the dust turning gold in the
// candlelight over the desk.
//
//   brassMaterial(drain, { color }) → a lit node material
//   flameMaterial(seed, { power }) → a sprite material, the flame's picture
//   createMotes({ count, box, at, drain }) → { points (a mesh), dispose() }   (moves itself, on the GPU)

import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial, SpriteNodeMaterial } from 'three/webgpu';
import { abs, attribute, cameraViewMatrix, float, fract, length, mix, mx_noise_float, positionWorld, sin, smoothstep, time, uv, vec3, vec4 } from 'three/tsl';

export function brassMaterial(drain, { color = 0xb08a3a } = {}) {
  const m = new MeshStandardNodeMaterial({ metalness: 0.85, roughness: 0.34 });
  const P = positionWorld.mul(170);
  const blotch = mx_noise_float(P.mul(0.35)).mul(0.6).add(mx_noise_float(P.mul(1.6)).mul(0.4));
  const pore = mx_noise_float(P.mul(4.5));
  const green = smoothstep(0.12, 0.55, blotch.add(pore.mul(0.25)));
  const rubbed = smoothstep(0.1, 0.6, mx_noise_float(P.mul(0.8).add(vec3(9, 3, 1)))).mul(0.4);
  const metal = vec3(...new THREE.Color(color).toArray()).mul(rubbed.add(0.75));
  const verdigris = vec3(0.07, 0.2, 0.16).mul(pore.mul(0.3).add(0.85));
  m.colorNode = vec4(drain(mix(metal, verdigris, green.mul(0.6))), 1);
  m.metalnessNode = mix(float(0.88), float(0.18), green);
  m.roughnessNode = mix(float(0.3), float(0.78), green).add(pore.mul(0.08)).clamp(0.2, 1);
  return m;
}

export function flameMaterial(seed = 0, { power = 1 } = {}) {
  const m = new SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const st = uv();
  const y = st.y;
  const t = time.mul(2.4).add(seed);
  // the tongue leans and wanders as it rises, more at the tip
  const sway = mx_noise_float(vec3(y.mul(3.2), t, seed)).mul(0.2).add(mx_noise_float(vec3(y.mul(7.5), t.mul(2.3), seed + 5.1)).mul(0.07)).mul(y);
  const x = st.x.sub(0.5).sub(sway);
  const width = float(0.34).mul(float(1).sub(y.pow(1.5))).mul(smoothstep(0, 0.16, y).mul(0.55).add(0.45)).add(0.004);
  const body = smoothstep(width.mul(0.35), width, abs(x)).oneMinus().mul(smoothstep(0.8, 1, y).oneMinus()).mul(smoothstep(0, 0.05, y));
  const core = smoothstep(0, width.mul(0.55), abs(x)).oneMinus().mul(smoothstep(0.05, 0.55, y).oneMinus());
  const root = smoothstep(0.02, 0.22, y).oneMinus();
  const body3 = mix(vec3(1.0, 0.42, 0.06).mul(2.2), vec3(1.0, 0.72, 0.28).mul(3.0), smoothstep(0.1, 0.7, y).oneMinus());
  const rgb = mix(mix(body3, vec3(1, 0.95, 0.75).mul(5), core), vec3(0.25, 0.4, 1).mul(1.6), root.mul(0.5));
  m.colorNode = vec4(rgb.mul(power), 1);
  m.opacityNode = body.clamp(0, 1);
  return m;
}

export function createMotes({ count = 90, box = [2.0, 1.1, 1.8], at = [0, 0.3, 0.45], drain = (c) => c } = {}) {
  const [bx, by, bz] = box;
  const pos = new Float32Array(count * 12);
  const seed = new Float32Array(count * 16);
  const corner = new Float32Array(count * 8);
  const index = [];
  let s = 71;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const C = [-1, -1, 1, -1, -1, 1, 1, 1];
  for (let i = 0; i < count; i++) {
    const c = [at[0] + (r() - 0.5) * bx, at[1] + (r() - 0.5) * by, at[2] + (r() - 0.5) * bz];
    const q = [r(), r(), r(), 0.4 + r() * 0.9];
    for (let v = 0; v < 4; v++) {
      pos.set(c, (i * 4 + v) * 3);
      seed.set(q, (i * 4 + v) * 4);
      corner.set([C[v * 2], C[v * 2 + 1]], (i * 4 + v) * 2);
    }
    const b = i * 4;
    index.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  geo.setAttribute('corner', new THREE.BufferAttribute(corner, 2));
  geo.setIndex(index);
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const k = attribute('seed', 'vec4');
  const cn = attribute('corner', 'vec2');
  const t = time.mul(0.07).mul(k.w);
  // a slow drift on each axis, up on the warm air over the candles, round again to the floor
  const drift = vec3(sin(t.mul(6.2832).add(k.x.mul(40))).mul(0.12), fract(t.add(k.y)).sub(0.5).mul(by).mul(0.9), sin(t.mul(4.1).add(k.z.mul(33))).mul(0.1));
  const size = float(0.0045).mul(k.w);
  // (each mote a camera-facing square: a point is one pixel on WebGPU)
  const right = vec4(1, 0, 0, 0).mul(cameraViewMatrix).xyz;
  const up = vec4(0, 1, 0, 0).mul(cameraViewMatrix).xyz;
  m.positionNode = vec3(attribute('position', 'vec3')).add(drift).add(right.mul(cn.x).mul(size)).add(up.mul(cn.y).mul(size));
  const glint = smoothstep(0.1, 0.9, sin(time.mul(k.w.mul(1.7)).add(k.x.mul(60))).mul(0.5).add(0.5));
  const lift = smoothstep(0, 0.12, fract(t.add(k.y))).mul(smoothstep(0.88, 1, fract(t.add(k.y))).oneMinus());
  const disc = smoothstep(0, 1, length(cn)).oneMinus();
  m.colorNode = vec4(drain(vec3(1.0, 0.72, 0.34).mul(2.4)), disc.mul(disc).mul(glint.mul(0.55).add(0.25)).mul(lift));
  const mesh = new THREE.Mesh(geo, m);
  mesh.name = 'motes';
  mesh.frustumCulled = false;
  return {
    points: mesh,
    dispose() {
      geo.dispose();
      m.dispose();
    },
  };
}
