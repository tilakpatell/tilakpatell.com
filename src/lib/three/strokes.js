// A lightsaber's strokes, the owner's: the clips of the owner's Seven Forms
// duel game (public/models/duel/strokes-*.bin: 36 clips, 30 a second, on the
// 22 bones of a Mixamo-named rig; the duelist's set and Vader's), read here
// and moved onto any figure of the site's Meshy rig, so every saber fight
// plays the game's real strokes rather than a cut made up in code.
//
// The file ('ANIM', a u32 header length, the header's JSON { fps, bones,
// clips: [{ name, dur, n, end, hp, root, q }] }, then the data): for each of
// a clip's n frames, the hip's position (hp, 3 floats), the root's travel
// over the ground (root, 2 floats) and each bone's local rotation (q, 4
// int16s a bone, over 32767), set straight onto the bones as the game sets
// them.
//
// Moving a clip onto another rig: each bone's turn away from its own rest is
// worked out in the model's space (its rotations chained down from the
// hips), the same turn laid on the target bone's own rest there, and the
// result taken back into the target's local space under its parent as
// posed. The two rigs must stand alike at rest, which they do: the game's
// figures are Meshy models with Mixamo's names (they carry Meshy's
// `headfront`), as the site's are with Meshy's own.
//
//   STROKE_BONES: the source's 22 bones; SOURCE_PARENT, by bone; SOURCE_REST: each bone's
//     local rotation at rest ([x, y, z, w], the game's Vader), and SOURCE_HIPS_Y (metres)
//   MESHY_NAMES: a source bone's name on the site's Meshy rig
//   parseStrokes(buffer) → { fps, bones, clips: { [name]: { name, dur, n, hp, q } } } (copies)
//   sampleLocal(strokes, clip, frame) → Float32Array of the 22 local rotations at a whole frame
//   retargetFrame(local, target) → { [target bone]: Quaternion } (target: rigTarget's)
//   rigTarget(byName, { names, root, rest }) → { bones: [{ name, src, parent, between }], rest: model-space
//     rest rotations, local: rest locals, hipsName, hipsAt (the hips' rest position, the target's units) }
//     from a target skeleton's rest, through its real tree (names: MESHY_NAMES, or GAME_NAMES for the
//     2017 game's rig, whose roll bones lie between; root: where its model's space begins)
//   rigNames(byName) → MESHY_NAMES, GAME_NAMES or null: which rig a figure stands on
//   bindRestOf(model) → Map(bone → its local rotation as the skin was bound), for rigTarget's `rest`:
//     a figure measured mid-stride is measured from its rest
//   strokeClip(strokes, name, target, { hipScale }) → a THREE.AnimationClip on the target's bone names, its hips
//     rising and dropping as the game's do (hipScale: the target's units to the game's metres; by default from
//     the target's own hips at rest, in its own units, so a rig in centimetres is moved in centimetres)
//   hipScaleFor(targetHipsY) → hipScale for hips that stand targetHipsY high at rest
//
// three.js's maths only; no scene, no loading.

import * as THREE from 'three';

export const STROKE_BONES = Object.freeze(['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase']);

export const SOURCE_PARENT = Object.freeze({
  Hips: null, Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck',
  LeftShoulder: 'Spine2', LeftArm: 'LeftShoulder', LeftForeArm: 'LeftArm', LeftHand: 'LeftForeArm',
  RightShoulder: 'Spine2', RightArm: 'RightShoulder', RightForeArm: 'RightArm', RightHand: 'RightForeArm',
  LeftUpLeg: 'Hips', LeftLeg: 'LeftUpLeg', LeftFoot: 'LeftLeg', LeftToeBase: 'LeftFoot',
  RightUpLeg: 'Hips', RightLeg: 'RightUpLeg', RightFoot: 'RightLeg', RightToeBase: 'RightFoot',
});

// (the game's Vader at rest, read off its file once: docs/superpowers/evidence/seven-forms)
export const SOURCE_REST = Object.freeze({
  Hips: [-0.05113, -0.02142, -0.02142, 0.99823], Spine: [0.05113, 0.02142, 0.02142, 0.99823], Spine1: [-0.30571, -1e-5, 0, 0.95213], Spine2: [0.51628, 1e-5, 0, 0.85642],
  Neck: [-0.01393, 0, 0, 0.9999], Head: [-0.21603, 0.01912, 0.01219, 0.97612],
  LeftShoulder: [-0.69709, -0.52189, -0.32273, 0.37086], LeftArm: [-0.23738, 0.58434, -0.31917, 0.70734], LeftForeArm: [0.31524, 0.03127, -0.1068, 0.94246], LeftHand: [0.05878, 0.04068, -0.00929, 0.9974],
  RightShoulder: [-0.69709, 0.52189, 0.32273, 0.37086], RightArm: [-0.22523, -0.59408, 0.31621, 0.70452], RightForeArm: [0.32358, 0.01411, 0.14584, 0.93479], RightHand: [0.04322, -0.1085, -0.02187, 0.99292],
  LeftUpLeg: [-0.99198, -0.0613, -0.02305, 0.1081], LeftLeg: [-0.0262, -0.01664, 0.01618, 0.99939], LeftFoot: [-0.35823, 0.09448, -0.12018, 0.92103], LeftToeBase: [0.12976, 0.80288, -0.35165, 0.46355],
  RightUpLeg: [-0.99198, 0.02098, 0.06812, 0.10438], RightLeg: [-0.02604, 0.01653, -0.01607, 0.99939], RightFoot: [-0.35661, -0.09347, 0.11913, 0.9219], RightToeBase: [0.38899, -0.81242, 0.30397, 0.31027],
});
export const SOURCE_HIPS_Y = 1.134;

// (Meshy's spine runs Spine02, Spine01, Spine up from the hips, and its neck is lower case)
export const MESHY_NAMES = Object.freeze({ ...Object.fromEntries(STROKE_BONES.map((b) => [b, b])), Spine: 'Spine02', Spine1: 'Spine01', Spine2: 'Spine', Neck: 'neck' });

// (the 2017 game's rig names its bones as the source does, with roll and phys bones between them)
export const GAME_NAMES = Object.freeze(Object.fromEntries(STROKE_BONES.map((b) => [b, b])));
export const rigNames = (byName) => (byName('Spine02') && byName('neck') ? MESHY_NAMES : byName('Spine1') && byName('Neck') && byName('Hips') ? GAME_NAMES : null);

export function parseStrokes(buffer) {
  const view = new DataView(buffer);
  const magic = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  if (magic !== 'ANIM') throw new Error('not a strokes file');
  const n = view.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, n)));
  const base = 8 + n;
  const nb = head.bones.length;
  const clips = {};
  for (const c of head.clips) {
    // (copied out: a typed array over an unaligned offset of the file is refused)
    const hp = new Float32Array(new Uint8Array(buffer, base + c.hp, c.n * 3 * 4).slice().buffer);
    const q = new Int16Array(new Uint8Array(buffer, base + c.q, c.n * nb * 4 * 2).slice().buffer);
    clips[c.name] = { name: c.name, dur: c.dur, n: c.n, hp, q };
  }
  return { fps: head.fps, bones: head.bones, clips };
}

export function sampleLocal(strokes, clip, frame) {
  const nb = strokes.bones.length;
  const f = Math.max(0, Math.min(clip.n - 1, frame | 0));
  const out = new Float32Array(nb * 4);
  for (let i = 0; i < nb * 4; i += 4) {
    const o = f * nb * 4 + i;
    const x = clip.q[o];
    const y = clip.q[o + 1];
    const z = clip.q[o + 2];
    const w = clip.q[o + 3];
    const l = Math.hypot(x, y, z, w) || 1;
    out[i] = x / l;
    out[i + 1] = y / l;
    out[i + 2] = z / l;
    out[i + 3] = w / l;
  }
  return out;
}

// each source bone's rest in the model's space, chained down from the hips
const SOURCE_REST_WORLD = (() => {
  const out = {};
  for (const b of STROKE_BONES) {
    const q = new THREE.Quaternion(...SOURCE_REST[b]).normalize();
    const p = SOURCE_PARENT[b];
    out[b] = p ? out[p].clone().multiply(q) : q;
  }
  return out;
})();

// a bone's rotation at rest in the space of `root` (or of the whole tree above it): its own and every
// parent's, whatever lies between the mapped bones (a game rig's roll bones, an armature's turn); `restOf`
// a bone's local rest (bindRestOf's), else as it stands
const restIn = (bone, root = null, restOf = null) => {
  const chain = [];
  for (let o = bone; o && o !== root; o = o.parent) chain.push(o);
  const q = new THREE.Quaternion();
  for (let i = chain.length - 1; i >= 0; i--) q.multiply(restOf?.(chain[i]) ?? chain[i].quaternion);
  return q;
};

// Each bone's local rotation as the skin was bound (its skeleton's inverses), whatever pose it stands in
// now: a figure first asked mid-walk is measured from its rest, not its stride. A bone whose parent is no
// bone of the skeleton (the hips under an armature) is measured under that parent as it stands.
const _m = new THREE.Matrix4();
const _p = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
export function bindRestOf(model) {
  const rest = new Map();
  model?.updateMatrixWorld?.(true);
  model?.traverse?.((o) => {
    if (!o.isSkinnedMesh || !o.skeleton) return;
    const sk = o.skeleton;
    const bind = new Map(sk.bones.map((b, i) => [b, new THREE.Matrix4().copy(sk.boneInverses[i]).invert()]));
    for (const [b, m] of bind) {
      if (rest.has(b)) continue;
      // (in the skin's bind space: under a bone parent, its own bind; under anything else, where that stands)
      const up = bind.get(b.parent) ?? _p.copy(o.bindMatrix).multiply(_m.copy(o.matrixWorld).invert()).multiply(b.parent?.matrixWorld ?? new THREE.Matrix4());
      const local = _m.copy(up).invert().multiply(m);
      const q = new THREE.Quaternion();
      local.decompose(_v, q, _s);
      rest.set(b, q);
    }
  });
  return rest;
}

// a target skeleton at rest: `byName(name)` its bone (its quaternion the rest's), each mapped bone's rest
// in the model's space, and the turn from the mapped bone above it to its own parent (`between`), so a
// bone is set under its real parent however many unmapped ones lie between
export function rigTarget(byName, { names = MESHY_NAMES, root = null, rest: bindRest = null } = {}) {
  const bones = [];
  const rest = {};
  const local = {};
  for (const src of STROKE_BONES) {
    const name = names[src];
    const bone = byName(name);
    if (!bone) continue;
    const restOf = bindRest ? (b) => bindRest.get(b) ?? null : null;
    local[name] = (restOf?.(bone) ?? bone.quaternion).clone();
    rest[name] = restIn(bone, root, restOf);
    // (the nearest mapped bone above it, by the source's tree)
    let pSrc = SOURCE_PARENT[src];
    while (pSrc && !byName(names[pSrc])) pSrc = SOURCE_PARENT[pSrc];
    const parent = pSrc ? names[pSrc] : null;
    const real = bone.parent && bone.parent !== root ? restIn(bone.parent, root, restOf) : new THREE.Quaternion();
    // (from the mapped parent's rest to the real parent's; with none mapped, the real parent's own)
    const between = parent ? rest[parent].clone().invert().multiply(real) : real;
    bones.push({ name, src, parent, between });
  }
  const hips = byName(names.Hips);
  return { bones, rest, local, hipsName: hips ? names.Hips : null, hipsAt: hips ? hips.position.toArray() : null };
}

const _d = new THREE.Quaternion();
export function retargetFrame(local, target) {
  // the source posed in the model's space
  const world = {};
  STROKE_BONES.forEach((b, i) => {
    const q = new THREE.Quaternion(local[i * 4], local[i * 4 + 1], local[i * 4 + 2], local[i * 4 + 3]);
    const p = SOURCE_PARENT[b];
    world[b] = p ? world[p].clone().multiply(q) : q;
  });
  const posed = {};
  const out = {};
  for (const { name, src, parent, between } of target.bones) {
    // (its turn from rest, laid on the target's own rest, then under its real parent as posed)
    _d.copy(world[src]).multiply(SOURCE_REST_WORLD[src].clone().invert());
    const w = _d.clone().multiply(target.rest[name]);
    posed[name] = w;
    const under = parent ? posed[parent].clone().multiply(between) : between.clone();
    out[name] = under.invert().multiply(w);
  }
  return out;
}

export function strokeClip(strokes, name, target, { hipScale = target.hipsAt ? target.hipsAt[1] / SOURCE_HIPS_Y : 1 } = {}) {
  const clip = strokes.clips[name];
  if (!clip) return null;
  const times = new Float32Array(clip.n);
  for (let f = 0; f < clip.n; f++) times[f] = f / strokes.fps;
  const values = Object.fromEntries(target.bones.map((b) => [b.name, new Float32Array(clip.n * 4)]));
  // (the hips' height, as the game takes it, in the target's metres, from where they stand at rest)
  const hips = target.hipsName ? new Float32Array(clip.n * 3) : null;
  for (let f = 0; f < clip.n; f++) {
    const q = retargetFrame(sampleLocal(strokes, clip, f), target);
    for (const b of target.bones) q[b.name].toArray(values[b.name], f * 4);
    if (hips) {
      hips[f * 3] = target.hipsAt[0];
      hips[f * 3 + 1] = target.hipsAt[1] + (clip.hp[f * 3 + 1] - SOURCE_HIPS_Y) * hipScale;
      hips[f * 3 + 2] = target.hipsAt[2];
    }
  }
  const tracks = target.bones.map((b) => new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, values[b.name]));
  if (hips) tracks.push(new THREE.VectorKeyframeTrack(`${target.hipsName}.position`, times, hips));
  return new THREE.AnimationClip(name, clip.dur ?? clip.n / strokes.fps, tracks);
}

export const hipScaleFor = (targetHipsY) => targetHipsY / SOURCE_HIPS_Y;
