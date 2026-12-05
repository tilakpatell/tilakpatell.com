// Crossing over: from the gate through the portal to the island, in under
// two and a half seconds. The camera rushes the portal while its swirl
// comes to full power and gold streaks fly past; a white-gold veil rises
// over the screen and, under it, the world swaps; the veil falls away on the
// island already framed against its nebula, the view narrowing as it
// settles. Enter (or a tap) skips to the veil. The clock is pure and tested
// (./crossing.test.js); the veil and the streaks are one full-screen quad
// in each of the two scenes (`veil`).
//
// SWAP, ARRIVE: seconds to the swap, then seconds of arriving
// crossingAt(t, reduced) → { push 0..1, fov, power 0..1, streak, veil, swap }
// arrivalAt(u, reduced) → { fov, veil, streak } for u 0..1 of the arrival
// skipTo(t) → where a skip jumps the crossing's clock to
// veil(scenes) → { set({ veil, streak, time, aspect }), dispose() }

import * as THREE from "three";

export const SWAP = 1.3;
export const ARRIVE = 1.0;
export const CROSS = SWAP;

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => {
  const u = clamp01((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};

export function crossingAt(t, reduced = false) {
  const u = clamp01(t / SWAP);
  return {
    // (it gathers pace: slow off the mark, fastest as it reaches the swirl)
    push: u ** 1.8,
    fov: reduced ? 50 : 50 + 38 * u * u,
    power: smooth(0, 0.8, u),
    streak: reduced ? 0 : smooth(0.3, 0.9, u),
    veil: smooth(0.7, 1, u),
    swap: t >= SWAP,
  };
}

export function arrivalAt(u, reduced = false) {
  const k = clamp01(u);
  const e = 1 - (1 - k) ** 3;
  return {
    fov: reduced ? 50 : 50 + 22 * (1 - e),
    veil: (1 - k) ** 1.6,
    streak: reduced ? 0 : (1 - k) ** 3,
  };
}

export const skipTo = (t) => Math.max(t, SWAP - 0.12);

const VS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`;
const FS = /* glsl */ `
varying vec2 vUv;
uniform float veil;
uniform float streak;
uniform float time;
uniform float aspect;
void main() {
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
  float r = length(p);
  float a = atan(p.y, p.x) / 6.2831853 + 0.5;
  // the streaks: a dash in each of 180 spokes, flying outward at its own pace
  float n = a * 180.0;
  float k = floor(n);
  float h = fract(sin(k * 91.7) * 43758.5453);
  float d = fract(h * 7.3 + time * (0.7 + h * 1.6)) * 1.3;
  float len = 0.06 + r * 0.25;
  float dash = smoothstep(len, 0.0, abs(r - d)) * smoothstep(0.5, 0.15, abs(fract(n) - 0.5) * (1.0 + r * 3.0)) * step(0.45, h);
  vec3 lines = mix(vec3(1.0, 0.55, 0.15), vec3(1.0, 0.9, 0.6), h) * dash * streak * smoothstep(0.04, 0.3, r) * 1.6;
  // the veil: white at its heart, saffron gold at the edges
  vec3 sheet = mix(vec3(1.0, 0.7, 0.32), vec3(1.0, 0.97, 0.9), smoothstep(0.9, 0.0, r));
  gl_FragColor = vec4(sheet * veil + lines * (1.0 - veil), veil);
}`;

export function veil(scenes) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VS,
    fragmentShader: FS,
    uniforms: {
      veil: { value: 0 },
      streak: { value: 0 },
      time: { value: 0 },
      aspect: { value: 1 },
    },
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const geo = new THREE.PlaneGeometry(1, 1);
  const meshes = scenes.map((scene) => {
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    m.renderOrder = 9999; // (over everything, the sky and the glass included)
    m.visible = false;
    scene.add(m);
    return m;
  });
  return {
    set({ veil: v = 0, streak = 0, time = 0, aspect = 1 }) {
      const u = mat.uniforms;
      u.veil.value = v;
      u.streak.value = streak;
      u.time.value = time;
      u.aspect.value = aspect;
      for (const m of meshes) m.visible = v > 0.002 || streak > 0.002;
    },
    dispose() {
      for (const m of meshes) m.removeFromParent();
      mat.dispose();
      geo.dispose();
    },
  };
}
