// The fire through a great portal, drawn (crossingFire.js has its numbers):
// the bolts fired at the ship riding the crossing, and the strays fired wide
// of it that whip past the camera; the muzzle flash as each is fired; the
// deflector round the ship, raised with a pulse, rippling where a bolt meets
// it; the ring closing on the ship as a bolt comes in, white when a press
// would turn it; the bolts it turns back at whoever fired them, and what
// they do there (a TIE or a Gromflomite blown out of its lane, tumbling, a
// burst on a Star Destroyer’s hull); the splash of one let through. And the
// foes that fire them: through the gates TIE fighters in pairs, through the
// Rift Gromflomites.
//
// The owner, 2026-12-12: “the actual blaster shots and ship as well as the
// deflector stuff sucks and is super limited in both tunnel animations”. So
// a bolt is a capsule of light drawn on the screen (BOLT_VERT): its width
// kept in the world’s units at each end, so one coming nearly end on at the
// camera reads as a hot round head with its glow, not a thin stick; a white
// core in a coloured glow, its tail dimmer than its head.
//
// The two sides keep their own art: through the gates the films’ soft light
// (fireballs, a blue-white shield with a hex lattice), through the Rift the
// portal’s own lime plasma (a shield of it flowing over the ship, bright
// threads in it and a hot rim; a burst of it where a bolt turned back lands).
//
// A crossing copies a single TIE for its whole wave. The map’s builder
// supplies the Gromflomites and a stand-in TIE for a late or failed load.
// One struck by its own bolt turned back tumbles away.
//
// All of it in the crossing’s scene (crossingScene.js), in its ride units,
// over its picture (renderOrder past the traffic’s), light added to what’s
// there as the ride’s engines’ glow is (premultiplied over a clear canvas).
// Every part is in the scene from the start, so its shaders link with the
// rest before the first frame, and unseen till the fire has something to
// show.
//
// warmFoes(look, load, loadModel) → Promise: the foes’ builder, here (and kept), and their files (the TIE's, the Gromflomite's: FOE_FILES) through loadModel
// crossingBolts(look, { make, rand }) → { holder, pictures(), update(s, { target,
//   firing }), press(s), incoming(), takeEvents(), holding, state, shake, dispose() } | null
//   `s` the crossing’s seconds from its pull; `target` where the ship is
//   ({ at: [x, y, z], half: [x, y] }, its half size across and up), null
//   without one; `firing` whether new shots may be fired; takeEvents() the
//   bolts that met the ship since it was last asked ([{ how, dir }]: turned
//   or let through, and the way each came), for the ship to answer

import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { imperialHull } from '../../lib/three/imperial';
import { copyShip } from './shipCopy';
import { BACK, FIRE, GUARD, TUMBLE, boltAt, createGuard, foeBank, foeKindOf, foesOf, promptAt, shooterAt, shootersOf, shotsBy, strayAt, straysBy } from './crossingFire';
import { sideOf } from './crossing';
import { clamp, ease } from './timeline';

let built = null; // universe/shared/foes.js’s buildTraffic, once here

let fighter = null; // the page’s parse: the crossing owns only its copy

// The Rift's Gromflomites: the Meshy model of the Federation's fly-headed soldier (the owner, 2026-12-16: "everything
// has to be proper meshy and sketchfab highest quality textures and models … We are not doing cartoon stuff"), in place
// of the one built in code, which stays only where the file can't be had. Its own file, skinned; laid head-first along
// the way it flies, as the built one is.
export const FOE_FILES = Object.freeze({ gromflomite: '/games/meshy/gromflomite.glb' });
let figure = null; // (its parse, the page's: the crossing owns only its copy)

export function warmFoes(look, load = () => import('../universe/shared/foes'), loadModel = null) {
  const kind = foeKindOf(look);
  if (!kind) return Promise.resolve();
  const standIn = built ? null : Promise.resolve()
    .then(load)
    .then((m) => {
      if (typeof m?.buildTraffic === 'function') built = m.buildTraffic;
    })
    .catch(() => {}); // the rest of the crossing can still fly
  const tie = kind === 'tie' && !fighter && loadModel
    ? Promise.resolve().then(() => loadModel(imperialHull(kind).url))
        .then((gltf) => { if (gltf?.scene) fighter = gltf.scene; })
        .catch(() => {}) // keep the stand-in
    : null;
  const grom = FOE_FILES[kind] && !figure && loadModel
    ? Promise.resolve().then(() => loadModel(FOE_FILES[kind]))
        .then((gltf) => { if (gltf?.scene) figure = gltf.scene; })
        .catch(() => {}) // (the built one, only where the file can't be had)
    : null;
  return Promise.all([standIn, tie, grom]);
}

function makeFoe(kind) {
  if (fighter && kind === 'tie') {
    const copy = copyShip(fighter, { kind });
    if (copy) {
      const k = 1 / copy.length;
      copy.root.scale.setScalar(k);
      copy.root.position.copy(copy.centre).multiplyScalar(-k);
      return { group: copy.root, update() {}, dispose: copy.dispose };
    }
  }
  if (figure && FOE_FILES[kind]) {
    // (its copy, with bones of its own: shipCopy.js's ownBones; upright in its file, laid head-first along +z as it flies)
    const copy = copyShip(figure);
    if (copy) {
      const lying = new THREE.Group();
      copy.root.rotation.x = Math.PI / 2;
      copy.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(copy.root);
      const size = box.getSize(new THREE.Vector3());
      const k = 1 / Math.max(size.x, size.y, size.z, 1e-6);
      lying.add(copy.root);
      lying.scale.setScalar(k);
      copy.root.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-1);
      return { group: lying, update() {}, dispose: copy.dispose, file: FOE_FILES[kind] };
    }
  }
  return built?.(kind);
}

// a foe's copy for each shooter: a skinned one with bones of its own (a plain clone would draw on the first's)
const foeCopy = (group) => {
  let skinned = false;
  group.traverse((o) => (skinned ||= Boolean(o.isSkinnedMesh)));
  return skinned ? cloneSkinned(group) : group.clone(true);
};

// light added to what’s there: premultiplied colour, its alpha the canvas’s cover
const added = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};
// (a sprite’s: its colour times its alpha, added)
const addedSprite = { ...added, blendSrc: THREE.SrcAlphaFactor };
// (the Rift’s plasma, laid over what’s there: its thin edges shade the flume’s light behind them)
const laid = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};
const ORDER = 1.45; // (over the traffic, 1.4; the streaks, 1; under the flash, 2)
const BOLTS = 20;
const SPARKS = 96;
const FLASHES = 14;
// each kind of shooter’s bolt: its length, its core’s and glow’s half widths
// (ride units), and how they grow with how far off it is, so a turbolaser 200
// off still reads; the TIEs’ cannons and the Gromflomites’ blasters shorter
export const BOLT_LOOK = Object.freeze({
  destroyer: Object.freeze({ len: 3.4, core: 0.055, glow: 0.24 }),
  tie: Object.freeze({ len: 1.7, core: 0.035, glow: 0.15 }),
  gromflomite: Object.freeze({ len: 1.25, core: 0.032, glow: 0.13 }),
});
const GROW = 1 / 9;
// each side’s deflector: its colour (linear, over 1 for the glow) and whether it’s the Rift’s flowing plasma
export const SHIELD_LOOK = Object.freeze({
  starwars: Object.freeze({ colour: Object.freeze([0.45, 0.85, 1.7]), toon: 0 }),
  rickmorty: Object.freeze({ colour: Object.freeze([0.62, 1.25, 0.3]), toon: 1 }),
});
// the ring closing on the ship as a bolt comes in: how far out it starts (of the shield’s size)
const RING_FROM = 2.6;

// A bolt, a capsule of light on the screen: the mesh is a quad (x across,
// y −1 tail … 1 head), stood on the bolt’s two ends as the camera sees
// them, each end’s width its own world width at its own depth; an end behind
// the lens brought up to it, both and it’s not drawn. Its position is put
// out already divided (w 1), so what it hands on runs straight across the
// screen, and the fragment finds how far it is from the bolt’s line.
const BOLT_VERT = /* glsl */ `
uniform float uWidth;
varying vec2 vP;
varying vec2 vA;
varying vec2 vB;
varying float vWa;
varying float vWb;
void main() {
  vec3 a = (modelViewMatrix * vec4(0.0, 0.5, 0.0, 1.0)).xyz;
  vec3 b = (modelViewMatrix * vec4(0.0, -0.5, 0.0, 1.0)).xyz;
  const float NEARZ = -0.12;
  if (a.z > NEARZ && b.z > NEARZ) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  if (a.z > NEARZ) a = mix(b, a, (b.z - NEARZ) / (b.z - a.z));
  if (b.z > NEARZ) b = mix(a, b, (a.z - NEARZ) / (a.z - b.z));
  vec4 ca = projectionMatrix * vec4(a, 1.0);
  vec4 cb = projectionMatrix * vec4(b, 1.0);
  float asp = projectionMatrix[1][1] / projectionMatrix[0][0];
  vec2 sa = ca.xy / ca.w * vec2(asp, 1.0);
  vec2 sb = cb.xy / cb.w * vec2(asp, 1.0);
  float wa = uWidth * projectionMatrix[1][1] / ca.w;
  float wb = uWidth * projectionMatrix[1][1] / cb.w;
  vec2 d = sa - sb;
  float l = length(d);
  vec2 dir = l > 1e-5 ? d / l : vec2(0.0, 1.0);
  vec2 n = vec2(-dir.y, dir.x);
  bool head = position.y > 0.0;
  float w = head ? wa : wb;
  vec2 s = (head ? sa : sb) + n * position.x * w + dir * sign(position.y) * w;
  vec4 c = head ? ca : cb;
  vP = s;
  vA = sa;
  vB = sb;
  vWa = wa;
  vWb = wb;
  gl_Position = vec4(s.x / asp, s.y, c.z / c.w, 1.0);
}
`;
const BOLT_FRAG = /* glsl */ `
uniform vec3 uColour;
uniform float uAlpha;
uniform float uHot;
varying vec2 vP;
varying vec2 vA;
varying vec2 vB;
varying float vWa;
varying float vWb;
void main() {
  vec2 ab = vA - vB;
  float t = clamp(dot(vP - vB, ab) / max(dot(ab, ab), 1e-10), 0.0, 1.0);
  float w = max(mix(vWb, vWa, t), 1e-6);
  float d = length(vP - (vB + ab * t)) / w;
  float glow = exp(-d * d * 2.6);
  float core = smoothstep(0.42, 0.12, d) * uHot;
  float along = mix(0.3, 1.0, t * t);
  vec3 c = mix(uColour, vec3(1.0), core);
  float a = (glow * (1.0 - 0.6 * uHot) + core) * along * uAlpha;
  gl_FragColor = vec4(c * a, min(a, 1.0));
}
`;

const SHIELD_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  vP = normalize(position);
  gl_Position = projectionMatrix * mv;
}
`;
// the deflector: a rim of light round the ship as it’s raised, a lattice of
// hexagons over it, a pulse out from the side a bolt is coming from as it’s
// raised, and where a bolt meets it a bright spot and a ripple running out
// over it; the Rift’s is plasma instead of a lattice: currents of the portal’s
// lime flowing over the shell, bright threads where they fold, hot at the rim
const SHIELD_FRAG = /* glsl */ `
uniform vec3 uColour;
uniform float uUp;
uniform float uHit;
uniform vec3 uAt;
uniform float uHitAge;
uniform vec3 uFrom;
uniform float uRaiseAge;
uniform float uTime;
uniform float uToon;
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
float hexEdge(vec2 p) {
  const vec2 s = vec2(1.0, 1.7320508);
  vec4 hc = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
  vec4 h = vec4(p - hc.xy * s, p - (hc.zw + 0.5) * s);
  vec2 q = abs(dot(h.xy, h.xy) < dot(h.zw, h.zw) ? h.xy : h.zw);
  return 0.5 - max(dot(q, s * 0.5), q.x);
}
float lattice(vec3 p) {
  vec3 w = pow(abs(p), vec3(4.0));
  w /= w.x + w.y + w.z;
  float e = w.x * hexEdge(p.yz * 4.0) + w.y * hexEdge(p.zx * 4.0) + w.z * hexEdge(p.xy * 4.0);
  return smoothstep(0.07, 0.0, e);
}
float sHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float sNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(sHash(i), sHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(sHash(i + vec3(0.0, 1.0, 0.0)), sHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(sHash(i + vec3(0.0, 0.0, 1.0)), sHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(sHash(i + vec3(0.0, 1.0, 1.0)), sHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z);
}
void main() {
  float facing = abs(dot(vN, vV));
  float rim = pow(1.0 - facing, 2.2);
  float ripple = 0.8 + 0.2 * sin(dot(vP, vec3(13.0, 17.0, 11.0)) - uTime * 9.0);
  float hex = lattice(vP) * (0.35 + 0.65 * rim);
  // a bolt met it: a spot where, a ring running out from it over the shield
  float ang = acos(clamp(dot(vP, uAt), -1.0, 1.0));
  float spot = pow(max(dot(vP, uAt), 0.0), 10.0);
  float wave = exp(-pow((ang - uHitAge * 6.0) / 0.22, 2.0)) * clamp(1.0 - uHitAge / 0.55, 0.0, 1.0);
  // raised: a pulse out from the side the bolt is coming from
  float rang = acos(clamp(dot(vP, uFrom), -1.0, 1.0));
  float pulse = exp(-pow((rang - uRaiseAge * 9.0) / 0.35, 2.0)) * clamp(1.0 - uRaiseAge / 0.35, 0.0, 1.0);
  float a = (rim * ripple * (0.2 + 0.8 * uUp) + hex * uUp * 0.75) * step(0.001, uUp + uHit)
    + spot * (uHit * 1.5 + uUp * 0.25) + rim * uHit * 0.5 + wave * (0.4 + uHit) * 0.9 + pulse * 0.8;
  a = clamp(a, 0.0, 1.0);
  vec3 c = uColour * (1.0 + 0.6 * (spot * uHit + pulse));
  if (uToon > 0.5) {
    // the Rift’s: the plasma’s currents going over the shell, folded by their own flow, bright threads
    // where they fold; thin face on and gathered to a hot rim; all of it brighter where a bolt meets it
    float on = step(0.001, uUp + uHit);
    vec3 fp = vP * 3.2 + vec3(0.0, uTime * 0.9, uTime * 0.35);
    float n = sNoise(fp + sNoise(fp * 2.1 - uTime * 0.6) * 1.4);
    float thread = pow(1.0 - abs(2.0 * n - 1.0), 6.0);
    float heat = clamp(rim * 0.7 + (spot * uHit + pulse + wave) * 0.9 + thread * 0.45, 0.0, 1.0);
    vec3 pc = mix(uColour * (0.55 + 0.6 * n), vec3(0.95, 1.25, 0.55), heat) * (1.0 + 0.7 * thread * rim);
    float pa = (rim * ripple * (0.25 + 0.75 * uUp) + (0.1 + 0.5 * thread) * uUp * (0.35 + 0.65 * n)) * on
      + spot * (uHit * 1.4 + uUp * 0.25) + rim * uHit * 0.5 + wave * (0.4 + uHit) * 0.9 + pulse * 0.8;
    gl_FragColor = vec4(pc, clamp(pa, 0.0, 0.92));
    return;
  }
  gl_FragColor = vec4(c * a, a);
}
`;

// a soft luminous radial halo ring, for the deflector cue closing on the ship (replaces harsh 2px wireframe RingGeometry)
function ringPicture(n = 128) {
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (x + 0.5) / n * 2 - 1;
      const dy = (y + 0.5) / n * 2 - 1;
      const r = Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx);
      // feathered glowing energy band around r = 0.84 with gentle 4-quadrant deflector arc modulation
      const band = Math.exp(-(((r - 0.84) / 0.055) ** 2)) + 0.32 * Math.exp(-(((r - 0.84) / 0.14) ** 2));
      const arc = 0.58 + 0.42 * Math.pow(0.5 + 0.5 * Math.cos(a * 4), 0.7);
      const edge = r < 0.99 ? 1 : 0;
      const alpha = Math.min(1, band * arc * edge);
      data.set([255, 255, 255, Math.round(alpha * 255)], (y * n + x) * 4);
    }
  }
  const t = new THREE.DataTexture(data, n, n);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// a soft round dot, for the sparks and the films’ flashes and fireballs
function dotPicture() {
  const n = 32;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const r = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2);
      data.set([255, 255, 255, Math.round(Math.max(0, 1 - r) ** 1.8 * 255)], (y * n + x) * 4);
    }
  }
  const t = new THREE.DataTexture(data, n, n);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// The Rift’s pop, where a bolt turned back lands: a burst of the plasma, a
// lumpy star of it white-hot at its heart and thinning to nothing at its
// points, in a short fall of its own light. Near white, so the sprite’s
// colour is the plasma’s (POP).
const POP = new THREE.Color(0.72, 1.35, 0.3);
export function popPicture(n = 128) {
  const data = new Uint8Array(n * n * 4);
  const mix = (a, b, k) => a + (b - a) * k;
  const step = (a, b, x) => {
    const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (x + 0.5) / n - 0.5;
      const dy = (y + 0.5) / n - 0.5;
      const a = Math.atan2(dy, dx);
      const far = Math.hypot(dx, dy);
      const edge = 0.33 + 0.08 * Math.cos(a * 7) + 0.03 * Math.cos(a * 13 + 1);
      const r = far / edge;
      const pale = step(0.2, 0.62, r);
      const thin = step(0.6, 1, r);
      const c = [mix(mix(255, 232, pale), 118, thin), mix(mix(255, 255, pale), 205, thin), mix(mix(238, 180, pale), 92, thin)];
      const body = 1 - step(0.7, 1, r);
      const halo = 0.3 * Math.exp(-Math.max(r - 0.85, 0) / 0.22);
      const alpha = Math.max(body, halo) * (1 - step(0.4, 0.5, far));
      data.set([...c.map(Math.round), Math.round(alpha * 255)], (y * n + x) * 4);
    }
  }
  const t = new THREE.DataTexture(data, n, n);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const UP = new THREE.Vector3(0, 1, 0);
const v3 = new THREE.Vector3();

export function crossingBolts(look, { make = makeFoe, rand = Math.random } = {}) {
  const fire = FIRE[look];
  if (!fire) return null;
  const toon = sideOf(look) === 'rickmorty';
  // the foes: built if their builder is here (else none: the Rift has no fire then, the gates the Star Destroyer’s alone)
  const kind = foeKindOf(look);
  let model = null;
  if (kind && typeof make === 'function') {
    try {
      model = make(kind) ?? null;
    } catch (err) {
      if (import.meta.env.DEV) console.warn('[hyperspace] the foes would not build', kind, err);
    }
  }
  if (!fire.shooter && !model) return null;
  const foes = model ? foesOf(look, rand) : [];
  const shooters = shootersOf(look, foes, rand);
  if (!shooters.length) {
    model?.dispose();
    return null;
  }
  const foeShooters = shooters.filter((sh) => sh.foe);
  const colour = new THREE.Color(...fire.colour);
  const shieldLook = SHIELD_LOOK[toon ? 'rickmorty' : 'starwars'];

  const holder = new THREE.Object3D();
  const own = [];
  const keep = (x) => (own.push(x), x);

  // the bolts: a coloured glow and a white-hot core, the same quad, stood on the bolt’s ends
  const quad = keep(new THREE.PlaneGeometry(2, 2, 1, 1));
  const boltMaterial = (hot) =>
    keep(
      new THREE.ShaderMaterial({
        vertexShader: BOLT_VERT,
        fragmentShader: BOLT_FRAG,
        uniforms: { uWidth: { value: 0.1 }, uColour: { value: colour.clone() }, uAlpha: { value: 1 }, uHot: { value: hot } },
        toneMapped: false,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        ...added,
      }),
    );
  const bolts = [];
  for (let i = 0; i < BOLTS; i++) {
    const g = new THREE.Object3D();
    const glow = new THREE.Mesh(quad, boltMaterial(0));
    const core = new THREE.Mesh(quad, boltMaterial(1));
    for (const m of [glow, core]) {
      m.renderOrder = ORDER;
      m.frustumCulled = false;
    }
    g.add(glow, core);
    g.scale.setScalar(1e-4); // (unseen till fired)
    holder.add(g);
    bolts.push({ g, core, glow });
  }
  // a bolt from `at` (its head) back along `dir`, `far` off the camera; `k` its length, `alpha` how bright
  const placeBolt = (b, at, dir, far, by, { k = 1, alpha = 1 } = {}) => {
    const size = BOLT_LOOK[by] ?? BOLT_LOOK.destroyer;
    const grow = Math.max(1, far * GROW);
    const len = Math.max(size.len, far * 0.05) * k;
    b.g.position.set(at[0] - (dir[0] * len) / 2, at[1] - (dir[1] * len) / 2, at[2] - (dir[2] * len) / 2);
    b.g.quaternion.setFromUnitVectors(UP, v3.set(...dir));
    b.g.scale.set(1, len, 1);
    b.glow.material.uniforms.uWidth.value = size.glow * grow;
    b.core.material.uniforms.uWidth.value = size.core * grow;
    b.glow.material.uniforms.uAlpha.value = 0.85 * alpha;
    b.core.material.uniforms.uAlpha.value = alpha;
    b.g.visible = true;
  };
  const kindOf = (sh) => (sh?.foe ? sh.ship.kind : (fire.shooter ?? 'destroyer'));

  // the deflector
  const shieldU = {
    uColour: { value: new THREE.Color(...shieldLook.colour) },
    uUp: { value: 0 },
    uHit: { value: 0 },
    uAt: { value: new THREE.Vector3(0, 0, 1) },
    uHitAge: { value: 9 },
    uFrom: { value: new THREE.Vector3(0, 0, -1) },
    uRaiseAge: { value: 9 },
    uTime: { value: 0 },
    uToon: { value: shieldLook.toon },
  };
  const shield = new THREE.Mesh(
    keep(new THREE.SphereGeometry(1, 40, 20)),
    keep(new THREE.ShaderMaterial({ vertexShader: SHIELD_VERT, fragmentShader: SHIELD_FRAG, uniforms: shieldU, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, ...(toon ? laid : added) })),
  );
  shield.renderOrder = ORDER + 0.02;
  shield.frustumCulled = false;
  shield.scale.setScalar(1e-4);
  holder.add(shield);

  // the ring closing on the ship as a bolt comes in (soft glowing deflector energy halo, not a sharp wireframe)
  const ringTex = keep(ringPicture());
  const ringMat = keep(new THREE.MeshBasicMaterial({ map: ringTex, color: colour.clone(), transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false, fog: false, side: THREE.DoubleSide, ...addedSprite }));
  const ring = new THREE.Mesh(keep(new THREE.RingGeometry(0.62, 1.05, 64)), ringMat);
  ring.renderOrder = ORDER + 0.03;
  ring.frustumCulled = false;
  ring.scale.setScalar(1e-4);
  holder.add(ring);
  const ringColour = new THREE.Color();
  const WHITE = new THREE.Color(1.4, 1.4, 1.4);
  const RING_READY = new THREE.Color(1.08, 1.2, 1.42);

  // the sparks: a splash on the shields, a burst where a bolt turned back lands
  const sparkAt = new Float32Array(SPARKS * 3);
  const sparkLit = new Float32Array(SPARKS * 3);
  const sparkGeo = keep(new THREE.BufferGeometry());
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkAt, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkLit, 3));
  const dot = keep(dotPicture());
  const pop = toon ? keep(popPicture()) : null;
  // (a few pixels across wherever they are: a burst on a Star Destroyer 150 off reads as one by the ship)
  const sparkMat = keep(new THREE.PointsMaterial({ map: dot, size: 7, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, fog: false, ...addedSprite }));
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.renderOrder = ORDER + 0.04;
  sparks.frustumCulled = false;
  holder.add(sparks);
  const flying = []; // { p, v, born, life, k, c }
  const burst = (at, n, speed, s, k = 1, c = colour) => {
    for (let i = 0; i < n; i++) {
      if (flying.length >= SPARKS) flying.shift();
      const a = rand() * Math.PI * 2;
      const z = rand() * 2 - 1;
      const r = Math.sqrt(1 - z * z);
      const sp = speed * (0.4 + rand() * 0.8);
      flying.push({ p: [...at], v: [Math.cos(a) * r * sp, Math.sin(a) * r * sp, z * sp], born: s, life: 0.35 + rand() * 0.4, k, c });
    }
  };
  const FIREBALL = new THREE.Color(1.6, 0.75, 0.3);

  // the flashes: a muzzle’s as a bolt is fired, a fireball or the Rift’s pop where one lands
  const flashes = [];
  for (let i = 0; i < FLASHES; i++) {
    const big = toon && i >= FLASHES / 2; // (half the pool the Rift’s pops, laid on; the rest light, added)
    const m = keep(new THREE.SpriteMaterial({ map: big ? pop : dot, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false, fog: false, ...(big ? laid : addedSprite) }));
    const sp = new THREE.Sprite(m);
    sp.renderOrder = ORDER + (big ? 0.01 : 0.05);
    sp.frustumCulled = false;
    sp.scale.setScalar(1e-4);
    holder.add(sp);
    flashes.push({ sp, m, pop: big, born: -Infinity, life: 0, size: 0, grow: 1, c: new THREE.Color(), at: [0, 0, 0], follow: null });
  }
  // a flash at `at` (or following `follow(s)` → [x, y, z]), `size` across, over `life` s, growing by `grow`
  const flashAt = (at, s, { size, life, c = colour, grow = 1.6, pop: asPop = false, follow = null }) => {
    const pool = flashes.filter((f) => f.pop === (asPop && toon));
    const f = pool.find((x) => s - x.born > x.life) ?? pool.reduce((a, b) => (a.born < b.born ? a : b));
    Object.assign(f, { born: s, life, size, grow, follow, at: [...at] });
    f.c.copy(c);
  };

  // the foes: one built, a copy for each, see-through from the start so they draw over the picture
  const foeSets = [];
  if (model) {
    model.group.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        m.transparent = true;
        if (m.blending === THREE.NormalBlending && m.opacity >= 1) m.depthWrite = true;
        m.fog = false;
      }
      o.renderOrder = 1.42;
      o.frustumCulled = false;
    });
    foeShooters.forEach((sh) => {
      const turn = new THREE.Object3D();
      turn.add(foeCopy(model.group));
      const h = new THREE.Object3D();
      h.rotation.order = 'ZYX';
      h.add(turn);
      h.scale.setScalar(1e-4);
      holder.add(h);
      foeSets.push({ h, turn, foe: sh.ship, sh });
    });
  }

  const guard = createGuard();
  const settled = new Map(); // shot id → { how: 'turned' | 'hit', at, back: { from, to? } }
  const struck = new Map(); // `${by}:${round}` → when it was struck
  const fired = new Set(); // (the shots and strays whose muzzle has flashed)
  let hitAt = -Infinity; // (the last bolt let through: the shields flare and the view shakes)
  let metAt = -Infinity; // (the last bolt to meet the shield, turned or not: where, and how bright)
  let metDir = [0, 0, 1];
  let metK = 0;
  let raisedAt = -Infinity;
  let raisedFrom = [0, 0, -1];
  let stopAt = Infinity;
  let last = { s: -1, target: null };
  let turned = 0;
  let hit = 0;
  let streak = 0; // (bolts turned in a row)
  let lastHow = null;
  let lastAt = -Infinity;
  let shake = 0;
  let pending = []; // (the bolts that met the ship since takeEvents was last asked)

  const roundOf = (sh, s) => (sh.every > 0 ? Math.floor(Math.max(0, s - sh.ship.at) / sh.every) : 0);
  // the shots on their way at the ship now, nearest to it first (none settled)
  const coming = (s, target) =>
    target && s >= 0
      ? shotsBy(look, shooters, s)
          .filter((sh) => sh.launch <= stopAt && !settled.has(sh.id) && s < sh.arrive)
          .sort((a, b) => a.arrive - b.arrive)
      : [];

  return {
    holder,
    pictures: () => {
      const out = [dot, ringTex, ...(pop ? [pop] : [])];
      model?.group.traverse((o) => {
        for (const m of [].concat(o.material ?? [])) for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (m?.[k]?.isTexture) out.push(m[k]);
      });
      return out;
    },
    // a press: the deflector raised, while there’s something to raise it for
    press(s = last.s) {
      if (!(s >= 0) || !last.target || !promptAt(look, shooters, s)) return false;
      const up = guard.press(s);
      if (up) {
        raisedAt = s;
        const next = coming(s, last.target)[0];
        const d = next ? boltAt(next, s, last.target.at)?.dir : null;
        raisedFrom = d ? d.map((v) => -v) : [0, 0, -1];
      }
      return up;
    },
    // the way the nearest bolt at the ship is coming (a unit vector), or null
    incoming() {
      const next = coming(last.s, last.target)[0];
      return next ? (boltAt(next, last.s, last.target.at)?.dir ?? null) : null;
    },
    takeEvents() {
      const out = pending;
      pending = [];
      return out;
    },
    // On the rendered clock: finish the first wave even on a warm load, and any
    // repeat the pilot can already see. A shipless crossing has nothing to parry.
    get holding() {
      if (!foeShooters.length || !last.target || stopAt !== Infinity) return false;
      const { every, waveEnd } = foeShooters[0];
      const phase = last.s % every;
      return phase < waveEnd && (last.s < every || phase >= foeShooters[0].ship.at);
    },
    get state() {
      return { prompt: last.target && last.s < stopAt ? promptAt(look, shooters, last.s) : null, turned, hit, streak, last: lastHow, lastAt, s: last.s };
    },
    get shake() {
      return shake;
    },
    update(s, { target = null, firing = true } = {}) {
      last = { s, target };
      if (!firing && stopAt === Infinity) stopAt = s;
      shieldU.uTime.value = Math.max(0, s);
      model?.update(Math.max(0, s));
      // the foes on their passes, banking into their weave, and one struck tumbling away
      for (const set of foeSets) {
        const shooter = set.sh;
        const round = roundOf(shooter, s);
        const starts = shooter.ship.at + round * shooter.every;
        const p = starts < stopAt ? shooterAt(shooter, s) : null;
        const when = p ? struck.get(`${shooter.by}:${round}`) : undefined;
        const tumble = when === undefined ? 0 : (s - when) / TUMBLE;
        if (!p || tumble >= 1) {
          set.h.visible = false;
          continue;
        }
        set.h.visible = true;
        const k = tumble > 0 ? ease(tumble) : 0;
        const bank = set.foe.kind === 'tie' ? foeBank(set.foe, p.u) : 0;
        set.h.position.set(p.x + Math.sign(p.x) * k * 4, p.y - k * 2.5, p.z);
        set.h.rotation.set(k * 9, k * 5, set.foe.roll + bank + 0.25 * Math.sin(s * 3.1 + shooter.by));
        set.h.scale.setScalar(set.foe.len * Math.max(1e-4, p.fade * (1 - k * 0.6)));
      }

      // the bolts: on their way, or done and settled (turned back, or splashed)
      let n = 0;
      const shots = s >= 0 && target ? shotsBy(look, shooters, s).filter((sh) => sh.launch <= stopAt) : [];
      for (const sh of shots) {
        const by = shooters[sh.by];
        if (!fired.has(sh.id) && s - sh.launch < 0.15) {
          fired.add(sh.id);
          flashAt(sh.from, sh.launch, { size: (BOLT_LOOK[kindOf(by)]?.glow ?? 0.2) * 9 * Math.max(1, -sh.from[2] * GROW), life: 0.16, grow: 1.3 });
        }
        if (s >= sh.arrive && !settled.has(sh.id)) {
          // (where it meets the shield: on the side it came from)
          const d = boltAt(sh, sh.arrive - 1e-4, target.at)?.dir ?? [0, 0, 1];
          const r = Math.max(...target.half) * 1.1;
          const at = target.at.map((v, j) => v - d[j] * r);
          if (guard.turns(sh.arrive)) {
            settled.set(sh.id, { how: 'turned', at: sh.arrive, from: at, by: sh.by, round: sh.round });
            turned += 1;
            streak += 1;
            lastHow = 'turned';
            metK = 0.8;
            burst(at, 12, 2.4, s, 1.4, shieldU.uColour.value);
            flashAt(at, s, { size: r * 2.2, life: 0.22, c: WHITE, grow: 1.8 });
          } else {
            settled.set(sh.id, { how: 'hit', at: sh.arrive });
            hit += 1;
            streak = 0;
            lastHow = 'hit';
            hitAt = s;
            metK = 1;
            burst(at, 18, 1.6, s, 1);
            flashAt(at, s, { size: r * 1.6, life: 0.3, c: colour, grow: 1.4 });
          }
          pending.push({ how: lastHow, dir: d });
          lastAt = s;
          metAt = s;
          metDir = d.map((v) => -v);
        }
        const done = settled.get(sh.id);
        if (!done) {
          const b = boltAt(sh, s, target.at);
          if (b && n < BOLTS) placeBolt(bolts[n++], b.at, b.dir, -b.at[2], kindOf(by), { k: Math.min(1, 0.4 + b.k * 3) });
          continue;
        }
        if (done.how !== 'turned') continue;
        // turned back: at whoever fired it, where it is now, and what it does there
        const k = (s - done.at) / BACK;
        if (k >= 1) {
          if (!done.landed) {
            done.landed = true;
            const p = shooterAt(shooters[done.by], s);
            if (p) {
              const at = [p.x, p.y, p.z];
              const far = Math.max(1, -p.z * GROW);
              if (by?.foe) {
                struck.set(`${done.by}:${done.round}`, s);
                burst(at, 22, 3.5, s, 1.6, toon ? colour : FIREBALL);
                if (toon) flashAt(at, s, { size: 1.8 * far, life: 0.45, c: POP, pop: true, grow: 1.5, follow: () => shooterAt(shooters[done.by], last.s) });
                else {
                  flashAt(at, s, { size: 1.4 * far, life: 0.18, c: WHITE, grow: 2 });
                  flashAt(at, s, { size: 2.4 * far, life: 0.6, c: FIREBALL, grow: 1.8, follow: () => shooterAt(shooters[done.by], last.s) });
                }
              } else {
                // (a burst on the Star Destroyer’s hull, and another just after along it)
                burst(at, 18, 9, s, 1.6, FIREBALL);
                flashAt(at, s, { size: 7 * far, life: 0.5, c: FIREBALL, grow: 1.6 });
                flashAt([at[0] + 3, at[1] - 1, at[2] + 4], s + 0.12, { size: 4.5 * far, life: 0.45, c: FIREBALL, grow: 1.7 });
              }
            }
          }
          continue;
        }
        const p = shooterAt(shooters[done.by], s) ?? { x: done.from[0] * 3, y: done.from[1] * 3 + 6, z: -60 };
        const to = [p.x, p.y, p.z];
        const d = to.map((v, j) => v - done.from[j]);
        const len = Math.hypot(...d) || 1;
        const at = done.from.map((v, j) => v + d[j] * k);
        if (n < BOLTS) placeBolt(bolts[n++], at, d.map((v) => v / len), -at[2], kindOf(by), { alpha: 1.35 });
      }
      // the strays: fired wide and on past the camera, turned by nothing
      const strays = s >= 0 && target ? straysBy(look, shooters, s).filter((st) => st.launch <= stopAt) : [];
      for (const st of strays) {
        const by = shooters[st.by];
        if (!fired.has(st.id) && s - st.launch < 0.15) {
          fired.add(st.id);
          flashAt(st.from, st.launch, { size: (BOLT_LOOK[kindOf(by)]?.glow ?? 0.2) * 8 * Math.max(1, -st.from[2] * GROW), life: 0.14, grow: 1.3 });
        }
        const b = strayAt(st, s, target.at);
        if (b && n < BOLTS) placeBolt(bolts[n++], b.at, b.dir, Math.max(0.5, -b.at[2]), kindOf(by));
      }
      for (let i = n; i < BOLTS; i++) bolts[i].g.visible = false;

      // the deflector round the ship, raised or struck
      const up = target ? guard.up(s) : 0;
      const met = metK * clamp(1 - (s - metAt) / 0.5);
      shake = clamp(1 - (s - hitAt) / 0.3);
      shieldU.uUp.value = up;
      shieldU.uHit.value = met;
      shieldU.uAt.value.set(...metDir);
      shieldU.uHitAge.value = s - metAt;
      shieldU.uFrom.value.set(...raisedFrom);
      shieldU.uRaiseAge.value = s - raisedAt;
      shield.visible = Boolean(target) && up + met + clamp(1 - (s - metAt) / 0.55) > 0;
      if (target) {
        const [hx, hy] = target.half;
        // (swelling up from a little under its size as it’s raised)
        const pulse = 0.82 + 0.18 * ease(clamp((s - raisedAt) / 0.12));
        shield.position.set(...target.at);
        shield.scale.set(hx * 1.25 * pulse, Math.max(hy, hx * 0.45) * 1.35 * pulse, hx * 1.25 * pulse);
      }

      // the ring closing on the ship: from far out as the next bolt is fired, to the shield as it lands; white once a press would turn it
      const next = s < stopAt ? coming(s, target)[0] : null;
      if (next && target) {
        // (closed onto the shield as the press’s window opens, and held there through it)
        const k = clamp((s - next.launch) / Math.max(0.05, next.arrive - next.launch - GUARD.up));
        const now = next.arrive - s <= GUARD.up;
        const r = Math.max(target.half[0] * 1.25, 0.08);
        ring.position.set(...target.at);
        ring.lookAt(0, 0, 0);
        ring.scale.setScalar(r * (1 + (RING_FROM - 1) * (1 - ease(k))));
        ringColour.copy(toon ? shieldU.uColour.value : colour).lerp(RING_READY, now ? 1 : 0.12);
        ringMat.color.copy(ringColour);
        ringMat.opacity = (now ? 0.52 : 0.14 + 0.22 * k) * (up > 0 ? 0.25 : 1);
        ring.visible = true;
      } else {
        ringMat.opacity = 0;
        ring.visible = false;
      }

      // the flashes, swelling and fading
      for (const f of flashes) {
        const age = s - f.born;
        if (age < 0 || age > f.life) {
          f.sp.visible = false;
          continue;
        }
        const k = age / f.life;
        const at = f.follow?.() ?? null;
        if (at) f.at = Array.isArray(at) ? at : [at.x, at.y, at.z];
        f.sp.position.set(...f.at);
        f.sp.scale.setScalar(f.size * (1 + (f.grow - 1) * ease(k)));
        f.m.color.copy(f.c);
        f.m.opacity = f.pop ? (k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25) : (1 - k) ** 1.5;
        f.m.rotation = f.pop ? k * 0.6 : 0;
        f.sp.visible = true;
      }

      // the sparks, flying out and fading
      let live = 0;
      for (let i = 0; i < flying.length; i++) {
        const f = flying[i];
        const age = s - f.born;
        if (age < 0 || age > f.life) continue;
        const fade = (1 - age / f.life) * f.k;
        sparkAt.set([f.p[0] + f.v[0] * age, f.p[1] + f.v[1] * age, f.p[2] + f.v[2] * age], live * 3);
        sparkLit.set([f.c.r * fade + fade * 0.4, f.c.g * fade + fade * 0.4, f.c.b * fade + fade * 0.4], live * 3);
        live += 1;
      }
      sparkGeo.setDrawRange(0, live);
      sparkGeo.attributes.position.needsUpdate = true;
      sparkGeo.attributes.color.needsUpdate = true;
      sparks.visible = live > 0;
    },
    dispose() {
      holder.removeFromParent();
      for (const x of own) x.dispose();
      model?.dispose();
    },
  };
}
