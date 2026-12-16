// A looping clip whose last frame is not its first hitches once a cycle:
// the census of 16 December 2026 measured the Invincible cast's walk 17° and
// run 15° apart at the knee, and Luke's walk 6°. closeLoop eases the clip's
// tail onto its first frame, bone by bone, over its last fifth (at most 0.25
// s), so the cycle runs on without a jump; the start of the cycle, every
// position track (a clip that travels) and a track with fewer than three keys
// in that tail (a pose and a key or two: a move, not a cycle) are left as they were.
//
//   loopGap(clip) → { degrees, bone }: the worst turn between a clip's first and last frame
//   closeLoop(clip, { tolerance = 3, most = 90 }) → whether it changed anything:
//     the rotations parted by more than `tolerance` and no more than `most`
//     degrees eased in place (idempotent: a clip that loops is left alone)
import * as THREE from 'three';

const a = new THREE.Quaternion();
const b = new THREE.Quaternion();
const c = new THREE.Quaternion();
const DEG = 180 / Math.PI;

const rotations = (clip) => clip.tracks.filter((t) => t.name.endsWith('.quaternion') && t.times.length > 1);

export function loopGap(clip) {
  let degrees = 0;
  let bone = null;
  for (const t of rotations(clip)) {
    const n = t.values.length;
    a.fromArray(t.values, 0);
    b.fromArray(t.values, n - 4);
    const d = a.angleTo(b) * DEG;
    if (d > degrees) [degrees, bone] = [d, t.name.slice(0, -'.quaternion'.length)];
  }
  return { degrees, bone };
}

export function closeLoop(clip, { tolerance = 3, most = 90 } = {}) {
  if (!clip?.tracks) return false;
  const span = Math.min(0.25, clip.duration * 0.2);
  let changed = false;
  for (const t of rotations(clip)) {
    const v = t.values;
    const n = t.times.length;
    a.fromArray(v, 0);
    b.fromArray(v, (n - 1) * 4);
    // (over `most` apart is another pose, not a seam: the B2's menu idle turns its hand 178°, and easing that would spin it)
    const gap = a.angleTo(b) * DEG;
    if (gap <= tolerance || gap > most) continue;
    const end = t.times[n - 1];
    // (a sparse track, a pose and a key or two, is a move, not a cycle with a seam: left alone)
    if (t.times.filter((x) => end - x <= span).length < 3) continue;
    for (let i = 0; i < n; i++) {
      const left = end - t.times[i];
      if (left > span) continue;
      // smoothstep from nothing where the tail starts to all of it at the last key
      const x = 1 - left / span;
      const w = x * x * (3 - 2 * x);
      c.fromArray(v, i * 4);
      // (toward the start's sign on the same side, never the long way round)
      if (c.dot(a) < 0) c.set(-c.x, -c.y, -c.z, -c.w);
      c.slerp(a, w);
      c.toArray(v, i * 4);
    }
    changed = true;
  }
  return changed;
}
