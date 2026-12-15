import * as THREE from 'three';

// The owner's Seven Forms duel game's clips ("Mixamo animations (Adobe),
// from the owner's Seven Forms duel game"), read as the game reads them and
// handed to three as AnimationClips, so the site's mixers play them on the
// game's own models (public/models/seven-forms/). Nothing here poses a bone
// of its own: each key is the game's recorded rotation, set on the bone of
// the same name, and the hips' height, as the game's applyPose does.
//
// The file (`.anim`): "ANIM", a u32 header length, a JSON header
// { fps, bones: [22 names, no "mixamorig:"], clips: [{ name, dur, n, hp, root, q, end }] },
// then for each clip at its byte offsets (after the header): `hp` the hips'
// position (n × 3 float32), `root` the ground travel (n × 2 float32, x and z)
// and `q` each bone's local rotation (n × bones × 4 int16, over 32767).
//
//   readAnim(buffer) → { fps, bones, clips: { name → { name, dur, n, end, hp, root, q } } }
//   sampleAnim(anim, clip, t, out?) → { q: Float32Array(bones×4), hip: [x, y, z] }   the game's sample
//   rootAt(anim, clip, t) → [x, z]   the clip's ground travel at t (the game's root)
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
      hp: new Float32Array(bytes, base + c.hp, c.n * 3),
      root: new Float32Array(bytes, base + c.root, c.n * 2),
      q: new Int16Array(bytes, base + c.q, c.n * nb * 4),
    };
  }
  return { fps: head.fps, bones: head.bones, clips };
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
