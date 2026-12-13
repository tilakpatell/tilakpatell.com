// What the crews' ship powers look like (shipPowers.js says what they do;
// the scene's glue, powers.js, says where and when): Rick's death ray, a
// green beam with light crawling down it; the RV's magnet, rings of blue
// spinning round the point it drags the fighters to; and the bang of Walt's
// crystal, a shell of blue light swelling out and fading. (Artoo's torpedoes
// and Walt's crystal are the crews' own rounds, ordnance.js's, which
// powers.js flies.)
// Each is made once and hidden while it isn't wanted, so a ship whose powers
// aren't on draws nothing more than it did. The rest is the scene's already:
// Chewie's bolts and the flashes are the galaxy's fx pools (fx.js), the
// portals crash.js's swirl, Force Focus the post's (post.js).
//
// createPowerFx(parent) → { beam(from, to), magnet(at, k), shock(at, r),
//   update(dt) → busy, busy, clear(), dispose() }
// beam and magnet take null to put it away. Points are { x, y, z } in `parent`'s
// space (the map's, where the ship flies).

import * as THREE from 'three';

const GREEN = new THREE.Color('#8dff5a');
const BLUE = new THREE.Color(0.55, 1.5, 3.4);
const Z = new THREE.Vector3(0, 0, 1);
const SHOCK = 0.55; // seconds a shockwave takes to swell and fade

// a beam or a shell lit by how squarely it faces you: bright down its
// middle, soft at its edges (the death ray), or bright at its rim (the
// shockwave); light crawling down a beam's length
const FACING_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vV = -mv.xyz;
  vN = normalMatrix * normal;
  gl_Position = projectionMatrix * mv;
}`;
// (the beam's facing is taken across it, with the view's share along its
// length taken out: from the chase camera you look nearly down the ray,
// and the plain facing would have it dark all along. Its own vertex
// shader hands on its length's direction for that. It fades in from the
// nose, so the open end of the tube you look into isn't a rim, and in from
// the camera, and both its sides share the light: so close, the whole of
// it would bloom over the picture)
const BEAM_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
varying vec3 vA;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vV = -mv.xyz;
  vN = normalMatrix * normal;
  vA = (modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz;
  gl_Position = projectionMatrix * mv;
}`;
const BEAM_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
uniform float uLen;
uniform float uK;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
varying vec3 vA;
void main() {
  vec3 v = normalize(vV);
  vec3 a = normalize(vA);
  vec3 across = v - dot(v, a) * a;
  float l = length(across);
  float facing = l < 1e-4 ? 1.0 : abs(dot(normalize(vN), across / l));
  float core = facing * facing * facing;
  float crawl = 0.7 + 0.3 * sin(vUv.y * uLen * 5.0 - uTime * 42.0);
  vec3 col = uColor * (0.2 + 1.6 * core) * crawl + vec3(1.6, 1.8, 1.5) * pow(facing, 8.0);
  float near = smoothstep(0.4, 3.0, length(vV)) * smoothstep(0.0, 0.5, vUv.y * uLen) * smoothstep(0.0, 0.4, (1.0 - vUv.y) * uLen);
  gl_FragColor = vec4(col * facing * near * 0.5 * uK, 1.0);
}`;
const SHELL_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uK;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float r2 = rim * rim;
  gl_FragColor = vec4(uColor * r2 * r2 * 1.5 * uK, 1.0);
}`;

const glow = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
const facing = (frag, uniforms, more = {}) => new THREE.ShaderMaterial({ vertexShader: FACING_VERT, fragmentShader: frag, uniforms, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...more });

export function createPowerFx(parent) {
  const made = [];
  const keep = (...things) => (made.push(...things), things[0]);
  const hidden = (o, name) => {
    o.name = `power:${name}`; // (for checking from a browser that none is drawn while idle)
    o.visible = false;
    o.frustumCulled = false;
    parent.add(o);
    return o;
  };

  // the death ray: a beam from the nose to whatever it's into (both its
  // sides drawn: it's an open tube, and from behind the ship you look into
  // its end, which would otherwise be a hole)
  const beamMat = keep(facing(BEAM_FRAG, { uColor: { value: GREEN.clone().multiplyScalar(2.2) }, uTime: { value: 0 }, uLen: { value: 1 }, uK: { value: 0 } }, { vertexShader: BEAM_VERT, side: THREE.DoubleSide }));
  const ray = hidden(new THREE.Mesh(keep(new THREE.CylinderGeometry(1, 1, 1, 32, 1, true).rotateX(Math.PI / 2)), beamMat), 'ray');

  // the magnet: three rings round its point, each spinning its own way
  const rings = hidden(new THREE.InstancedMesh(keep(new THREE.TorusGeometry(1, 0.022, 10, 128)), keep(glow(BLUE.clone())), 3), 'magnet');
  rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const ringAxes = [new THREE.Vector3(1, 0.2, 0).normalize(), new THREE.Vector3(0, 1, 0.3).normalize(), new THREE.Vector3(0.3, 0, 1).normalize()];

  // the bang's shockwave
  const shellMat = keep(facing(SHELL_FRAG, { uColor: { value: BLUE.clone().multiplyScalar(1.4) }, uK: { value: 0 } }));
  // (round enough not to show its facets when it's close and fills the view)
  const shell = hidden(new THREE.Mesh(keep(new THREE.SphereGeometry(1, 64, 40)), shellMat), 'shock');

  let clock = 0;
  let magnetK = 0;
  const shockAt = { age: SHOCK, r: 1 };
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const dir = new THREE.Vector3();

  return {
    // (null: off)
    beam(from, to) {
      ray.visible = Boolean(from && to);
      if (!ray.visible) return;
      dir.set(to.x - from.x, to.y - from.y, to.z - from.z);
      const len = Math.max(0.01, dir.length());
      ray.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
      ray.quaternion.setFromUnitVectors(Z, dir.divideScalar(len));
      const w = 0.06 * (1 + Math.sin(clock * 61) * 0.15);
      ray.scale.set(w, w, len);
      beamMat.uniforms.uLen.value = len;
      beamMat.uniforms.uK.value = 1;
    },

    // (k: how strongly it's on, 0…1, for it to come and go; at null: off)
    magnet(at, k = 1) {
      magnetK = at ? k : 0;
      rings.visible = Boolean(at) && k > 0.01;
      if (!rings.visible) return;
      const pulse = 1 + Math.sin(clock * 9) * 0.12;
      for (let i = 0; i < 3; i++) {
        q.setFromAxisAngle(ringAxes[i], clock * (2.2 + i * 1.3) * (i % 2 ? -1 : 1));
        const r = (0.5 + i * 0.22) * pulse * (0.4 + 0.6 * magnetK);
        rings.setMatrixAt(i, m4.compose(p.set(at.x, at.y, at.z), q, s.set(r, r, r)));
      }
      rings.instanceMatrix.needsUpdate = true;
      rings.material.color.copy(BLUE).multiplyScalar(0.65 * magnetK);
    },

    // a shockwave out to `r` from `at`, swelling and fading on its own
    shock(at, r) {
      shell.position.set(at.x, at.y, at.z);
      shockAt.age = 0;
      shockAt.r = r;
      shell.visible = true;
    },

    update(dt) {
      clock += dt;
      beamMat.uniforms.uTime.value = clock;
      if (shell.visible) {
        shockAt.age += dt;
        const k = Math.min(1, shockAt.age / SHOCK);
        shell.scale.setScalar(Math.max(0.01, shockAt.r * (1 - (1 - k) ** 3)));
        shellMat.uniforms.uK.value = (1 - k) ** 2;
        if (k >= 1) shell.visible = false;
      }
      return this.busy;
    },

    get busy() {
      return ray.visible || rings.visible || shell.visible;
    },

    clear() {
      for (const o of [ray, rings, shell]) o.visible = false;
      magnetK = 0;
    },

    dispose() {
      for (const o of [ray, rings, shell]) o.removeFromParent();
      rings.dispose();
      for (const thing of made) thing.dispose();
    },
  };
}
