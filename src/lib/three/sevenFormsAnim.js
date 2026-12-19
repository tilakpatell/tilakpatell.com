import * as THREE from 'three';

// The owner's Seven Forms duel game's clips ("Mixamo animations (Adobe),
// from the owner's Seven Forms duel game"), read as the game reads them and
// handed to three as AnimationClips, so the site's mixers play them on the
// game's own models (public/models/seven-forms/). Nothing here poses a bone
// of its own: each key is the game's recorded rotation, set on the bone of
// the same name, and the hips' height, as the game's applyPose does.
//
// The file (`.anim`): "ANIM", a u32 header length, a JSON header
// { fps, bones: [names, no "mixamorig:"], clips: [{ name, dur, n, hp, root, q, end, left? }] },
// then for each clip at its byte offsets (after the header): `hp` the hips'
// position (n × 3 float32), `root` the ground travel (n × 2 float32, x and z)
// and `q` each bone's local rotation (n × bones × 4 int16, over 32767).
// The bones: the game's recorded 22, and in a pack made by scripts/saber-hands.mjs
// 19 more after them: the left hand's 15 finger joints and the four forearm roll
// bones (lib/three/forearmRoll.js). There the left hand goes onto the hilt below
// the right in the clips that bring the two hands together, and a clip's `left`
// is the key spans [[first, last], …] over which it holds. A reader takes the
// bones the header names, so a 22-bone pack and a 41-bone one read alike.
//
//   readAnim(buffer) → { fps, bones, clips: { name → { name, dur, n, end, left, hp, root, q } } }
//     left: the key spans the left hand holds the hilt over ([] when the pack says none)
//   leftHolds(clip, t, fps) → bool   whether the left hand holds the hilt at t (s) in that clip
//   sampleAnim(anim, clip, t, out?) → { q: Float32Array(bones×4), hip: [x, y, z] }   the game's sample
//   rootAt(anim, clip, t) → [x, z]   the clip's ground travel at t (the game's root)
//   STAND: { from, spans }   where a figure's own file holds a stand at ease: the victory clip starts and ends
//     settled on its feet, hands at its sides (frames 218 … 256, then 0 … 17: the clip's end runs into its start)
//   standClip(anim, { name = 'stand', from, spans, prefix, hips }) → THREE.AnimationClip   those keys, forth
//     and back, closed on its first key: a loop of the game's own recorded stand, nothing posed here
//   toClip(anim, name, { prefix = 'mixamorig', hips = true }) → THREE.AnimationClip
//     (the prefix as GLTFLoader names the bones: three drops the ':' a track path can't hold)
//     a quaternion track a bone and, with `hips`, the hips' height (in place: x and z held at 0,
//     the travel is the rules' to move, as the game moves a fighter)

export function readAnim(buffer) {
  const bytes = buffer instanceof ArrayBuffer ? buffer : buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  const view = new DataView(bytes);
  const magic = String.fromCharCode(...new Uint8Array(bytes, 0, 4));
  if (magic !== 'ANIM') throw new Error('not a Seven Forms clip file');
  const length = view.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 8, length)));
  const base = 8 + length;
  const nb = head.bones.length;
  const clips = {};
  for (const c of head.clips) {
    clips[c.name] = {
      name: c.name, dur: c.dur, n: c.n, end: c.end,
      left: Array.isArray(c.left) ? c.left.filter((r) => Array.isArray(r) && r.length === 2 && r[0] <= r[1]) : [],
      hp: new Float32Array(bytes, base + c.hp, c.n * 3),
      root: new Float32Array(bytes, base + c.root, c.n * 2),
      q: new Int16Array(bytes, base + c.q, c.n * nb * 4),
    };
  }
  return { fps: head.fps, bones: head.bones, clips };
}

export function leftHolds(clip, t, fps = 30) {
  const k = Math.round(t * fps);
  return (clip?.left ?? []).some(([a, b]) => k >= a && k <= b);
}

const frameAt = (anim, clip, t) => {
  const f = Math.min(Math.max(t * anim.fps, 0), clip.n - 1);
  const i = Math.min(Math.floor(f), clip.n - 2);
  return [i, f - i];
};

export function sampleAnim(anim, clip, t, out = { q: new Float32Array(anim.bones.length * 4), hip: [0, 0, 0] }) {
  const [i, a] = frameAt(anim, clip, t);
  const span = anim.bones.length * 4, q = clip.q, at = i * span, next = at + span;
  for (let k = 0; k < span; k += 4) {
    const x = q[at + k] + (q[next + k] - q[at + k]) * a;
    const y = q[at + k + 1] + (q[next + k + 1] - q[at + k + 1]) * a;
    const z = q[at + k + 2] + (q[next + k + 2] - q[at + k + 2]) * a;
    const w = q[at + k + 3] + (q[next + k + 3] - q[at + k + 3]) * a;
    const s = 1 / (Math.hypot(x, y, z, w) || 1);
    out.q[k] = x * s; out.q[k + 1] = y * s; out.q[k + 2] = z * s; out.q[k + 3] = w * s;
  }
  for (let k = 0; k < 3; k++) out.hip[k] = clip.hp[i * 3 + k] + (clip.hp[i * 3 + 3 + k] - clip.hp[i * 3 + k]) * a;
  return out;
}

export function rootAt(anim, clip, t) {
  const [i, a] = frameAt(anim, clip, t);
  return [clip.root[i * 2] + (clip.root[i * 2 + 2] - clip.root[i * 2]) * a, clip.root[i * 2 + 1] + (clip.root[i * 2 + 3] - clip.root[i * 2 + 1]) * a];
}

export function toClip(anim, name, { prefix = 'mixamorig', hips = true } = {}) {
  const clip = anim.clips[name];
  if (!clip) throw new Error('no clip ' + name);
  const nb = anim.bones.length;
  const times = Float32Array.from({ length: clip.n }, (_, i) => i / anim.fps);
  const tracks = anim.bones.map((bone, b) => {
    const values = new Float32Array(clip.n * 4);
    for (let i = 0; i < clip.n; i++) {
      const at = (i * nb + b) * 4;
      const x = clip.q[at], y = clip.q[at + 1], z = clip.q[at + 2], w = clip.q[at + 3];
      const s = 1 / (Math.hypot(x, y, z, w) || 1);
      values.set([x * s, y * s, z * s, w * s], i * 4);
    }
    return new THREE.QuaternionKeyframeTrack(`${prefix}${bone}.quaternion`, times, values);
  });
  if (hips) {
    const values = new Float32Array(clip.n * 3);
    for (let i = 0; i < clip.n; i++) values[i * 3 + 1] = clip.hp[i * 3 + 1];
    tracks.push(new THREE.VectorKeyframeTrack(`${prefix}Hips.position`, times, values));
  }
  return new THREE.AnimationClip(name, clip.dur, tracks);
}

// The files hold fight clips and no idle. The victory clip begins and ends on
// the same settled stand, 1.3 s of it at the end and 0.6 s at the start, the
// end running into the start (no bone turns a degree between two of those
// keys): played forth and then back they are a stand that loops with no seam.
export const STAND = Object.freeze({ from: 'victory', spans: Object.freeze([Object.freeze([218, 256]), Object.freeze([0, 17])]) });

export function standFrames({ spans = STAND.spans } = {}) {
  const forth = spans.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i));
  return [...forth, ...forth.slice(1, -1).reverse(), forth[0]];
}

export function standClip(anim, { name = 'stand', from = STAND.from, spans = STAND.spans, prefix = 'mixamorig', hips = true } = {}) {
  const clip = anim.clips[from];
  if (!clip) throw new Error('no clip ' + from);
  const frames = standFrames({ spans });
  if (frames.some((f) => f < 0 || f >= clip.n)) throw new Error('a stand frame outside ' + from);
  const nb = anim.bones.length;
  const times = Float32Array.from(frames, (_, i) => i / anim.fps);
  const tracks = anim.bones.map((bone, b) => {
    const values = new Float32Array(frames.length * 4);
    frames.forEach((f, i) => {
      const at = (f * nb + b) * 4;
      const x = clip.q[at], y = clip.q[at + 1], z = clip.q[at + 2], w = clip.q[at + 3];
      const s = 1 / (Math.hypot(x, y, z, w) || 1);
      values.set([x * s, y * s, z * s, w * s], i * 4);
    });
    return new THREE.QuaternionKeyframeTrack(`${prefix}${bone}.quaternion`, times, values);
  });
  if (hips) {
    const values = new Float32Array(frames.length * 3);
    frames.forEach((f, i) => { values[i * 3 + 1] = clip.hp[f * 3 + 1]; });
    tracks.push(new THREE.VectorKeyframeTrack(`${prefix}Hips.position`, times, values));
  }
  return new THREE.AnimationClip(name, (frames.length - 1) / anim.fps, tracks);
}
