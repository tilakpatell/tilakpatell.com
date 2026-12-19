// A lightsaber drawn: the owner's own duel game's saber (its hilt, blade,
// glow, trail and light), upgraded to filmic dual-core plasma emission with
// exact emitter-shroud bore origin, Catmull-Rom sub-stepped volumetric swing
// ribbons, dynamic blade illumination and full stance hilt support (single,
// double-bladed saberstaff, dual-wield compact hilt and High Republic vented
// crossguard quillons).
//
// The hilt is built in code from lathed profiles in brushed metal, rubber and
// brass; a single blade given a hilt file (`hiltUrl`: the fighters' hilts
// modelled in Blender, lib/three/saberHilt.js) takes it once it has come, its
// emitter seated at the machined shroud's rim, the machined hilt kept while it
// comes and wherever it does not. Every plasma blade originates strictly at its forward metal emitter
// shroud mouth along the true hilt barrel axis with zero backward clipping.
// The blade core clips to incandescent white at its centre under filmic tone
// mapping while its Fresnel rim and Gaussian halo carry the saturated plasma
// hue; behind it a Catmull-Rom sub-stepped ribbon traces the real swept arc,
// speed-gated so a still blade stays crisp while a slash paints a luminous
// plasma fan; and two point lights along the blade illuminate faces, glossy
// armour and the deck floor.
//
//   BLADE: the saber's physical numbers (m, s, shader gains)
//   HILT_STYLES: 'single' | 'double' | 'dual' | 'crossguard' hilt & emitter specs
//   COLORS: the blade colours (linear RGB)
//   TRAIL_ROWS: { low, mid, high, ultra } the trail's sub-stepped rows at each level
//   igniteShare(ext, out) → 0…1 how far out a blade is drawn at ext of its way (out: igniting, else retracting)
//   flickerAt(t, seed) → about 1 the blade's brightness at time t: within 1 ± 1.15 × BLADE.flicker
//   trailRows(history, now, rows, out) → n rows written   pure: Catmull-Rom sub-stepped arc ribbon between frames
//   createSaberBlade(scene, { color, level, seed, scale, style, hiltUrl, hiltLoader }) → blade
//     blade: { root, hilt, style, emitters, pose(at, dir, palm?), update(dt, t), ignite(), retract(), clash(k),
//       seg: { a, b }, prev, tipSpeed, on, length, full, color, lights, hiltReady, hiltFile, dispose() }
//     hiltUrl: a hilt file for a 'single' blade (the other styles keep their machined hilts); hiltReady, a
//       promise of whether it was taken; hiltFile, the seated file once it is (hiltLoader: saberHilt's loadHilt)

import * as T from 'three';
import { dropHilt, loadHilt } from './saberHilt';

export const BLADE = Object.freeze({
  length: 0.92,
  radius: 0.0118,
  tipTaper: 0.036,
  coreGain: 15,
  edgeGain: 6.2,
  glowRadius: 0.095,
  glowGain: 3.6,
  lightIntensity: 3.1,
  lightDecay: 1.45,
  clashLight: 1.6,
  lightDistance: 8.5,
  lightAt: Object.freeze([0.24, 0.72]),
  flicker: 0.045,
  shimmer: 0.0012,
  igniteTime: 0.18,
  retractTime: 0.22,
  trailSeconds: 0.135,
  trailOnset: 0.95,
  trailGain: 0.88,
  gripOffset: 0.135,
  emitterOrigin: 0.002,
});

export const HILT_STYLES = Object.freeze({
  single: Object.freeze({ length: 0.92, gripOffset: 0.135, hiltLength: 0.29, rear: null, quillons: null }),
  double: Object.freeze({ length: 0.88, gripOffset: 0.135, hiltLength: 0.48, rear: Object.freeze({ y: -0.48, length: 0.88 }), quillons: null }),
  dual: Object.freeze({ length: 0.86, gripOffset: 0.115, hiltLength: 0.24, rear: null, quillons: null }),
  crossguard: Object.freeze({
    length: 0.94,
    gripOffset: 0.135,
    hiltLength: 0.32,
    rear: null,
    quillons: Object.freeze({ y: -0.022, x: 0.038, length: 0.145, radius: 0.0082, delay: 0.32 }),
  }),
});

export const COLORS = Object.freeze({
  azure: [0.1, 0.44, 1],
  emerald: [0.08, 1, 0.24],
  crimson: [1, 0.02, 0.012],
  violet: [0.56, 0.12, 1],
  amber: [1, 0.52, 0.06],
  frost: [0.64, 0.82, 1],
});

export const TRAIL_ROWS = Object.freeze({ low: 20, mid: 28, high: 44, ultra: 60 });
const MAX_ROWS = 64;

export const igniteShare = (ext, out) => (out ? 1 - Math.pow(1 - ext, 2.4) : ext * ext);

// (seeded: three sines out of step and a hashed jitter, so a run's flicker is deterministic)
const hash = (x) => {
  const s = Math.sin(x * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};
export const flickerAt = (t, seed = 0) =>
  1 + BLADE.flicker * (0.55 * Math.sin(t * 61 + seed) + 0.3 * Math.sin(t * 97.3 + 1.3 + seed * 2.1) + 0.3 * (hash(Math.floor(t * 120) + seed * 7.13) - 0.5));

// Catmull-Rom cubic evaluation for a single scalar component at u in [0, 1]
const catmull = (p0, p1, p2, p3, u) => {
  const u2 = u * u;
  const u3 = u2 * u;
  return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
};

// Catmull-Rom sub-stepped volumetric swing ribbon between recorded blade frames:
// interpolates emitter base and unit blade direction smoothly along the swept arc
// while keeping exact blade length at every sub-step.
export function trailRows(history, now, rows, out) {
  const ages = out.ages;
  let valid = 0;
  while (valid < history.length && history[valid].on) valid++;
  if (valid < 2) return 0;
  const spans = valid - 1;
  const per = Math.max(1, Math.floor((rows - 1) / spans));
  // precompute unit directions and blade lengths for valid contiguous on-frames
  const dirs = new Array(valid);
  const lens = new Float64Array(valid);
  for (let i = 0; i < valid; i++) {
    const h = history[i];
    const dx = h.b[0] - h.a[0];
    const dy = h.b[1] - h.a[1];
    const dz = h.b[2] - h.a[2];
    const l = Math.hypot(dx, dy, dz) || 1e-6;
    lens[i] = l;
    dirs[i] = [dx / l, dy / l, dz / l];
  }
  const baseAt = (idx) => {
    if (idx < 0) return [0, 1, 2].map((c) => 2 * history[0].a[c] - history[1].a[c]);
    if (idx >= valid) return [0, 1, 2].map((c) => 2 * history[valid - 1].a[c] - history[valid - 2].a[c]);
    return history[idx].a;
  };
  const dirAt = (idx) => {
    if (idx < 0) return [0, 1, 2].map((c) => 2 * dirs[0][c] - dirs[1][c]);
    if (idx >= valid) return [0, 1, 2].map((c) => 2 * dirs[valid - 1][c] - dirs[valid - 2][c]);
    return dirs[idx];
  };

  let n = 0;
  const row = (a, b, age) => {
    out.set([a[0], a[1], a[2], b[0], b[1], b[2]], n * 6);
    ages[n] = age;
    n++;
  };
  for (let f = 0; f < spans && n < rows; f++) {
    const g = history[f];
    const x = history[f + 1];
    const a0 = baseAt(f - 1);
    const a1 = baseAt(f);
    const a2 = baseAt(f + 1);
    const a3 = baseAt(f + 2);
    const d0 = dirAt(f - 1);
    const d1 = dirAt(f);
    const d2 = dirAt(f + 1);
    const d3 = dirAt(f + 2);
    const lg = lens[f];
    const lx = lens[f + 1];
    for (let s = 0; s < per && n < rows; s++) {
      const k = s / per;
      const base = [0, 1, 2].map((c) => catmull(a0[c], a1[c], a2[c], a3[c], k));
      const d = [0, 1, 2].map((c) => catmull(d0[c], d1[c], d2[c], d3[c], k));
      const dl = Math.hypot(d[0], d[1], d[2]) || 1;
      const len = lg + (lx - lg) * k;
      row(
        base,
        [0, 1, 2].map((c) => base[c] + (d[c] / dl) * len),
        (now - (g.t + (x.t - g.t) * k)) / BLADE.trailSeconds,
      );
    }
    if (f === spans - 1 && n < rows) row(x.a, x.b, (now - x.t) / BLADE.trailSeconds);
  }
  return n;
}

// Filmic dual-core plasma + Fresnel aura + emitter-bore throat shaders
const CORE_V = `
uniform float uTime, uLen, uShimmer;
varying vec3 vN, vView;
varying float vAlong;
void main(){
  vec3 p = position;
  vAlong = p.y;
  float y = p.y * uLen;
  float wob = 0.5 * sin(y * 92.0 - uTime * 46.0) + 0.5 * sin(y * 39.0 + uTime * 74.0);
  // pinch cleanly into the emitter throat at y = 0 so zero plasma spills outside the shroud bore
  float pinch = mix(0.86, 1.0, smoothstep(0.0, 0.045, p.y));
  p.xz *= pinch * (1.0 + wob * uShimmer);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vView = -mv.xyz;
  vN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}`;
const CORE_F = `
uniform vec3 uColor; uniform float uCoreGain, uEdgeGain, uFlicker, uFlare;
varying vec3 vN, vView;
varying float vAlong;
void main(){
  float ndv = clamp(dot(normalize(vN), normalize(vView)), 0.0, 1.0);
  // incandescent white-hot inner plasma core transitioning sharply across Fresnel rim into saturated aura
  float coreMask = pow(ndv, 1.35);
  vec3 whiteHot = vec3(10.5) + uColor * uCoreGain;
  vec3 fresnelRim = uColor * uEdgeGain + vec3(0.18);
  vec3 col = mix(fresnelRim, whiteHot, coreMask);
  // concentrated plasma throat flare right at the forward metal emitter mouth
  float throat = exp(-vAlong * 26.0) * (0.42 + uFlare * 1.35);
  col += (vec3(3.6) + uColor * 4.5) * throat;
  gl_FragColor = vec4(col * uFlicker, 1.0);
}`;
const GLOW_V = `
uniform vec3 uA, uB; uniform float uR;
varying vec2 vQ; varying float vLen;
void main(){
  vec3 axis = uB - uA; float len = max(length(axis), 1e-4); vec3 d = axis / len;
  float along = (position.y + 0.5) * (len + 1.35 * uR) - 0.35 * uR;
  vec3 c = uA + d * along;
  vec3 side = cross(d, normalize(cameraPosition - c));
  float sl = length(side); side = sl > 1e-3 ? side / sl : vec3(1.0, 0.0, 0.0);
  vec3 p = c + side * position.x * 2.0 * uR;
  vQ = vec2(position.x * 2.0 * uR, along); vLen = len;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const GLOW_F = `
uniform vec3 uColor; uniform float uR, uGain, uFlicker, uFlare;
varying vec2 vQ; varying float vLen;
void main(){
  float x = length(vec2(vQ.x, vQ.y - clamp(vQ.y, 0.0, vLen))) / uR;
  // clip halo cleanly behind the metal emitter shroud so zero colour spills backwards onto the fist
  float shroudClip = smoothstep(-0.014, 0.004, vQ.y);
  float g = exp(-x * 7.2) + 0.36 * exp(-x * 2.6);
  g *= (1.0 - smoothstep(0.55, 1.0, x)) * shroudClip;
  // emitter-mouth plasma ignition knot right at along = 0
  float mDist = length(vec2(vQ.x, max(vQ.y, 0.0))) / (uR * 0.48);
  float mouth = exp(-mDist * mDist * 3.8) * shroudClip * (0.35 + uFlare * 1.15);
  vec3 col = uColor * g * uGain + (uColor * 1.6 + vec3(0.95)) * mouth;
  gl_FragColor = vec4(col * uFlicker, 1.0);
}`;
const TRAIL_V = `
attribute float aAge, aV; varying float vAge, vV;
void main(){ vAge = aAge; vV = aV; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const TRAIL_F = `
uniform vec3 uColor; uniform float uGain, uSpeed; varying float vAge, vV;
void main(){
  float k = clamp(1.0 - vAge, 0.0, 1.0);
  float body = pow(k, 2.35) * smoothstep(0.0, 0.22, vV) * (1.0 - smoothstep(0.9, 1.0, vV)) * (0.24 + 0.76 * vV);
  // razor-thin white-hot plasma wake right behind the live core, fanning smoothly into saturated coloured plasma
  vec3 col = mix(uColor, vec3(1.0), 0.42 * pow(k, 4.8));
  gl_FragColor = vec4(col * body * uGain * uSpeed, 1.0);
}`;

// Brushed metal grain texture (seeded, deterministic)
function brushed(seed) {
  let s = seed * 9301 + 49297;
  const rand = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const w = 64;
  const h = 512;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = 150 + rand() * 70 + (rand() < 0.05 ? 30 : 0);
    for (let x = 0; x < w; x++) data.set([v, v, v, 255], (y * w + x) * 4);
  }
  for (let n = 0; n < 260; n++) {
    const v = 120 + rand() * 120;
    const y = Math.floor(rand() * h);
    const x0 = Math.floor(rand() * w);
    const len = 6 + Math.floor(rand() * 30);
    for (let x = x0; x < Math.min(w, x0 + len); x++) {
      const i = (y * w + x) * 4;
      const m = data[i] * 0.65 + v * 0.35;
      data[i] = data[i + 1] = data[i + 2] = m;
    }
  }
  const t = new T.DataTexture(data, w, h, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

function lathed(points, material, segments = 56) {
  const m = new T.Mesh(new T.LatheGeometry(points.map(([r, y]) => new T.Vector2(r, y)), segments), material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

function addShroud(parent, y, flip, steel, dark, emitter) {
  const s = new T.Group();
  s.position.y = y;
  if (flip) s.rotation.z = Math.PI;
  s.add(lathed([[0.0135, -0.036], [0.0135, -0.014]], dark));
  for (const fy of [-0.031, -0.025, -0.019]) {
    s.add(lathed([[0.0135, fy - 0.0012], [0.0188, fy - 0.0012], [0.0188, fy + 0.0012], [0.0135, fy + 0.0012]], steel));
  }
  // bevelled forward metal emitter shroud with recessed plasma bore
  s.add(
    lathed(
      [
        [0.0135, -0.014],
        [0.0206, -0.01],
        [0.0218, 0.0045],
        [0.0198, 0.0068],
        [0.0152, 0.0068],
        [0.0134, -0.0038],
        [0, -0.0038],
      ],
      steel,
    ),
  );
  const mouth = new T.Mesh(new T.CircleGeometry(0.0132, 32), emitter);
  mouth.rotation.x = -Math.PI / 2;
  mouth.position.y = -0.0034;
  s.add(mouth);
  parent.add(s);
}

// Machined hilt builder: supports 'single', 'double', 'dual', and 'crossguard' quillon vents
function buildHilt(emitter, seed, style) {
  const g = new T.Group();
  const grain = brushed(seed);
  const steel = new T.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 1, roughness: 0.46, roughnessMap: grain, bumpMap: grain, bumpScale: 0.35, side: T.DoubleSide });
  const dark = new T.MeshStandardMaterial({ color: 0x222629, metalness: 1, roughness: 0.56, roughnessMap: grain, side: T.DoubleSide });
  const rubber = new T.MeshStandardMaterial({ color: 0x0b0b0d, metalness: 0, roughness: 0.86, side: T.DoubleSide });
  const brass = new T.MeshStandardMaterial({ color: 0xb88f3d, metalness: 1, roughness: 0.32, roughnessMap: grain, side: T.DoubleSide });
  const buttonMat = new T.MeshStandardMaterial({ color: 0x7a0c0c, metalness: 0.2, roughness: 0.4, emissive: 0xff1810, emissiveIntensity: 0.55 });
  const spec = HILT_STYLES[style] ?? HILT_STYLES.single;

  if (style === 'double') {
    // symmetrical saberstaff body with central coupler, twin ribbed grips and twin emitter shrouds
    const addRibs = (yStart, count) => {
      const ribs = [];
      for (let h = 0; h < count; h++) {
        const y = yStart + h * 0.0145;
        ribs.push([0.016, y], [0.016, y + 0.004], [0.0184, y + 0.0055], [0.0184, y + 0.0125], [0.016, y + 0.014]);
      }
      ribs.push([0.016, yStart + count * 0.0145]);
      g.add(lathed(ribs, rubber));
    };
    addRibs(-0.215, 7);
    addRibs(-0.365, 7);
    g.add(lathed([[0.0165, -0.444], [0.0195, -0.44], [0.0195, -0.365], [0.0165, -0.365]], steel));
    g.add(lathed([[0.0165, -0.264], [0.0205, -0.258], [0.0205, -0.222], [0.0165, -0.215]], dark));
    g.add(lathed([[0.0206, -0.246], [0.022, -0.244], [0.022, -0.236], [0.0206, -0.234]], brass));
    g.add(lathed([[0.0165, -0.114], [0.0195, -0.111], [0.0195, -0.04], [0.015, -0.036], [0.0135, -0.036]], steel));
    addShroud(g, 0, false, steel, dark, emitter);
    addShroud(g, spec.rear.y, true, steel, dark, emitter);
  } else {
    const pommelY = -spec.hiltLength;
    const gripStart = pommelY + 0.04;
    const gripEnd = style === 'dual' ? -0.105 : -0.118;
    g.add(lathed([[0, pommelY], [0.014, pommelY], [0.019, pommelY + 0.005], [0.021, pommelY + 0.014], [0.021, pommelY + 0.027], [0.0178, pommelY + 0.033], [0.0178, gripStart]], dark));
    const ribCount = Math.max(6, Math.round((gripEnd - gripStart) / 0.0146));
    const step = (gripEnd - gripStart) / ribCount;
    const ribs = [];
    for (let h = 0; h < ribCount; h++) {
      const y = gripStart + h * step;
      ribs.push([0.0162, y], [0.0162, y + step * 0.27], [0.0186, y + step * 0.38], [0.0186, y + step * 0.85], [0.0162, y + step * 0.95]);
    }
    ribs.push([0.0162, gripEnd]);
    g.add(lathed(ribs, rubber));
    g.add(lathed([[0.0165, gripEnd], [0.0195, gripEnd + 0.003], [0.0195, -0.062], [0.0183, -0.06], [0.0183, -0.052], [0.0195, -0.05], [0.0195, -0.04], [0.015, -0.036], [0.0135, -0.036]], steel));
    g.add(lathed([[0.0196, -0.095], [0.0213, -0.093], [0.0213, -0.083], [0.0196, -0.081]], brass));
    addShroud(g, 0, false, steel, dark, emitter);

    if (spec.quillons) {
      // High Republic vented crossguard: twin machined lateral emitter shrouds at ±X
      const q = spec.quillons;
      for (const side of [-1, 1]) {
        const vent = new T.Group();
        vent.position.set(0, q.y, 0);
        vent.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        vent.add(lathed([[0.011, 0.014], [0.0135, 0.022], [0.0145, q.x + 0.004], [0.0122, q.x + 0.006], [0.0092, q.x + 0.006], [0.0084, q.x - 0.004], [0, q.x - 0.004]], dark, 32));
        vent.add(lathed([[0.0138, 0.024], [0.015, 0.025], [0.015, 0.029], [0.0138, 0.03]], steel, 32));
        const qMouth = new T.Mesh(new T.CircleGeometry(0.0082, 24), emitter);
        qMouth.rotation.x = -Math.PI / 2;
        qMouth.position.y = q.x - 0.0032;
        vent.add(qMouth);
        g.add(vent);
      }
    }
  }

  const box = new T.Mesh(new T.BoxGeometry(0.011, 0.036, 0.015), dark);
  box.position.set(0.0215, -0.066, 0);
  box.castShadow = true;
  g.add(box);
  const button = new T.Mesh(new T.CylinderGeometry(0.0034, 0.0034, 0.003, 20), buttonMat);
  button.rotation.z = Math.PI / 2;
  button.position.set(0.0282, -0.058, 0);
  g.add(button);
  const lamp = new T.Mesh(new T.CylinderGeometry(0.0016, 0.0016, 0.002, 12), emitter);
  lamp.rotation.z = Math.PI / 2;
  lamp.position.set(0.0275, -0.076, 0);
  g.add(lamp);
  return { group: g, owned: [grain, steel, dark, rubber, brass, buttonMat] };
}

function buildCoreGeometry(radius) {
  const profile = [new T.Vector2(radius, 0)];
  for (let c = 0; c <= 10; c++) {
    const u = (c / 10) * (Math.PI / 2);
    profile.push(new T.Vector2(radius * Math.cos(u) + 1e-5, 1 - BLADE.tipTaper + BLADE.tipTaper * Math.sin(u)));
  }
  return new T.LatheGeometry(profile, 24);
}

const UP = new T.Vector3(0, 1, 0);
const _side = new T.Vector3();
const _fwd = new T.Vector3();
const _basis = new T.Matrix4();

export function createSaberBlade(scene, { color = 'azure', level = 'high', seed = 0, scale = 1, style = 'single', hiltUrl = null, hiltLoader = loadHilt } = {}) {
  const spec = HILT_STYLES[style] ?? HILT_STYLES.single;
  const rgb = COLORS[color] ?? COLORS.azure;
  const tint = new T.Color(rgb[0], rgb[1], rgb[2]);
  const root = new T.Group();
  root.name = `saber-${color}-${style}`;
  scene.add(root);

  const emitterMat = new T.MeshBasicMaterial({ color: new T.Color(rgb[0] * 3.2 + 0.5, rgb[1] * 3.2 + 0.5, rgb[2] * 3.2 + 0.5), toneMapped: false });
  const hilt = buildHilt(emitterMat, seed + 1, style);
  hilt.group.scale.setScalar(scale);
  root.add(hilt.group);

  const fullLen = spec.length;
  const shimmerGain = style === 'crossguard' ? (BLADE.shimmer * 1.75) / BLADE.radius : BLADE.shimmer / BLADE.radius;
  const uCore = {
    uColor: { value: tint },
    uCoreGain: { value: BLADE.coreGain },
    uEdgeGain: { value: BLADE.edgeGain },
    uFlicker: { value: 1 },
    uFlare: { value: 0 },
    uTime: { value: 0 },
    uLen: { value: fullLen },
    uShimmer: { value: shimmerGain },
  };
  const coreMat = new T.ShaderMaterial({ uniforms: uCore, vertexShader: CORE_V, fragmentShader: CORE_F, side: T.DoubleSide });
  const coreGeo = buildCoreGeometry(BLADE.radius);
  const core = new T.Mesh(coreGeo, coreMat);
  core.position.y = BLADE.emitterOrigin * scale;
  core.frustumCulled = false;
  root.add(core);

  const seg = { a: new T.Vector3(), b: new T.Vector3() };
  const prev = { a: new T.Vector3(), b: new T.Vector3() };
  const added = { transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide };
  const uGlow = {
    uA: { value: seg.a },
    uB: { value: seg.b },
    uR: { value: BLADE.glowRadius },
    uColor: { value: tint },
    uGain: { value: BLADE.glowGain },
    uFlicker: { value: 1 },
    uFlare: { value: 0 },
  };
  const glowGeo = new T.PlaneGeometry(1, 1, 1, 1);
  const glowMat = new T.ShaderMaterial({ uniforms: uGlow, vertexShader: GLOW_V, fragmentShader: GLOW_F, ...added });
  const glow = new T.Mesh(glowGeo, glowMat);
  glow.frustumCulled = false;
  glow.renderOrder = 3;
  scene.add(glow);

  // Catmull-Rom sub-stepped swing ribbon mesh
  const makeTrail = (matSource) => {
    const tPos = new Float32Array(MAX_ROWS * 6);
    tPos.ages = new Float32Array(MAX_ROWS);
    const posAttr = new T.BufferAttribute(tPos, 3).setUsage(T.DynamicDrawUsage);
    const ageAttr = new T.BufferAttribute(new Float32Array(MAX_ROWS * 2), 1).setUsage(T.DynamicDrawUsage);
    const v = new Float32Array(MAX_ROWS * 2);
    const index = [];
    for (let i = 0; i < MAX_ROWS; i++) v[i * 2 + 1] = 1;
    for (let i = 0; i < MAX_ROWS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', posAttr);
    geo.setAttribute('aAge', ageAttr);
    geo.setAttribute('aV', new T.BufferAttribute(v, 1));
    geo.setIndex(index);
    geo.setDrawRange(0, 0);
    const mat = matSource
      ? matSource.clone()
      : new T.ShaderMaterial({
          uniforms: { uColor: { value: tint }, uGain: { value: BLADE.trailGain }, uSpeed: { value: 0 } },
          vertexShader: TRAIL_V,
          fragmentShader: TRAIL_F,
          ...added,
        });
    mat.uniforms.uColor.value = tint;
    const mesh = new T.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    scene.add(mesh);
    return { mesh, geo, mat, tPos, posAttr, ageAttr, history: [], speed: 0 };
  };
  const mainTrail = makeTrail(null);
  const rows = Math.min(TRAIL_ROWS[level] ?? TRAIL_ROWS.high, MAX_ROWS);

  // Secondary emitters (rear blade for 'double', twin lateral quillon vents for 'crossguard')
  const extras = [];
  const addExtra = ({ kind, localPos, localDir, fullLength, radius, delay = 0, withTrail = false }) => {
    const eSeg = { a: new T.Vector3(), b: new T.Vector3() };
    const ePrev = { a: new T.Vector3(), b: new T.Vector3() };
    const eCoreMat = coreMat.clone();
    eCoreMat.uniforms.uColor.value = tint;
    const eCoreGeo = radius === BLADE.radius ? coreGeo : buildCoreGeometry(radius);
    const eCore = new T.Mesh(eCoreGeo, eCoreMat);
    eCore.position.copy(localPos).multiplyScalar(scale);
    eCore.quaternion.setFromUnitVectors(UP, localDir);
    eCore.frustumCulled = false;
    root.add(eCore);

    const eGlowMat = glowMat.clone();
    eGlowMat.uniforms.uA.value = eSeg.a;
    eGlowMat.uniforms.uB.value = eSeg.b;
    eGlowMat.uniforms.uColor.value = tint;
    eGlowMat.uniforms.uR.value = BLADE.glowRadius * (radius / BLADE.radius);
    const eGlow = new T.Mesh(glowGeo, eGlowMat);
    eGlow.frustumCulled = false;
    eGlow.renderOrder = 3;
    scene.add(eGlow);

    const eTrail = withTrail ? makeTrail(mainTrail.mat) : null;
    extras.push({
      kind,
      localPos: localPos.clone(),
      localDir: localDir.clone().normalize(),
      worldDir: new T.Vector3(),
      fullLength,
      delay,
      length: fullLength,
      core: eCore,
      coreMat: eCoreMat,
      ownGeo: eCoreGeo !== coreGeo ? eCoreGeo : null,
      glow: eGlow,
      glowMat: eGlowMat,
      seg: eSeg,
      prev: ePrev,
      trail: eTrail,
    });
  };

  if (spec.rear) {
    addExtra({
      kind: 'rear',
      localPos: new T.Vector3(0, spec.rear.y - BLADE.emitterOrigin, 0),
      localDir: new T.Vector3(0, -1, 0),
      fullLength: spec.rear.length,
      radius: BLADE.radius,
      withTrail: true,
    });
  }
  if (spec.quillons) {
    const q = spec.quillons;
    for (const side of [-1, 1]) {
      addExtra({
        kind: side < 0 ? 'quillon-left' : 'quillon-right',
        localPos: new T.Vector3(side * (q.x + BLADE.emitterOrigin), q.y, 0),
        localDir: new T.Vector3(side, 0, 0),
        fullLength: q.length,
        radius: q.radius,
        delay: q.delay,
      });
    }
  }

  // Dynamic blade illumination: two point lights along the plasma core lighting faces, glossy armour and floor
  const lightColor = tint.clone().lerp(new T.Color(1, 1, 1), 0.08);
  const lights = BLADE.lightAt.map(() => {
    const l = new T.PointLight(lightColor, 0, BLADE.lightDistance, BLADE.lightDecay);
    l.castShadow = false;
    scene.add(l);
    return l;
  });

  const dir = new T.Vector3(0, 1, 0);
  const emitters = [
    { kind: 'main', mouth: seg.a, tip: seg.b, dir, length: fullLen },
    ...extras.map((e) => ({ kind: e.kind, mouth: e.seg.a, tip: e.seg.b, dir: e.worldDir, length: e.fullLength })),
  ];

  const updateTrail = (tr, a, b, on, dt, t, speedNow, clashFlare) => {
    if (dt > 0 || !tr.history.length) {
      const frame = { a: a.toArray(), b: b.toArray(), t, on };
      if (tr.history.length > 1 && t - tr.history[1].t < 0.004) tr.history[0] = frame;
      else tr.history.unshift(frame);
      while (tr.history.length > 2 && t - tr.history[tr.history.length - 1].t > BLADE.trailSeconds * 1.5) tr.history.pop();
    }
    const want = T.MathUtils.clamp((speedNow - BLADE.trailOnset) / 4.8, 0, 1);
    tr.speed = dt > 0 ? tr.speed + (want - tr.speed) * (1 - Math.exp(-(want > tr.speed ? 28 : 10) * dt)) : Math.max(tr.speed, want);
    tr.mat.uniforms.uSpeed.value = Math.min(1.4, tr.speed * (1 + clashFlare * 0.45));
    const n = trailRows(tr.history, t, rows, tr.tPos);
    for (let i = 0; i < n; i++) tr.ageAttr.array[i * 2] = tr.ageAttr.array[i * 2 + 1] = tr.tPos.ages[i];
    tr.posAttr.needsUpdate = tr.ageAttr.needsUpdate = true;
    tr.geo.setDrawRange(0, Math.max(0, (n - 1) * 6));
  };

  let ext = 1;
  let target = 1;
  let flash = 0;
  let bindGlow = 0;
  let igniteBurst = 0;
  let first = true;
  let gone = false;

  const blade = {
    root,
    hilt: hilt.group,
    style,
    emitters,
    seg,
    prev,
    lights,
    tipSpeed: 0,
    on: true,
    length: fullLen,
    full: fullLen,
    color: tint,
    hiltFile: null,
    hiltReady: Promise.resolve(false),
    pose(at, way, palm = null) {
      dir.copy(way).normalize();
      root.position.copy(at).addScaledVector(dir, spec.gripOffset * scale);
      if (palm && palm.lengthSq() > 1e-6) {
        // anchor hilt roll to the hand's palm plane so crossguard vents and activation box stay aligned
        _fwd.copy(palm).addScaledVector(dir, -palm.dot(dir));
        if (_fwd.lengthSq() > 1e-6) {
          _fwd.normalize();
          _side.crossVectors(dir, _fwd).normalize();
          _basis.makeBasis(_side, dir, _fwd);
          root.quaternion.setFromRotationMatrix(_basis);
          return;
        }
      }
      root.quaternion.setFromUnitVectors(UP, dir);
    },
    ignite() {
      if (target !== 1) {
        target = 1;
        flash = 1;
        igniteBurst = 1;
      }
    },
    retract() {
      target = 0;
    },
    // a clash's flare on the blade: k 0…1.5
    clash(k = 1) {
      flash = Math.max(flash, k);
    },
    // sustained Saber Lock / Blade Bind plasma surge: intensity 0…1.5
    setBind(k = 0) {
      bindGlow = Math.max(0, Math.min(1.5, Number(k) || 0));
    },
    update(dt, t) {
      const rate = target > ext ? 1 / BLADE.igniteTime : 1 / BLADE.retractTime;
      ext = T.MathUtils.clamp(ext + Math.sign(target - ext) * rate * dt, 0, 1);
      const share = igniteShare(ext, target === 1);
      blade.length = fullLen * share;
      blade.on = blade.length > 0.02;
      flash = Math.max(0, flash - dt * 4.2);
      igniteBurst = Math.max(0, igniteBurst - dt * 5.5);
      const bindPulse = bindGlow > 0 ? bindGlow * (0.55 + 0.3 * Math.sin(t * 53 + seed) + 0.15 * Math.cos(t * 89)) : 0;
      const flare = Math.max(flash, igniteBurst, bindPulse);
      const flicker = flickerAt(t, seed);

      if (dt > 0) {
        prev.a.copy(seg.a);
        prev.b.copy(seg.b);
      }
      root.updateMatrixWorld(true);
      // blade originates strictly at the forward metal emitter shroud mouth along the true barrel axis
      seg.a.copy(root.position).addScaledVector(dir, BLADE.emitterOrigin * scale);
      seg.b.copy(seg.a).addScaledVector(dir, Math.max(blade.length, 1e-4));
      emitters[0].length = blade.length;
      if (first) {
        prev.a.copy(seg.a);
        prev.b.copy(seg.b);
      }
      if (dt > 0) blade.tipSpeed = prev.b.distanceTo(seg.b) / dt;

      core.visible = glow.visible = blade.on;
      core.scale.set(1, Math.max(blade.length, 1e-4), 1);
      uCore.uTime.value = t;
      uCore.uLen.value = blade.length;
      uCore.uFlicker.value = flicker * (1 + flare * 0.55);
      uCore.uFlare.value = flare;
      uGlow.uFlicker.value = flicker * share * (1 + flare * 1.45);
      uGlow.uFlare.value = flare;

      const lit = share * flicker * (1 + flare * BLADE.clashLight);
      lights.forEach((l, i) => {
        l.intensity = BLADE.lightIntensity * lit;
        l.position.copy(seg.a).addScaledVector(dir, blade.length * BLADE.lightAt[i]);
      });
      emitterMat.color.setRGB(
        (rgb[0] * 3.4 + 0.5 * flare) * share + 0.02,
        (rgb[1] * 3.4 + 0.5 * flare) * share + 0.02,
        (rgb[2] * 3.4 + 0.5 * flare) * share + 0.02,
      );

      updateTrail(mainTrail, seg.a, seg.b, blade.on, dt, t, blade.tipSpeed, flash);

      // update rear blade ('double') and lateral quillon vents ('crossguard') strictly at their metal shroud mouths
      extras.forEach((e, idx) => {
        const subExt = e.delay > 0 ? T.MathUtils.clamp((ext - e.delay) / (1 - e.delay), 0, 1) : ext;
        const subShare = igniteShare(subExt, target === 1);
        e.length = e.fullLength * subShare;
        const eOn = e.length > 0.012;
        if (dt > 0) {
          e.prev.a.copy(e.seg.a);
          e.prev.b.copy(e.seg.b);
        }
        e.seg.a.copy(e.localPos).multiplyScalar(scale).applyMatrix4(root.matrixWorld);
        e.worldDir.copy(e.localDir).transformDirection(root.matrixWorld).normalize();
        e.seg.b.copy(e.seg.a).addScaledVector(e.worldDir, Math.max(e.length, 1e-4));
        if (first) {
          e.prev.a.copy(e.seg.a);
          e.prev.b.copy(e.seg.b);
        }
        emitters[idx + 1].length = e.length;
        e.core.visible = e.glow.visible = eOn;
        e.core.scale.set(1, Math.max(e.length, 1e-4), 1);
        e.coreMat.uniforms.uTime.value = t;
        e.coreMat.uniforms.uLen.value = e.length;
        e.coreMat.uniforms.uFlicker.value = flicker * (1 + flare * 0.55);
        e.coreMat.uniforms.uFlare.value = flare;
        e.glowMat.uniforms.uFlicker.value = flicker * subShare * (1 + flare * 1.45);
        e.glowMat.uniforms.uFlare.value = flare;
        if (e.trail) {
          const eSpeed = dt > 0 ? e.prev.b.distanceTo(e.seg.b) / dt : 0;
          updateTrail(e.trail, e.seg.a, e.seg.b, eOn, dt, t, eSpeed, flash);
        }
      });

      first = false;
    },
    dispose() {
      gone = true;
      dropHilt(blade.hiltFile);
      blade.hiltFile = null;
      root.removeFromParent();
      glow.removeFromParent();
      mainTrail.mesh.removeFromParent();
      lights.forEach((l) => l.removeFromParent());
      coreGeo.dispose();
      coreMat.dispose();
      glowGeo.dispose();
      glowMat.dispose();
      mainTrail.geo.dispose();
      mainTrail.mat.dispose();
      for (const e of extras) {
        e.glow.removeFromParent();
        e.ownGeo?.dispose();
        e.coreMat.dispose();
        e.glowMat.dispose();
        if (e.trail) {
          e.trail.mesh.removeFromParent();
          e.trail.geo.dispose();
          e.trail.mat.dispose();
        }
      }
      emitterMat.dispose();
      hilt.owned.forEach((o) => o.dispose());
      hilt.group.traverse((o) => o.geometry?.dispose());
    },
  };
  // the hilt file, once it comes: the machined hilt hidden under it, kept for a blade dropped before then
  if (hiltUrl && style === 'single') {
    blade.hiltReady = Promise.resolve(hiltLoader(hiltUrl)).then(
      (seated) => {
        if (!seated) return false;
        if (gone) {
          dropHilt(seated);
          return false;
        }
        seated.scale.multiplyScalar(scale);
        root.add(seated);
        hilt.group.visible = false;
        blade.hiltFile = seated;
        return true;
      },
      () => false,
    );
  }
  return blade;
}
