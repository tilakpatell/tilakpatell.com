// A haboob's wall: where a dry cell's downdraft spreads along the ground
// as a gust front (the forecast's storms, kind 'dry cell', its `gustFront`
// radius growing at ~9 m/s), it lifts a wall of dust a kilometre or more
// high, its top a row of billows, dense and dark at the foot, sunlit on its
// face (Sutton 1925 on Sudan's haboobs; Idso et al. 1972 on Arizona's,
// walls of 1–1.5 km advancing at 10–15 m/s). Drawn as three nested shells
// of the front's ring, each a field of 3-D noise that thins upward to a
// billowed top, lit by the scene's sun and sky with the forward scattering
// of mineral dust. GLSL: the flight's module draws GLSL.
//
//   createDustWall(root) → { update(storms, { place, sun, hemi, colour }) → walls drawn, dispose() }

import * as THREE from 'three';

const SHELLS = 3;
const HEIGHT = 1300; // m, the wall's mean top

const VERT = /* glsl */ `
varying vec3 vWorld;
varying float vUp;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vUp = position.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
uniform vec3 uSunDir, uSun, uSky, uAlbedo;
uniform float uPower, uShell, uTime;
varying vec3 vWorld;
varying float vUp;
float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
float hg(float c, float g) { float k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (12.566 * pow(max(k, 1e-4), 1.5)); }
void main() {
  vec3 p = vWorld / 420.0 + vec3(0.0, -uTime * 0.004, uShell * 3.1);
  float n = fbm(p);
  // the billowed top: cauliflower heads a few hundred m across
  float top = 0.55 + 0.45 * fbm(vec3(vWorld.xz / 650.0, uShell));
  float y = vUp;
  float body = (1.0 - smoothstep(top - 0.25, top, y)) * smoothstep(0.0, 0.02, y);
  float density = body * (0.35 + 0.9 * n) * (1.25 - 0.6 * y) * uPower;
  float a = 1.0 - exp(-density * 2.2);
  if (a < 0.003) discard;
  vec3 view = normalize(vWorld - cameraPosition);
  float c = dot(uSunDir, view);
  // the face toward the sun lit, the foot and the folds in the dust's own shadow
  float shade = mix(0.3, 1.0, smoothstep(0.0, top, y)) * (0.55 + 0.45 * n);
  vec3 light = uAlbedo * (uSun * hg(c, 0.6) * 3.14159 * shade + uSky * (0.55 + 0.45 * y));
  gl_FragColor = vec4(light * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createDustWall(root) {
  const group = new THREE.Group();
  group.name = 'dust-walls';
  root.add(group);
  // a ring of unit radius and unit height, open at both ends, seen from in and out
  const geometry = new THREE.CylinderGeometry(1, 1, 1, 160, 24, true).translate(0, 0.5, 0);
  const walls = new Map();
  const make = () => {
    const shells = [];
    for (let i = 0; i < SHELLS; i++) {
      const material = new THREE.ShaderMaterial({
        vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: {
          uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Vector3(1, 1, 1) }, uSky: { value: new THREE.Vector3(0.3, 0.3, 0.3) },
          uAlbedo: { value: new THREE.Vector3(0.55, 0.42, 0.3) }, uPower: { value: 0 }, uShell: { value: i }, uTime: { value: 0 },
        },
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      group.add(mesh);
      shells.push(mesh);
    }
    return { shells };
  };
  let time = 0;
  return {
    group,
    update(storms, { place, sun, hemi, colour, dt = 0 } = {}) {
      time += dt;
      const seen = new Set();
      for (const s of storms ?? []) {
        if (s.kind !== 'dry cell' || !(s.gustFront > 0) || !s.stage) continue;
        const power = (s.stage.mature + 0.6 * s.stage.decay) * s.strength;
        if (power < 0.03) continue;
        seen.add(s.id);
        let w = walls.get(s.id);
        if (!w) walls.set(s.id, (w = make()));
        const c = place(s.east, s.north);
        const sunDir = sun ? sun.position.clone().sub(sun.target?.position ?? new THREE.Vector3()).normalize() : new THREE.Vector3(0, 1, 0);
        w.shells.forEach((m, i) => {
          const r = Math.max(200, s.gustFront - i * 160);
          m.position.set(c[0], c[1] - 30, c[2]);
          m.scale.set(r, HEIGHT * (1 - 0.12 * i), r);
          const u = m.material.uniforms;
          u.uPower.value = power * (i === 0 ? 1 : 0.7);
          u.uTime.value = time;
          u.uSunDir.value.copy(sunDir);
          if (sun) u.uSun.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity);
          if (hemi) u.uSky.value.set(hemi.color.r, hemi.color.g, hemi.color.b).multiplyScalar(hemi.intensity);
          if (colour) u.uAlbedo.value.fromArray(colour);
        });
      }
      for (const [id, w] of walls) {
        if (seen.has(id)) continue;
        for (const m of w.shells) {
          m.removeFromParent();
          m.material.dispose();
        }
        walls.delete(id);
      }
      return walls.size;
    },
    dispose() {
      for (const w of walls.values()) for (const m of w.shells) m.material.dispose();
      walls.clear();
      geometry.dispose();
      group.removeFromParent();
    },
  };
}
