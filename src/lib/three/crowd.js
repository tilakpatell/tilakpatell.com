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
// 'tiger' paints the whole body orange in black stripes (puli vesham).
//
//   createCrowd({ people, clips, props, near, fps, lo }) → { group, ready: Promise<boolean>,
//     update(t, eye), dispose }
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
//
// Pure, for the tests: frameAt(t, frames, fps, rate, phase) → [f0, f1, a];
//   bonesTexture(data, w, h) (half floats where every number is under HALF_MAX);
//   packRows(m, out, at) (a matrix's top three rows into out at `at`);
//   crowdShader({ vertexShader, fragmentShader }) → the same, skinned and dressed;
//   recolourWeight([r, g, b]) → 0…1, how much of a texel `cloth` takes

import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { faceAhead, forFigure, restOf } from './clipLibrary';
import { BAND, FOLK, SWATCHES } from './folk';
import { loadGltf } from './gltf';

export const FPS = 30;
const ROW = 3; // (texels a bone takes in a frame: its matrix's top three rows)

// where a copy is in its clip at `t`: the frame before, the frame after
// (round the loop) and how far between
export function frameAt(t, frames, fps = FPS, rate = 1, phase = 0) {
  const n = Math.max(1, frames);
  let f = ((t * rate + phase) * fps) % n;
  if (f < 0) f += n;
  const f0 = Math.floor(f);
  return [f0, (f0 + 1) % n, f - f0];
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
`;
const SKIN = `
float crowdF = mod((uTime * aAnim.w + aAnim.z) * uFps, aAnim.y);
float crowdF0 = floor(crowdF);
float crowdK = crowdF - crowdF0;
float crowdR0 = aAnim.x + crowdF0;
float crowdR1 = aAnim.x + mod(crowdF0 + 1.0, aAnim.y);
mat4 crowdSkin = skinWeight.x * crowdBone(crowdR0, crowdR1, crowdK, skinIndex.x)
  + skinWeight.y * crowdBone(crowdR0, crowdR1, crowdK, skinIndex.y)
  + skinWeight.z * crowdBone(crowdR0, crowdR1, crowdK, skinIndex.z)
  + skinWeight.w * crowdBone(crowdR0, crowdR1, crowdK, skinIndex.w);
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
async function bakeBody(who, clipNames, { fps, lo, held }) {
  const spec = FOLK[who];
  const [got, far] = await Promise.all([loadGltf(spec.url), lo ? loadGltf(spec.url.replace(/\.glb$/, '.lo.glb')).catch(() => null) : null]);
  if (!got) return null;
  const model = cloneSkinned(got.scene);
  const hips = model.getObjectByName('Hips');
  if (!hips) return null;
  model.updateMatrixWorld(true);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(hips.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
  const hipsY = hips.position.y;
  const rest = restOf(model);
  const key = `folk:${who}`;
  const names = [...new Set(['walk', ...clipNames])];
  const loaded = await Promise.all(names.map((c) => forFigure(c, { hipsY, up, key, rest }).catch(() => null)));
  const set = {};
  names.forEach((c, i) => loaded[i] && (set[c] = loaded[i].clone()));
  faceAhead(set, up);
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
    clipAt[name] = { start: row, frames: n };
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

export function createCrowd({ people = [], clips = [], props = {}, near = 16, fps = FPS, lo = true } = {}) {
  const group = new THREE.Group();
  group.name = 'crowd';
  const uTime = { value: 0 };
  const byBody = new Map();
  people.forEach((p, i) => {
    const who = Object.hasOwn(FOLK, p.body) ? p.body : 'man';
    if (!byBody.has(who)) byBody.set(who, []);
    byBody.get(who).push(i);
  });
  // (every bone anyone holds a prop with)
  const held = [...new Set(people.flatMap((p) => (p.hold ?? []).map((h) => h.bone)))];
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
    im.userData.attrs = { anim: attr('aAnim', 4), shirt: attr('aShirt', 4), legs: attr('aLegs', 4), cloth: attr('aCloth', 4) };
    group.add(im);
    return im;
  };

  const ready = (async () => {
    const built = await Promise.all(
      [...byBody].map(async ([who, list]) => {
        const extra = Array.isArray(clips) ? clips : (clips[who] ?? []);
        const want = [...new Set([...list.map((i) => people[i].clip), ...extra].filter(Boolean))];
        const b = await bakeBody(who, want, { fps, lo, held });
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
  const look = (p) => {
    const shirt = colour(p.shirt);
    const legs = colour(p.legs);
    const cloth = colour(p.cloth);
    return [shirt || legs ? [...(shirt ?? colour('white')).toArray(), 1] : [1, 1, 1, 0], [...(legs ?? colour('navy')).toArray(), p.paint === 'tiger' ? 1 : 0], cloth ? [...cloth.toArray(), 1] : [0, 0, 0, 0]];
  };
  const looks = new Map();
  const lookOf = (p) => {
    const sig = `${p.shirt}|${p.legs}|${p.cloth}|${p.paint}`;
    let l = looks.get(p);
    if (!l || l.sig !== sig) looks.set(p, (l = { sig, v: look(p) }));
    return l.v;
  };

  return {
    group,
    ready,
    update(t, eye = seen) {
      uTime.value = t;
      for (const im of Object.values(propMeshes)) im.count = 0;
      for (const b of bodies) {
        b.near.count = 0;
        if (b.far) b.far.count = 0;
        for (const i of b.list) {
          const p = people[i];
          const s = p.scale ?? 1;
          if (s <= 0 || p.hidden) continue;
          const close = !b.far || Math.hypot(eye.x - p.x, eye.y - (p.y ?? 0), eye.z - p.z) < near;
          const im = close ? b.near : b.far;
          const k = im.count++;
          mx.compose(pos.set(p.x, p.y ?? 0, p.z), q.setFromEuler(e.set(0, p.face ?? 0, 0)), sc.setScalar(s));
          im.setMatrixAt(k, mx);
          const c = b.clipAt[p.clip] ?? b.clipAt[b.first];
          const rate = p.rate ?? 1;
          const phase = p.phase ?? 0;
          const { anim, shirt, legs, cloth } = im.userData.attrs;
          anim.setXYZW(k, c.start, c.frames, phase, rate);
          const [ls, ll, lc] = lookOf(p);
          shirt.setXYZW(k, ...ls);
          legs.setXYZW(k, ...ll);
          cloth.setXYZW(k, ...lc);
          // what's in their hands
          if (p.hold?.length) {
            const [f0] = frameAt(t, c.frames, fps, rate, phase);
            const row = c.start + f0;
            for (const h of p.hold) {
              const pm = propMeshes[h.prop];
              if (!pm) continue;
              jm.fromArray(b.joints, (row * b.held.length + heldAt[h.bone]) * 16);
              const at = h.at ?? [0, 0, 0];
              if (h.upright) {
                // (only where the bone is: the prop stands up in the copy's own frame)
                pos.setFromMatrixPosition(jm);
                tm.makeTranslation(pos.x + at[0], pos.y + at[1], pos.z + at[2]);
              } else {
                tm.copy(jm).multiply(om.makeTranslation(at[0], at[1], at[2]));
                if (h.turn) tm.multiply(om.makeRotationFromEuler(e.set(...h.turn)));
              }
              if (h.sway) tm.multiply(jm.makeRotationZ(Math.sin(t * 2.2 + (p.phase ?? 0) * 3) * h.sway));
              if (h.spin) tm.multiply(jm.makeRotationY(Math.sin(t * 3.1 + (p.phase ?? 0) * 5) * h.spin));
              pm.setMatrixAt(pm.count++, jm.multiplyMatrices(mx, tm));
            }
          }
        }
        for (const im of b.far ? [b.near, b.far] : [b.near]) {
          im.instanceMatrix.needsUpdate = true;
          for (const a of Object.values(im.userData.attrs)) a.needsUpdate = true;
        }
      }
      for (const im of Object.values(propMeshes)) im.instanceMatrix.needsUpdate = true;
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
