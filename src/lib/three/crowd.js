// A crowd of the site's Meshy people (folk.js's bodies), everyone of a body
// one draw however many there are: their dances baked once into a texture
// of bone matrices, every frame of every clip, and each copy skinned on the
// GPU from the frame it's at. A copy has its own clip, its own place in it,
// its own clothes and its own things in its hands; nobody in a crowd has a
// skeleton or a mixer of their own. Far off (past `near` metres from the
// eye), a body's copy is its far model (scripts/meshy-people.mjs's `lo`: a
// quarter of the triangles on the same skeleton), the same texture of bones
// for both.
//
// The clothes, per copy: `shirt` and `legs` dye a body's white cloth as
// folk.js's outfit does (above and below the waist); `cloth` recolours its
// strong colours (a saree's silk, a blouse, a hem's band) to a colour of its
// own, keeping their shading and leaving skin and gold as they are; `paint`
// 'tiger' paints the whole body orange in black stripes (puli vesham); `tone`
// ([r, g, b], near 1) shifts an undyed copy's whole colour, so two of one
// body are not one picture (a station's crowd).
//
//   createCrowd({ people, clips, props, near, reach, fps, lo, bodies }) → { group, ready: Promise<boolean>,
//     update(t, eye), dispose }
//   reach: metres a body with no far cut is drawn out to (Infinity, unless a level sheds; cutOf)
//   bodies: { [id]: { url, lo?, h } }, bodies of the caller's own beside folk.js's (a station's crowd,
//     universe/places/crowdFolk.js): a person whose `body` is one is baked from its row, its far cut
//     its `lo` (else its `.lo.glb`)
//   people: [{ body (folk.js FOLK's), x, y, z, face, scale?, clip, rate?,
//     phase?, shirt?, legs?, cloth?, paint?, hold?: [{ prop, bone, at?, turn?,
//     upright?, sway?, spin? }] }], live: changed by the caller between
//     updates (a place, a clip by name) and read on each one. A copy whose
//     clip its body hasn't got stands in its first.
//   clips: every clip name anyone may be given (each body bakes those its
//     people start in and these), or { body: [name …] }, by the body
//   props: { name: { geometry, material } }, each one draw; a hold puts one
//     on a bone (Meshy's names: 'RightHand', 'Hips', 'Spine02' …), `at` and
//     `turn` its place and turn from the bone, `upright` held standing up
//     whatever the bone does, `sway` and `spin` its swing side to side and
//     about itself (radians)
//   update(t, eye): t, seconds, every clip's clock; eye: a Vector3 (the
//     camera), which copies are near (else where it was as the crowd was
//     last drawn)
//   A copy given a new clip (or a new phase) eases into it over FADE
//   seconds, both poses skinned and mixed by fadeAt's weight, as a figure
//   with a skeleton cross-fades; one given a new rate keeps its place in
//   the clip (its phase shifted to match), so a stride changing pace
//   doesn't jump. `speed` (m/s along the ground) sets a walk's rate from how
//   far the clip's own stride carries it (strideRate), so the feet keep to
//   the ground; `bones`: bones to keep for boneOf beyond the holds'.
//   boneOf(i, bone, out) → out: where copy i's bone is in the world (a
//   Matrix4, at rest in metres as the holds' are), or null
//
// Pure, for the tests: frameAt(t, frames, fps, rate, phase, out?) → [f0, f1, a] (into `out`, kept by
//   the caller, so a frame makes no garbage);
//   fadeAt(t, t0, d) → 0…1, how far into a new clip (eased; 1 when done or
//   none); strideRate(speed, clipSpeed) → the rate a walk plays at;
//   bonesTexture(data, w, h) (half floats where every number is under HALF_MAX);
//   packRows(m, out, at) (a matrix's top three rows into out at `at`);
//   crowdShader({ vertexShader, fragmentShader }) → the same, skinned and dressed;
//   recolourWeight([r, g, b]) → 0…1, how much of a texel `cloth` takes;
//   layerSpan(lower, upper) → { total, lowerLoops, upperLoops }: how long a
//   layered clip runs so both its parts loop whole in it;
//   closeOf(d2, near, was) → whether a copy `d2` (squared metres) from the eye
//   is drawn near: past `near` by NEAR_BAND either way before it changes from
//   what it `was` (first seen: at `near` itself), so a camera bobbing at the
//   cut doesn't swap someone between the two models every frame
// A clip may be two, `<legs>|<arms>` (LAYER): the legs, the hips and their
// travel from the first, the back, the arms and the head from the second,
// both looped whole over one length (layerSpan), so a walk can carry a
// plate, or a drummer strike his dhol as he goes.

import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MESHY_MASKS } from './animator';
import { faceAhead, forFigure, restOf } from './clipLibrary';
import { BAND, FOLK, SWATCHES } from './folk';
import { loadGltf } from './gltf';

export const FPS = 30;
const ROW = 3; // (texels a bone takes in a frame: its matrix's top three rows)
export const LAYER = '|';

// a layered clip's length: the legs' looped a whole number of times, near
// the arms' own length (at least once), and the arms' a whole number of
// times in that, played a hair faster or slower to fit
export function layerSpan(lower, upper) {
  const lowerLoops = Math.max(1, Math.round(upper / lower));
  const total = lower * lowerLoops;
  const upperLoops = Math.max(1, Math.round(total / upper));
  return { total, lowerLoops, upperLoops };
}
const UPPER = new Set(MESHY_MASKS.upper);
// (the two clips sampled into one, at the bake's frames)
function layered(lower, upper, fps) {
  const { total, upperLoops } = layerSpan(lower.duration, upper.duration);
  const n = Math.max(2, Math.round(total * fps)) + 1;
  const times = Float32Array.from({ length: n }, (_, i) => (i / (n - 1)) * total);
  const bone = (track) => track.name.split('.')[0];
  const sample = (track, at) => {
    const it = track.createInterpolant();
    const size = track.getValueSize();
    const out = new Float32Array(n * size);
    times.forEach((t, i) => out.set(it.evaluate(at(t)), i * size));
    return new track.constructor(track.name, times, out);
  };
  const ld = lower.duration;
  const ud = upper.duration;
  const tracks = [
    // (the hips' travel kept continuous across the legs' loops: each loop starts where the last ended)
    ...lower.tracks.filter((tr) => !UPPER.has(bone(tr))).map((tr) => (tr.name.endsWith('.position') ? travelled(tr, times, ld) : sample(tr, (t) => t % ld))),
    ...upper.tracks.filter((tr) => UPPER.has(bone(tr)) && !tr.name.endsWith('.position')).map((tr) => sample(tr, (t) => ((t / total) * upperLoops * ud) % ud)),
  ];
  return new THREE.AnimationClip(`${lower.name}${LAYER}${upper.name}`, total, tracks);
}
// a position track looped: its offset over a loop carried into the next
function travelled(track, times, d) {
  const it = track.createInterpolant();
  const a = Float32Array.from(it.evaluate(0));
  const b = Float32Array.from(it.evaluate(d));
  const out = new Float32Array(times.length * 3);
  times.forEach((t, i) => {
    const k = Math.floor(t / d + 1e-6);
    const v = it.evaluate(t - k * d);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = v[c] + (c === 1 ? 0 : (b[c] - a[c]) * k);
  });
  return new THREE.VectorKeyframeTrack(track.name, times, out);
}

// where a copy is in its clip at `t`: the frame before, the frame after
// (round the loop) and how far between
export function frameAt(t, frames, fps = FPS, rate = 1, phase = 0, out = [0, 0, 0]) {
  const n = Math.max(1, frames);
  let f = ((t * rate + phase) * fps) % n;
  if (f < 0) f += n;
  const f0 = Math.floor(f);
  out[0] = f0;
  out[1] = (f0 + 1) % n;
  out[2] = f - f0;
  return out;
}

// how far a copy is into a clip it was given at t0, over d seconds, eased
// in and out (smoothstep: proofs/Proofs/CrowdFade.lean): 0 at the switch, 1
// once it's done; 1 with no fade, or with the clock gone back past it (the
// music sought)
export const FADE = 0.35;
export function fadeAt(t, t0, d = FADE) {
  if (!(d > 0) || !(t >= t0)) return 1;
  const x = Math.min(1, (t - t0) / d);
  return x * x * (3 - 2 * x);
}

// a walk's rate from the pace it's walked at and the pace its own stride
// carries it (both m/s): the feet keep to the ground; a clip that goes
// nowhere, or no pace said, plays as made; held between a slow amble and a
// run's (RATE)
export const RATE = [0.4, 2.5];
export function strideRate(speed, clipSpeed) {
  if (!(speed >= 0) || !(clipSpeed > 0.2)) return 1;
  return Math.min(RATE[1], Math.max(RATE[0], speed / clipSpeed));
}

export function packRows(m, out, at) {
  const e = m.elements; // (column-major)
  for (let r = 0; r < 3; r++) {
    out[at + r * 4] = e[r];
    out[at + r * 4 + 1] = e[r + 4];
    out[at + r * 4 + 2] = e[r + 8];
    out[at + r * 4 + 3] = e[r + 12];
  }
}

// a texel's strong colour, to recolour: saturated, not dark, and not the
// warm band skin and gold are in (hue 8° to 58°)
const SAT = [0.3, 0.42];
const DARK = [0.12, 0.22];
const WARM = [8 / 360, 58 / 360];
const ease = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hueOf = ([r, g, b]) => {
  const mx = Math.max(r, g, b);
  const d = mx - Math.min(r, g, b);
  if (d <= 1e-5) return 0;
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return h / 6;
};
export function recolourWeight(rgb) {
  const mx = Math.max(...rgb);
  const sat = (mx - Math.min(...rgb)) / Math.max(mx, 1e-3);
  const h = hueOf(rgb);
  const warm = ease(WARM[0] - 0.02, WARM[0], h) * (1 - ease(WARM[1], WARM[1] + 0.02, h));
  return ease(SAT[0], SAT[1], sat) * ease(DARK[0], DARK[1], mx) * (1 - warm);
}

const f = (n) => n.toFixed(4);
const VERT_PARS = `
uniform sampler2D uBones;
uniform float uTime;
uniform float uFps;
attribute vec4 skinIndex;
attribute vec4 skinWeight;
attribute vec4 aAnim;
attribute vec4 aShirt;
attribute vec4 aLegs;
attribute vec4 aCloth;
attribute vec4 aFrom;
attribute vec4 aFade;
varying vec3 vFolkP;
varying vec4 vShirt;
varying vec4 vLegs;
varying vec4 vCloth;
void crowdRows(float row, float bone, out vec4 a, out vec4 b, out vec4 c) {
  ivec2 at = ivec2(int(bone) * ${ROW}, int(row));
  a = texelFetch(uBones, at, 0);
  b = texelFetch(uBones, at + ivec2(1, 0), 0);
  c = texelFetch(uBones, at + ivec2(2, 0), 0);
}
mat4 crowdBone(float r0, float r1, float k, float bone) {
  vec4 a0; vec4 b0; vec4 c0; vec4 a1; vec4 b1; vec4 c1;
  crowdRows(r0, bone, a0, b0, c0);
  crowdRows(r1, bone, a1, b1, c1);
  vec4 a = mix(a0, a1, k); vec4 b = mix(b0, b1, k); vec4 c = mix(c0, c1, k);
  return mat4(vec4(a.x, b.x, c.x, 0.0), vec4(a.y, b.y, c.y, 0.0), vec4(a.z, b.z, c.z, 0.0), vec4(a.w, b.w, c.w, 1.0));
}
// a copy's skin at its place in a clip (an: first row, frames, phase, rate)
mat4 crowdPose(vec4 an) {
  float f = mod((uTime * an.w + an.z) * uFps, an.y);
  float f0 = floor(f);
  float k = f - f0;
  float r0 = an.x + f0;
  float r1 = an.x + mod(f0 + 1.0, an.y);
  return skinWeight.x * crowdBone(r0, r1, k, skinIndex.x)
    + skinWeight.y * crowdBone(r0, r1, k, skinIndex.y)
    + skinWeight.z * crowdBone(r0, r1, k, skinIndex.z)
    + skinWeight.w * crowdBone(r0, r1, k, skinIndex.w);
}
// (fadeAt's)
float crowdFade(float t, float t0, float d) {
  if (d <= 0.0 || t < t0) return 1.0;
  float x = min(1.0, (t - t0) / d);
  return x * x * (3.0 - 2.0 * x);
}
`;
const SKIN = `
mat4 crowdSkin = crowdPose(aAnim);
// (a copy given a new clip a moment ago: the old one's pose mixed in, fading)
float crowdW = crowdFade(uTime, aFade.x, aFade.y);
if (crowdW < 1.0) crowdSkin = crowdSkin * crowdW + crowdPose(aFrom) * (1.0 - crowdW);
vFolkP = position;
vShirt = aShirt;
vLegs = aLegs;
vCloth = aCloth;
`;
const FRAG_PARS = `
uniform vec3 uFolkBand;
uniform vec2 uFolkSpan;
varying vec3 vFolkP;
varying vec4 vShirt;
varying vec4 vLegs;
varying vec4 vCloth;
float crowdHue(vec3 c) {
  float mx = max(c.r, max(c.g, c.b));
  float d = mx - min(c.r, min(c.g, c.b));
  if (d <= 1e-5) return 0.0;
  float h = mx == c.r ? (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0) : mx == c.g ? (c.b - c.r) / d + 2.0 : (c.r - c.g) / d + 4.0;
  return h / 6.0;
}
`;
const FRAG = `
{
  vec3 own = diffuseColor.rgb;
  float mx = max(own.r, max(own.g, own.b));
  float sat = (mx - min(own.r, min(own.g, own.b))) / max(mx, 1e-3);
  float lum = dot(own, vec3(0.299, 0.587, 0.114));
  float y = vFolkP.y;
  float span = uFolkBand.z - uFolkBand.x;
  if (vShirt.w > 0.5) {
    // white cloth, dyed (folk.js's outfit)
    float cloth = smoothstep(${f(0.42)}, ${f(0.58)}, mx) * (1.0 - smoothstep(${f(0.1)}, ${f(0.2)}, sat));
    cloth *= smoothstep(uFolkBand.x, uFolkBand.x + span * 0.02, y) * (1.0 - smoothstep(uFolkBand.z - span * 0.02, uFolkBand.z, y));
    vec3 dye = mix(vLegs.rgb, vShirt.rgb, smoothstep(uFolkBand.y - span * 0.01, uFolkBand.y + span * 0.01, y));
    diffuseColor.rgb = mix(diffuseColor.rgb, dye * clamp(lum * 1.15, 0.0, 1.25), cloth);
  } else {
    // undyed: its tone, a copy's own shift of the whole body (1, 1, 1 for none)
    diffuseColor.rgb *= vShirt.rgb;
  }
  if (vCloth.w > 0.5) {
    // the strong colours, recoloured at their own brightness
    float h = crowdHue(own);
    float warm = smoothstep(${f(WARM[0] - 0.02)}, ${f(WARM[0])}, h) * (1.0 - smoothstep(${f(WARM[1])}, ${f(WARM[1] + 0.02)}, h));
    float k = smoothstep(${f(SAT[0])}, ${f(SAT[1])}, sat) * smoothstep(${f(DARK[0])}, ${f(DARK[1])}, mx) * (1.0 - warm);
    float tm = max(vCloth.r, max(vCloth.g, vCloth.b));
    diffuseColor.rgb = mix(diffuseColor.rgb, vCloth.rgb * (mx / max(tm, 1e-3)), k);
  }
  if (vLegs.w > 0.5) {
    // a tiger: orange head to foot in wavering black bands, the hair left dark
    vec3 p = (vFolkP - vec3(0.0, uFolkBand.x, 0.0)) / uFolkSpan.x;
    float band = fract(p.y * 16.0 + sin(p.x * 40.0 + p.z * 30.0) * 0.25);
    vec3 paint = vec3(0.94, 0.54, 0.1) * clamp(0.35 + lum * 1.2, 0.0, 1.3);
    paint *= mix(1.0, 0.07, smoothstep(0.64, 0.7, band) * smoothstep(0.96, 0.9, band));
    diffuseColor.rgb = mix(diffuseColor.rgb, paint, smoothstep(0.08, 0.16, mx));
  }
}`;

export function crowdShader({ vertexShader, fragmentShader }) {
  return {
    vertexShader: vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${SKIN}\nobjectNormal = (crowdSkin * vec4(objectNormal, 0.0)).xyz;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (crowdSkin * vec4(transformed, 1.0)).xyz;'),
    fragmentShader: fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`).replace('#include <map_fragment>', `#include <map_fragment>${FRAG}`),
  };
}

// the bones' picture in half floats (half the memory, the same draw) when
// every number in it is small enough to keep its place to a few
// millimetres: a body's matrices, in its own metres, are; else in floats
export const HALF_MAX = 8;
export function bonesTexture(data, w, h) {
  let max = 0;
  for (let i = 0; i < data.length; i++) max = Math.max(max, Math.abs(data[i]));
  if (!(max <= HALF_MAX)) return new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  const half = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
  return new THREE.DataTexture(half, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
}

const colour = (c) => (c == null ? null : new THREE.Color(typeof c === 'string' ? (SWATCHES[c] ?? 0xffffff) : c));

// a body loaded and baked: its geometry (and far geometry), its texture of
// bones, each clip's first row and frame count, and the matrices of the
// bones props are held by, frame by frame
async function bakeBody(who, clipNames, { fps, lo, held, given = null }) {
  const spec = given ?? FOLK[who];
  const [got, far] = await Promise.all([loadGltf(spec.url), lo ? loadGltf(spec.lo ?? spec.url.replace(/\.glb$/, '.lo.glb')).catch(() => null) : null]);
  if (!got) return null;
  const model = cloneSkinned(got.scene);
  const hips = model.getObjectByName('Hips');
  if (!hips) return null;
  model.updateMatrixWorld(true);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(hips.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
  const hipsY = hips.position.y;
  const rest = restOf(model);
  const key = given ? `crowd:${who}` : `folk:${who}`;
  const names = [...new Set(['walk', ...clipNames.flatMap((c) => c.split(LAYER))])];
  const loaded = await Promise.all(names.map((c) => forFigure(c, { hipsY, up, key, rest }).catch(() => null)));
  const set = {};
  names.forEach((c, i) => loaded[i] && (set[c] = loaded[i].clone()));
  faceAhead(set, up);
  // (and the layered ones, from their parts, once each part faces ahead)
  for (const c of clipNames) {
    const [legs, arms] = c.split(LAYER);
    if (arms && set[legs] && set[arms]) set[c] = layered(set[legs], set[arms], fps);
  }
  const box = new THREE.Box3().setFromObject(model);
  const k = spec.h / Math.max(box.max.y - box.min.y, 1e-3);
  model.scale.setScalar(k);
  model.position.y = -box.min.y * k;
  model.updateMatrixWorld(true);
  let mesh = null;
  model.traverse((o) => {
    if (o.isSkinnedMesh && !mesh) mesh = o;
  });
  if (!mesh) return null;
  const { bones, boneInverses } = mesh.skeleton;
  const nb = bones.length;
  const heldBones = held.map((n) => model.getObjectByName(n));
  // (a held prop's place is told from the bone as it stands at rest, in metres in the body's own
  // frame: each frame's matrix is the bone's move from its rest, applied at its rest place)
  const restRel = heldBones.map((bone) => {
    if (!bone) return new THREE.Matrix4();
    const b0 = bone.matrixWorld.clone();
    const p0 = new THREE.Vector3().setFromMatrixPosition(b0);
    return b0.invert().multiply(new THREE.Matrix4().makeTranslation(p0.x, p0.y, p0.z));
  });
  const wanted = clipNames.filter((c) => set[c]);
  if (!wanted.length && set.walk) wanted.push('walk');
  if (!wanted.length) return null;
  const lens = wanted.map((c) => Math.max(2, Math.round(set[c].duration * fps)));
  const rows = lens.reduce((a, b) => a + b, 0);
  const data = new Float32Array(nb * ROW * 4 * rows);
  const joints = new Float32Array(heldBones.length * 16 * rows);
  const clipAt = {};
  const mixer = new THREE.AnimationMixer(model);
  const m = new THREE.Matrix4();
  const shift = new THREE.Matrix4();
  const toMesh = new THREE.Matrix4().copy(mesh.matrixWorld).multiply(mesh.bindMatrixInverse);
  const a0 = new THREE.Vector3();
  const a1 = new THREE.Vector3();
  let row = 0;
  wanted.forEach((name, ci) => {
    const clip = set[name];
    const n = lens[ci];
    const dur = clip.duration;
    mixer.stopAllAction();
    const action = mixer.clipAction(clip);
    action.reset().play();
    // (the hips' travel over the clip taken off, so a walk walks on the spot)
    const hipsAt = (t, v) => {
      mixer.setTime(t);
      model.updateMatrixWorld(true);
      return v.setFromMatrixPosition(hips.matrixWorld);
    };
    hipsAt(0, a0);
    hipsAt(Math.max(0, dur - 1e-4), a1);
    const dx = a1.x - a0.x;
    const dz = a1.z - a0.z;
    // (and how fast its stride carries it along the ground, m/s: a walk's pace, for strideRate)
    clipAt[name] = { start: row, frames: n, speed: dur > 0 ? Math.hypot(dx, dz) / dur : 0 };
    for (let i = 0; i < n; i++, row++) {
      const t = (i / n) * dur;
      mixer.setTime(t);
      model.updateMatrixWorld(true);
      toMesh.copy(mesh.matrixWorld).multiply(mesh.bindMatrixInverse);
      shift.makeTranslation((-dx * i) / n, 0, (-dz * i) / n);
      for (let b = 0; b < nb; b++) {
        m.multiplyMatrices(bones[b].matrixWorld, boneInverses[b]).multiply(mesh.bindMatrix).premultiply(toMesh).premultiply(shift);
        packRows(m, data, (row * nb + b) * ROW * 4);
      }
      heldBones.forEach((bone, h) => {
        m.copy(bone ? bone.matrixWorld : model.matrixWorld).multiply(restRel[h]).premultiply(shift);
        m.toArray(joints, (row * heldBones.length + h) * 16);
      });
    }
    action.stop();
  });
  mixer.uncacheRoot(model);
  const tex = bonesTexture(data, nb * ROW, rows);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  const geometryOf = (root) => {
    let g = null;
    root?.traverse((o) => {
      if (o.isSkinnedMesh && !g) g = o;
    });
    return g;
  };
  const farMesh = geometryOf(far?.scene);
  mesh.geometry.computeBoundingBox();
  const { min, max } = mesh.geometry.boundingBox;
  return {
    tex,
    rows,
    clipAt,
    joints,
    held,
    geometry: mesh.geometry,
    farGeometry: farMesh?.geometry ?? null,
    material: mesh.material,
    farMaterial: farMesh?.material ?? null,
    band: BAND.map((t) => min.y + (max.y - min.y) * t),
    span: [max.y - min.y, 0],
  };
}

export const NEAR_BAND = 0.5; // metres: how far past the near cut a copy goes before it's swapped
export function closeOf(d2, near, was) {
  const r = was == null ? near : was ? near + NEAR_BAND : near - NEAR_BAND;
  return d2 < r * r;
}

// which cut a copy is drawn in, `d2` (squared metres) from the eye: 'near' within `near`, its far cut past it
// where its body has one; a body with none is drawn whole out to `reach` and not past it (a weak machine's
// shorter draw distance: lib/shed.js's order), each edge held by NEAR_BAND as closeOf holds the near cut;
// `was` the copy's last ('near' | 'far' | null)
export function cutOf(d2, near, reach, far, was) {
  if (far) return closeOf(d2, near, was == null ? undefined : was === 'near') ? 'near' : 'far';
  if (!Number.isFinite(reach)) return 'near';
  return closeOf(d2, reach, was === undefined ? undefined : was === 'near') ? 'near' : null;
}

export function createCrowd({ people = [], clips = [], props = {}, near = 16, reach = Infinity, fps = FPS, lo = true, bones = [], bodies: rows = null } = {}) {
  const group = new THREE.Group();
  group.name = 'crowd';
  const uTime = { value: 0 };
  const byBody = new Map();
  people.forEach((p, i) => {
    const who = (rows && Object.hasOwn(rows, p.body)) || Object.hasOwn(FOLK, p.body) ? p.body : 'man';
    if (!byBody.has(who)) byBody.set(who, []);
    byBody.get(who).push(i);
  });
  // (every bone anyone holds a prop with)
  const held = [...new Set([...people.flatMap((p) => (p.hold ?? []).map((h) => h.bone)), ...bones])];
  const heldAt = Object.fromEntries(held.map((n, i) => [n, i]));
  // the props, each one draw
  const propMeshes = {};
  const propCount = {};
  for (const p of people) for (const h of p.hold ?? []) propCount[h.prop] = (propCount[h.prop] ?? 0) + 1;
  for (const [name, n] of Object.entries(propCount)) {
    const spec = props[name];
    if (!spec) continue;
    const im = new THREE.InstancedMesh(spec.geometry, spec.material, n);
    im.count = 0;
    im.frustumCulled = false;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.name = `crowd-${name}`;
    propMeshes[name] = im;
    group.add(im);
  }
  const propList = Object.values(propMeshes);
  const bodies = [];
  const own = [];
  // (the eye as the crowd was last drawn, for an update not told where it is)
  const seen = new THREE.Vector3(0, 1e6, 0);
  const v3 = new THREE.Vector3();
  let gone = false;

  const material = (base, b, shared) => {
    const m = base.clone();
    if ('roughness' in m) m.roughness = 0.85;
    if ('metalness' in m) m.metalness = 0;
    const u = { uBones: { value: b.tex }, uTime, uFps: { value: fps }, uFolkBand: { value: new THREE.Vector3(...b.band) }, uFolkSpan: { value: new THREE.Vector2(...b.span) } };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      Object.assign(s, crowdShader(s));
    };
    m.customProgramCacheKey = () => 'crowd';
    own.push(m);
    shared.push(m);
    return m;
  };
  const instanced = (geometry, mat, n) => {
    const g = geometry.clone();
    const attr = (name, size) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    const im = new THREE.InstancedMesh(g, mat, n);
    im.count = 0;
    im.frustumCulled = false;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.onBeforeRender = (r, sc, cam) => seen.copy(cam.getWorldPosition(v3));
    im.userData.attrs = { anim: attr('aAnim', 4), from: attr('aFrom', 4), fade: attr('aFade', 4), shirt: attr('aShirt', 4), legs: attr('aLegs', 4), cloth: attr('aCloth', 4) };
    im.userData.list = Object.values(im.userData.attrs);
    group.add(im);
    return im;
  };

  const ready = (async () => {
    const built = await Promise.all(
      [...byBody].map(async ([who, list]) => {
        const extra = Array.isArray(clips) ? clips : (clips[who] ?? []);
        const want = [...new Set([...list.map((i) => people[i].clip), ...extra].filter(Boolean))];
        const b = await bakeBody(who, want, { fps, lo, held, given: rows && Object.hasOwn(rows, who) ? rows[who] : null });
        return b && { who, list, ...b };
      }),
    );
    if (gone) {
      for (const b of built) b?.tex.dispose();
      return false;
    }
    for (const b of built) {
      if (!b) continue;
      const mats = [];
      b.near = instanced(b.geometry, material(b.material, b, mats), b.list.length);
      b.far = b.farGeometry ? instanced(b.farGeometry, material(b.farMaterial, b, mats), b.list.length) : null;
      b.near.name = `crowd-${b.who}`;
      if (b.far) b.far.name = `crowd-${b.who}-far`;
      b.first = Object.keys(b.clipAt)[0];
      bodies.push(b);
    }
    return bodies.length > 0;
  })().catch(() => false);

  const mx = new THREE.Matrix4();
  const jm = new THREE.Matrix4();
  const tm = new THREE.Matrix4();
  const om = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  const e = new THREE.Euler();
  // a copy's clothes as the shader takes them, three vec4s (shirt, legs,
  // cloth) in one kept buffer, made again only when the copy's change
  const look = (p, v) => {
    const shirt = colour(p.shirt);
    const legs = colour(p.legs);
    const cloth = colour(p.cloth);
    const put = (at, c, w) => {
      v[at] = c ? c.r : 0;
      v[at + 1] = c ? c.g : 0;
      v[at + 2] = c ? c.b : 0;
      v[at + 3] = w;
    };
    if (shirt || legs) put(0, shirt ?? colour('white'), 1);
    else v.set([p.tone?.[0] ?? 1, p.tone?.[1] ?? 1, p.tone?.[2] ?? 1, 0], 0);
    put(4, legs ?? colour('navy'), p.paint === 'tiger' ? 1 : 0);
    put(8, cloth, cloth ? 1 : 0);
    return v;
  };
  const looks = new Map();
  const lookOf = (p) => {
    let l = looks.get(p);
    if (!l) looks.set(p, (l = { shirt: undefined, legs: undefined, cloth: undefined, paint: undefined, v: new Float32Array(12), made: false }));
    if (!l.made || l.shirt !== p.shirt || l.legs !== p.legs || l.cloth !== p.cloth || l.paint !== p.paint || l.tone !== p.tone) {
      l.shirt = p.shirt;
      l.legs = p.legs;
      l.cloth = p.cloth;
      l.paint = p.paint;
      l.tone = p.tone;
      l.made = true;
      look(p, l.v);
    }
    return l.v;
  };

  // each copy's place in its clip as last drawn: { an: [first row, frames,
  // phase, rate], from (the clip it's fading out of, the same four), t0, d
  // (the fade's start and length), shift (its phase moved to keep its place
  // through a change of rate), world (its matrix), body }
  const state = [];
  const ZERO = [0, 0, 0];
  // (a mesh's instances and attributes sent again: its attributes kept as a list, not gathered a frame)
  const touch = (im) => {
    im.instanceMatrix.needsUpdate = true;
    const list = im.userData.list;
    for (let n = 0; n < list.length; n++) list[n].needsUpdate = true;
  };
  const animOf = (i, p, c, t) => {
    const rate = (p.rate ?? 1) * (p.speed != null ? strideRate(p.speed, c.speed) : 1);
    const phase = p.phase ?? 0;
    // (the copy's two arrays are its own for its life, written in place: no garbage a frame)
    let st = state[i];
    if (!st) st = state[i] = { an: [0, 0, 0, 0], from: [0, 0, 0, 0], t0: 0, d: 0, shift: 0, world: new THREE.Matrix4(), body: null, t, fresh: true };
    const { an, from } = st;
    if (st.fresh) {
      st.fresh = false;
      st.t0 = 0;
      st.d = 0;
      st.shift = 0;
      an[0] = from[0] = c.start;
      an[1] = from[1] = c.frames;
      an[2] = from[2] = phase;
      an[3] = from[3] = rate;
      return an;
    }
    if (an[0] !== c.start || an[1] !== c.frames || Math.abs(an[2] - st.shift - phase) > 1e-6) {
      // a new clip (or a new place in it): fade from where it was
      for (let n = 0; n < 4; n++) from[n] = an[n];
      st.t0 = t;
      st.d = FADE;
      st.shift = 0;
    } else if (Math.abs(an[3] - rate) > 1e-6) {
      // the same clip at another pace: the phase moved so the frame now stays the frame it was
      st.shift += t * (an[3] - rate);
    }
    an[0] = c.start;
    an[1] = c.frames;
    an[2] = phase + st.shift;
    an[3] = rate;
    return an;
  };
  // a held bone's matrix (in the copy's own frame) for its clip and the one
  // it's fading from, each between its two frames, as the shader skins it
  const ja = new THREE.Matrix4();
  const jb = new THREE.Matrix4();
  const lerpInto = (out, a, k) => {
    const o = out.elements;
    const x = a.elements;
    for (let n = 0; n < 16; n++) o[n] += (x[n] - o[n]) * k;
    return out;
  };
  const fa = [0, 0, 0];
  const poseOf = (b, an, h, t, out) => {
    frameAt(t, an[1], fps, an[3], an[2], fa);
    out.fromArray(b.joints, ((an[0] + fa[0]) * b.held.length + h) * 16);
    return lerpInto(out, jb.fromArray(b.joints, ((an[0] + fa[1]) * b.held.length + h) * 16), fa[2]);
  };
  const jointOf = (b, st, h, t, out) => {
    poseOf(b, st.an, h, t, out);
    const w = fadeAt(t, st.t0, st.d);
    if (w < 1) lerpInto(poseOf(b, st.from, h, t, ja), out, w), out.copy(ja);
    return out;
  };

  const wasClose = []; // (each copy's last near or far, for closeOf)

  return {
    group,
    ready,
    boneOf(i, bone, out = new THREE.Matrix4()) {
      const st = state[i];
      const h = heldAt[bone];
      if (!st?.body || h == null) return null;
      return out.multiplyMatrices(st.world, jointOf(st.body, st, h, st.t, out));
    },
    update(t, eye = seen) {
      uTime.value = t;
      // (index loops: an array's iterator is an object a loop, and this runs for everyone every frame)
      for (let n = 0; n < propList.length; n++) propList[n].count = 0;
      for (let bi = 0; bi < bodies.length; bi++) {
        const b = bodies[bi];
        b.near.count = 0;
        if (b.far) b.far.count = 0;
        for (let li = 0; li < b.list.length; li++) {
          const i = b.list[li];
          const p = people[i];
          const s = p.scale ?? 1;
          if (s <= 0 || p.hidden) {
            // (out of sight: back in its own clip at once when it's next seen, nothing to fade from)
            if (state[i]) state[i].fresh = true;
            wasClose[i] = undefined;
            continue;
          }
          const dx = eye.x - p.x;
          const dy = eye.y - (p.y ?? 0);
          const dz = eye.z - p.z;
          const cut = (wasClose[i] = cutOf(dx * dx + dy * dy + dz * dz, near, reach, Boolean(b.far), wasClose[i]));
          if (!cut) continue;
          const im = cut === 'near' ? b.near : b.far;
          const k = im.count++;
          mx.compose(pos.set(p.x, p.y ?? 0, p.z), q.setFromEuler(e.set(0, p.face ?? 0, 0)), sc.setScalar(s));
          im.setMatrixAt(k, mx);
          const c = b.clipAt[p.clip] ?? b.clipAt[b.first];
          const an = animOf(i, p, c, t);
          const { anim, from, fade, shirt, legs, cloth } = im.userData.attrs;
          const st = state[i];
          const fr = st.from;
          anim.setXYZW(k, an[0], an[1], an[2], an[3]);
          from.setXYZW(k, fr[0], fr[1], fr[2], fr[3]);
          fade.setXYZW(k, st.t0, st.d, 0, 0);
          const v = lookOf(p);
          shirt.setXYZW(k, v[0], v[1], v[2], v[3]);
          legs.setXYZW(k, v[4], v[5], v[6], v[7]);
          cloth.setXYZW(k, v[8], v[9], v[10], v[11]);
          st.body = b;
          st.t = t;
          st.world.copy(mx);
          // what's in their hands
          if (p.hold?.length) {
            for (let hi = 0; hi < p.hold.length; hi++) {
              const h = p.hold[hi];
              const pm = propMeshes[h.prop];
              if (!pm) continue;
              jointOf(b, st, heldAt[h.bone], t, jm);
              const at = h.at ?? ZERO;
              if (h.upright) {
                // (only where the bone is: the prop stands up in the copy's own frame)
                pos.setFromMatrixPosition(jm);
                tm.makeTranslation(pos.x + at[0], pos.y + at[1], pos.z + at[2]);
              } else {
                tm.copy(jm).multiply(om.makeTranslation(at[0], at[1], at[2]));
                if (h.turn) tm.multiply(om.makeRotationFromEuler(e.set(h.turn[0], h.turn[1], h.turn[2])));
              }
              if (h.sway) tm.multiply(jm.makeRotationZ(Math.sin(t * 2.2 + (p.phase ?? 0) * 3) * h.sway));
              if (h.spin) tm.multiply(jm.makeRotationY(Math.sin(t * 3.1 + (p.phase ?? 0) * 5) * h.spin));
              pm.setMatrixAt(pm.count++, jm.multiplyMatrices(mx, tm));
            }
          }
        }
        touch(b.near);
        if (b.far) touch(b.far);
      }
      for (let n = 0; n < propList.length; n++) propList[n].instanceMatrix.needsUpdate = true;
    },
    dispose() {
      gone = true;
      for (const b of bodies) {
        b.tex.dispose();
        for (const im of [b.near, b.far]) im?.geometry.dispose();
      }
      for (const im of Object.values(propMeshes)) im.dispose();
      for (const m of own) m.dispose();
      group.removeFromParent();
    },
  };
}
