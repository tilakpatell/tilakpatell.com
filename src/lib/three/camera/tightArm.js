// The camera in rooms an arm's length wide (a ship's corridor, a motorhome's aisle): over the right shoulder of the
// one you play, or out of their eyes, and from one to the other in a quarter of a second
// (docs/superpowers/specs/2026-12-19-ship-interior-camera-1st-3rd-person.md, its own copy kept by the lane).
// soldier.js's arm, cast as five rays (its middle and four round it a hand's width out, so a wall a single ray
// misses at the lens's edge is met), pulled in at once on a wall and let out again over TIGHT.out seconds; never
// nearer the floor than TIGHT.floor nor the ceiling than TIGHT.ceil; squeezed shorter than `minDist`, it is out of
// their eyes until the wall lets it go. Pure: plain vectors in, a pose out; the room's cast is the caller's.
//
//   TIGHT: right (m, the shoulder's offset), up (m, over the shoulder), open and tight (the arm's length in a room
//     and in a corridor), minDist (nearer than this the camera is at the eyes), squeeze (nearer than this the one
//     you play is out of the picture), floor, ceil (the least gap to either), ray (the four rays' offset), out (s,
//     the arm's ease back out), blend (s, eyes and shoulder end to end), pitch [lo, hi] (radians, + up)
//   armRows(dist) → soldier.js's rows for an arm `dist` long, in at once and out over TIGHT.out
//   rayHit(clear, from, dir, len, steps) → metres down a ray to where clear(a, b) first fails, or null
//   castFive(cast, from, dir, len, r) → the nearest of the five rays' hits, or null
//   tightPose({ feet, yaw, pitch, pivot, dist, minDist, floorY, ceilY, cast, dt, memo }) →
//     { pos, look, arm, squeezed, close }: yaw as the rooms' walker turns (0 looks along −z), pitch + up; arm: the
//     pivot to the lens (the shoulder's offset in it); squeezed: under minDist (go to the eyes); close: under
//     TIGHT.squeeze (leave the body out); a new room's `dist` is eased to over TIGHT.out, a wall is met at once
//   eyePose({ feet, yaw, pitch, eye, floorY, ceilY }) → { pos, look }
//   stepBlend(k, first, dt) → 0 behind, 1 at the eyes: linear over TIGHT.blend (viewMode.js's mixPose smooths it)
//   clampPitch(p) → p within TIGHT.pitch
//   createTightMemo()
import { createSoldierMemo, soldierPose, SHOULDER } from './soldier';

const RAD = Math.PI / 180;
export const TIGHT = Object.freeze({
  right: 0.42,
  up: 0.18,
  open: 2.15,
  tight: 1.35,
  minDist: 0.45,
  squeeze: 0.55,
  floor: 0.18,
  ceil: 0.14,
  ray: 0.12,
  out: 0.18,
  blend: 0.25,
  pitch: Object.freeze([-55 * RAD, 65 * RAD]),
});

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fin = (v) => Number.isFinite(v);

export const clampPitch = (p) => clamp(fin(p) ? p : 0, TIGHT.pitch[0], TIGHT.pitch[1]);

// (blendIn at a rate that closes the gap in a frame: in at once; blendOut 1/τ, so e⁻¹ of the gap is left after TIGHT.out)
export const armRows = (dist) => ({
  soldier: { maxPitch: TIGHT.pitch[1] / RAD, arm: dist, reducedArm: null, collision: { padding: 0.06, blendIn: 1e4, blendOut: 1 / TIGHT.out }, cull: { stand: 0 } },
});

export function rayHit(clear, from, dir, len, steps = 10) {
  const at = (t) => [from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t];
  if (clear(from, at(len))) return null;
  let lo = 0;
  let hi = len;
  for (let i = 0; i < steps; i++) {
    const m = (lo + hi) / 2;
    if (clear(from, at(m))) lo = m;
    else hi = m;
  }
  return lo;
}

// (the four round the middle: to either side of the arm over the ground, and above and below it)
export function castFive(cast, from, dir, len, r = TIGHT.ray) {
  const h = Math.hypot(dir[0], dir[2]);
  const side = h > 1e-6 ? [dir[2] / h, 0, -dir[0] / h] : [1, 0, 0];
  const up = [dir[1] * side[2] - dir[2] * side[1], dir[2] * side[0] - dir[0] * side[2], dir[0] * side[1] - dir[1] * side[0]];
  let near = null;
  for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
    const o = [from[0] + side[0] * a + up[0] * b, from[1] + side[1] * a + up[1] * b, from[2] + side[2] * a + up[2] * b];
    const hit = cast(o, dir, len);
    if (fin(hit) && (near === null || hit < near)) near = hit;
  }
  return near;
}

export function createTightMemo() {
  return { soldier: createSoldierMemo(), dist: null };
}

export function tightPose({ feet, yaw = 0, pitch = 0, pivot = 1.6, dist = TIGHT.tight, minDist = TIGHT.minDist, floorY = -Infinity, ceilY = Infinity, cast = null, dt = 0, memo = createTightMemo() }) {
  const p = clampPitch(pitch);
  // (soldier.js looks along [sin y, 0, cos y], the walker along [−sin y, 0, −cos y]: half a turn apart; its shoulder is
  // SHOULDER to the right, the rest of TIGHT.right is its pivot moved over by as much)
  const sy = yaw + Math.PI;
  const extra = TIGHT.right - SHOULDER;
  const at = [feet[0] + Math.cos(yaw) * extra, feet[1], feet[2] - Math.sin(yaw) * extra];
  // (a room of another length: the arm eased to it over TIGHT.out, not cut, so a door crossed is not a jump; only a
  // wall pulls it in at once)
  memo.dist = fin(memo.dist) && dt > 0 ? memo.dist + (dist - memo.dist) * (1 - Math.exp(-dt / TIGHT.out)) : fin(memo.dist) ? memo.dist : dist;
  const castArm = cast ? (from, dir, len) => castFive(cast, from, dir, len) : null;
  const pose = soldierPose({ at }, armRows(memo.dist), { yaw: sy, pitch: p, height: pivot, side: 1, dt, castArm, memo: memo.soldier });
  const pos = [...pose.at];
  pos[1] = clamp(pos[1], floorY + TIGHT.floor, Math.max(floorY + TIGHT.floor, ceilY - TIGHT.ceil));
  const look = [pos[0] + (pose.lookAt[0] - pose.at[0]), pos[1] + (pose.lookAt[1] - pose.at[1]), pos[2] + (pose.lookAt[2] - pose.at[2])];
  return { pos, look, arm: pose.arm, squeezed: pose.arm < minDist, close: pose.arm < TIGHT.squeeze };
}

export function eyePose({ feet, yaw = 0, pitch = 0, eye = 1.62, floorY = -Infinity, ceilY = Infinity }) {
  const y = clamp(feet[1] + eye, floorY + TIGHT.floor, Math.max(floorY + TIGHT.floor, ceilY - TIGHT.ceil));
  const c = Math.cos(pitch);
  const pos = [feet[0], y, feet[2]];
  return { pos, look: [pos[0] - Math.sin(yaw) * c, y + Math.sin(pitch), pos[2] - Math.cos(yaw) * c] };
}

export function stepBlend(k, first, dt) {
  const to = first ? 1 : 0;
  const now = fin(k) ? k : to;
  if (!(dt > 0)) return now;
  const step = dt / TIGHT.blend;
  return now < to ? Math.min(to, now + step) : Math.max(to, now - step);
}
