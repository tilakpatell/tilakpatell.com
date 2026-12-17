// A ring's particles near the eye (ringPhoto.js's close range): icy lumps of
// several sizes, as many to the square as the ring's optical depth there gives
// (τ = n π ⟨a²⟩, a power law of sizes n(a) ∝ a⁻³, so each threefold step of
// size holds the same share of what covers the ring), gathered into canted
// self-gravity wakes and spread through a thin but real thickness. Each size
// shows within its own reach of the eye and shrinks to nothing at its edge;
// the sheet gives up the same share by the same distance (GRAIN_GLSL's
// grainSheet), so the ring breaks into grains with no pop. Every cell's grains
// come from the cell and the ring's seed, the same each time you return.
// Lit as the sheet is: the sun's slant, the layer's own shade above them (e^−τ
// over the slant, by depth), the planet's shadow.
//
// GRAINS: { classes: [{ size (the class's largest radius, map units), reach (map
//   units from the eye), share (of the ring's τ) }], cells (a class's window,
//   cells across), most (instances a class at most), thick (the layer's
//   half-thickness, map units), wake (the wakes' wavelength), cant }
// grainCount(tau, share, size, area) → how many grains of a class an area holds
// grainSizes(rnd, size) → a radius in [size/3, size], drawn from n(a) ∝ a⁻³
// grainClump(x, y, seed) → ≥ 0, mean 1: the wakes' gathering at a point (JS)
// GRAIN_GLSL: uGrainReach, uGrainShare, and grainSheet(d) → the share of τ the sheet
//   keeps at distance d (map units) from the eye
// createRingGrains({ profile, inner, outer, radius, most }) → { mesh (a group),
//   sheetUniforms, follow(camLocal), light({ sun, colour, disc }), dispose() }

import * as THREE from 'three';
import { lumpy } from '../../../lib/three/grain';
import { ringTauAt } from '../../../lib/space/ringProfile';
import { MAP_METRE } from '../../../data/hulls';

// (in metres by the map's metre, as the particles are in life: Saturn's from a centimetre to some
// ten metres, its sheet some 10 to 30 m thick, its self-gravity wakes some 100 m apart; Cuzzi et
// al. 2010, Colwell et al. 2009)
export const GRAINS = Object.freeze({
  classes: Object.freeze([
    Object.freeze({ size: 1.85 * MAP_METRE, reach: 6, share: 0.18 }),
    Object.freeze({ size: 0.6 * MAP_METRE, reach: 2, share: 0.18 }),
    Object.freeze({ size: 0.19 * MAP_METRE, reach: 0.65, share: 0.18 }),
  ]),
  cells: 9,
  most: 32000,
  thick: 10 * MAP_METRE,
  wake: 100 * MAP_METRE,
  cant: 0.44,
});

// ⟨a²⟩ over [s/3, s] for n(a) ∝ a⁻³: 2 s² ln 3 / 8
const MEAN_AREA = (2 * Math.log(3)) / 8;

export function grainCount(tau, share, size, area) {
  return (share * tau * area) / (Math.PI * MEAN_AREA * size * size);
}

export function grainSizes(rnd, size) {
  // (the inverse of the a⁻³ law's cumulative share between s/3 and s)
  const lo = 9 / (size * size);
  const hi = 1 / (size * size);
  return 1 / Math.sqrt(lo - rnd() * (lo - hi));
}

function hash3(a, b, c) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

function stream(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// a smooth lattice noise in the ring's plane, 0 … 1
function lattice(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let kx = x - ix;
  let ky = y - iy;
  kx = kx * kx * (3 - 2 * kx);
  ky = ky * ky * (3 - 2 * ky);
  const v = (i, j) => hash3(ix + i, iy + j, seed) / 4294967296;
  return (v(0, 0) * (1 - kx) + v(1, 0) * kx) * (1 - ky) + (v(0, 1) * (1 - kx) + v(1, 1) * kx) * ky;
}

export function grainClump(x, y, seed = 0) {
  // (ridges canted to the way round, wavering, broken along their length: mean 1)
  const r = Math.hypot(x, y) || 1;
  const tx = -y / r;
  const ty = x / r;
  const c = Math.cos(GRAINS.cant);
  const s = Math.sin(GRAINS.cant);
  const wx = tx * c + (x / r) * s;
  const wy = ty * c + (y / r) * s;
  const across = (x * -wy + y * wx) / GRAINS.wake;
  const along = (x * wx + y * wy) / GRAINS.wake;
  const wob = lattice(along / 6, across / 6, seed + 1);
  const ridge = 0.5 + 0.5 * Math.cos(2 * Math.PI * (across + 0.6 * wob));
  const brk = lattice(along / 3, across, seed + 2);
  return (ridge * ridge * (0.35 + 0.65 * brk)) / (0.375 * 0.675);
}

// the most τ between two radii (u)
function densest(profile, u0, u1) {
  const w = profile.width;
  const i0 = Math.max(0, Math.floor(Math.max(0, u0) * w));
  const i1 = Math.min(w - 1, Math.ceil(Math.min(1, u1) * w));
  let most = 0;
  for (let i = i0; i <= i1; i++) if (profile.tau[i] > most) most = profile.tau[i];
  return u1 < 0 || u0 >= 1 ? 0 : most;
}

export const GRAIN_GLSL = /* glsl */ `
  uniform vec3 uGrainReach;
  uniform vec3 uGrainShare;
  float grainSheet(float d) {
    vec3 f = 1.0 - smoothstep(0.6 * uGrainReach, uGrainReach, vec3(d));
    return max(0.0, 1.0 - dot(uGrainShare, f * f));
  }
`;

const VERT = /* glsl */ `
  uniform vec3 uCamLocal;
  uniform float uReach;
  uniform sampler2D uProfile;
  uniform float uInner;
  uniform float uOuter;
  uniform float uThick;
  varying vec3 vNw;
  varying vec3 vW;
  varying vec3 vMid;
  varying vec4 vS;
  varying float vDepth;
  varying vec3 vRingN;
  void main() {
    vec4 c = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float d = length(c.xyz - uCamLocal);
    // (shrunk to nothing at its reach: its cover goes as the square, as the sheet's comes back)
    float fade = 1.0 - smoothstep(0.6 * uReach, uReach, d);
    vec4 l = instanceMatrix * vec4(position * fade, 1.0);
    vec4 w = modelMatrix * l;
    vW = w.xyz;
    vMid = modelMatrix[3].xyz;
    vNw = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    float u = (length(c.xy) - uInner) / (uOuter - uInner);
    vS = textureLod(uProfile, vec2(clamp(u, 0.0, 1.0), 0.5), 0.0);
    vDepth = clamp(0.5 - c.z / (2.0 * uThick), 0.0, 1.0);
    vRingN = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const FRAG = /* glsl */ `
  uniform vec3 uSun;
  uniform vec3 uSunColour;
  uniform float uSunDisc;
  uniform float uRadius;
  uniform float uScale;
  uniform vec3 uIce;
  uniform vec3 uGrey;
  varying vec3 vNw;
  varying vec3 vW;
  varying vec3 vMid;
  varying vec4 vS;
  varying float vDepth;
  varying vec3 vRingN;
  float planetLit(vec3 p, vec3 centre, float radius, vec3 sun, float disc) {
    vec3 rel = p - centre;
    float along = dot(rel, sun);
    if (along >= 0.0) return 1.0;
    float off = length(rel - along * sun);
    float pen = max(radius * 0.006, disc * -along);
    return smoothstep(radius - pen, radius + pen, off);
  }
  void main() {
    vec3 N = normalize(vNw);
    float tau = -log(max(1e-5, 1.0 - clamp(vS.r, 0.0, 0.99999)));
    // (the layer's own shade: the share of the ring between it and the sun, over the slant)
    float mu0 = dot(vRingN, uSun);
    float above = mu0 > 0.0 ? vDepth : 1.0 - vDepth;
    float shade = exp(-tau * above / max(abs(mu0), 0.02));
    vec3 pigment = mix(uGrey, uIce, clamp(vS.a, 0.0, 1.0));
    float lambert = max(dot(N, uSun), 0.0);
    float lit = planetLit(vW, vMid, uRadius * uScale, uSun, uSunDisc);
    gl_FragColor = vec4(uSunColour * pigment * vS.g * lambert * lit * shade, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createRingGrains({ profile, inner, outer, radius, most = GRAINS.most }) {
  const group = new THREE.Group();
  group.name = 'ring-grains';
  // (a ring of densest τ cuts its reach, so a class's window stays within its count)
  const sorted = Float32Array.from(profile.tau).sort();
  const dense = sorted[Math.floor(sorted.length * 0.95)] || 1;
  const cut = Math.min(1, Math.sqrt(1 / Math.max(1, dense)));
  const reach = GRAINS.classes.map((c) => c.reach * cut);
  const sheetUniforms = {
    uGrainReach: { value: new THREE.Vector3(...reach) },
    uGrainShare: { value: new THREE.Vector3(...GRAINS.classes.map((c) => c.share)) },
  };
  const shared = {
    uSun: { value: new THREE.Vector3(1, 0, 0) },
    uSunColour: { value: new THREE.Color(1, 1, 1) },
    uSunDisc: { value: 0.005 },
    uRadius: { value: radius },
    uScale: { value: 1 },
    uCamLocal: { value: new THREE.Vector3(1e9, 0, 0) },
    uInner: { value: inner },
    uOuter: { value: outer },
    uThick: { value: GRAINS.thick },
    uProfile: { value: null },
    uIce: { value: new THREE.Color(1, 0.84, 0.66) },
    uGrey: { value: new THREE.Color(0.86, 0.86, 0.88) },
  };
  const geos = [];
  const mats = [];
  const sets = GRAINS.classes.map((c, k) => {
    const geo = lumpy(1, { detail: k === 0 ? 2 : 1, seed: 11 + k, amount: 0.3 });
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...shared, uReach: { value: reach[k] } } });
    const mesh = new THREE.InstancedMesh(geo, mat, most);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.name = `ring-grains-${k}`;
    geos.push(geo);
    mats.push(mat);
    group.add(mesh);
    const size = (2 * reach[k]) / (GRAINS.cells - 2);
    return { c, k, mesh, size, reach: reach[k], at: null };
  });
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const seed = profile.seed;
  const fill = (set, cx, cy, cam) => {
    let n = 0;
    const half = (GRAINS.cells - 1) / 2;
    // (nearest cells first, so a ring too dense for the count loses its farthest)
    const order = [];
    for (let i = -half; i <= half; i++) for (let j = -half; j <= half; j++) order.push([i, j, i * i + j * j]);
    order.sort((a, b) => a[2] - b[2]);
    for (const [i, j] of order) {
      const x0 = (cx + i) * set.size;
      const y0 = (cy + j) * set.size;
      // (a cell wholly past the reach holds nothing that shows)
      const dx = Math.max(0, Math.abs(x0 + set.size / 2 - cam.x) - set.size / 2);
      const dy = Math.max(0, Math.abs(y0 + set.size / 2 - cam.y) - set.size / 2);
      if (dx * dx + dy * dy > set.reach * set.reach) continue;
      const rnd = stream(hash3(cx + i, cy + j, seed * 4 + set.k));
      // (the densest the ring is anywhere across the cell: its candidates, thinned by τ where each falls)
      const near = Math.hypot(Math.max(0, Math.abs(x0 + set.size / 2) - set.size / 2), Math.max(0, Math.abs(y0 + set.size / 2) - set.size / 2));
      const far = Math.hypot(Math.abs(x0 + set.size / 2) + set.size / 2, Math.abs(y0 + set.size / 2) + set.size / 2);
      const tau = densest(profile, (near - inner) / (outer - inner), (far - inner) / (outer - inner));
      if (tau <= 1e-4) continue;
      // (candidates at twice the mean, kept by τ there and the wakes' gathering over two: what is kept has the mean)
      const want = 2 * grainCount(tau, set.c.share, set.c.size, set.size * set.size);
      const tries = Math.floor(want + rnd());
      for (let t = 0; t < tries && n < most; t++) {
        const x = x0 + rnd() * set.size;
        const y = y0 + rnd() * set.size;
        const r = Math.hypot(x, y);
        const u = (r - inner) / (outer - inner);
        if (u < 0 || u >= 1) continue;
        const keep = (ringTauAt(profile, u) / Math.max(tau, 1e-6)) * grainClump(x, y, seed) * 0.5;
        if (rnd() >= keep) continue;
        const a = grainSizes(rnd, set.c.size);
        // (a Gaussian through the thickness)
        const z = GRAINS.thick * 0.5 * (rnd() + rnd() + rnd() - 1.5) * 1.4;
        p.set(x, y, z);
        q.setFromEuler(e.set(rnd() * 6.283, rnd() * 6.283, rnd() * 6.283));
        s.set(a, a * (0.65 + 0.35 * rnd()), a * (0.55 + 0.45 * rnd()));
        set.mesh.setMatrixAt(n++, m.compose(p, q, s));
      }
    }
    set.mesh.count = n;
    set.mesh.instanceMatrix.needsUpdate = true;
  };
  return {
    mesh: group,
    sheetUniforms,
    sets,
    follow(cam) {
      shared.uCamLocal.value.copy(cam);
      for (const set of sets) {
        // (out of its reach of the plane: nothing of it shows)
        if (Math.abs(cam.z) > set.reach) {
          if (set.mesh.count) set.mesh.count = 0;
          set.at = null;
          continue;
        }
        const cx = Math.floor(cam.x / set.size);
        const cy = Math.floor(cam.y / set.size);
        if (set.at && set.at[0] === cx && set.at[1] === cy) continue;
        set.at = [cx, cy];
        fill(set, cx, cy, cam);
      }
    },
    light({ sun, colour, disc, profileTex, ice, grey, scale }) {
      shared.uSun.value.copy(sun);
      shared.uSunColour.value.copy(colour);
      shared.uSunDisc.value = disc;
      if (profileTex) shared.uProfile.value = profileTex;
      if (ice) shared.uIce.value.copy(ice);
      if (grey) shared.uGrey.value.copy(grey);
      if (scale) shared.uScale.value = scale;
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const mt of mats) mt.dispose();
      for (const set of sets) set.mesh.dispose();
    },
  };
}
