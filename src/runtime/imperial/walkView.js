// The Star Destroyer walked from behind the one walked, or out of his own eyes (P, kept for the
// visit: lib/viewMode.js's keptView). The camera's math is the site's own and is not copied here:
// the arm over the shoulder is lib/three/camera/soldier.js's soldierPose, its wall the cluster cast
// of lib/three/camera/armCast.js, the blend and the two poses lib/viewMode.js's, the eye ahead of
// the face lib/three/firstPerson.js's EYE. This holds the tour's numbers and joins them. Pure.
//
// The eye is the walker (./tour.js walks a room's camera as his eye, at ./people.js's height):
// the arm hangs from his shoulder, under the eye, and swings out behind and to his right. What is
// solid to it is what he cannot walk into: past his walked floor's bounds or off its `walkable`
// (a wall, a closed door, a fitting, a pit's lip, a fighter on its rack), so the camera is never
// anywhere he could not stand. It is pulled in at once and let out again over about 0.18 s; pulled
// in shorter than `squeeze` (his back to a wall) it goes to his eyes until there is room again.
// It is never nearer the floor under it than 0.18 m nor the room's ceiling than 0.14 m.
//
//   WALK_VIEW: { arm, tight, side, up, shoulder, pitch, squeeze, rate, out, turn }
//   TIGHT: the rooms the short arm is used in (the lift's car)
//   ceilingOf(room, rooms) → the room's ceiling in its own metres (its floor and the plan's height)
//   solidOf(floor) → (x, y, z) → bool   what the arm may not enter: the walked floor's outside
//   thirdPose({ eye, yaw, pitch, eyeUp, solid, floorAt, ceiling, arm, dt, memo }) →
//     { at, lookAt, arm, squeezed }   yaw and pitch the eye's (a three camera's rotation.y and .x)
//   eyePose(eye, yaw, pitch) → { pos, look }   the camera at the eye (lib/viewMode's eyesPose)
//   stepBlend(k, { first, squeezed, dt, reduced }) → 0 behind … 1 at the eyes
//   bodyAt(eye, yaw, eyeUp, k) → [x, y, z]   where his feet stand: under the eye, set back EYE
//     as the camera nears his eyes, so the eye is ahead of his face
//   facingOf({ yaw, look, heading, moving, k }) → the yaw his body turns toward: the look out of
//     his eyes, the way he walks from behind, and where he stood when he stands
//   turnYaw(from, to, dt, rate) → a yaw a frame on
//   cineOf({ onFoot, holo, gliding, held, duel }) → whether the camera is someone else's this
//     frame (a view not walked, the tactical plot and its glide, an add-on holding the walker:
//     the Emperor's call, kneel and all, which keeps its own `state.view`; the training duel)

import { castCluster, clampHeight, ARM_CAST } from '../../lib/three/camera/armCast';
import { createSoldierMemo, soldierPose } from '../../lib/three/camera/soldier';
import { EYE } from '../../lib/three/firstPerson';
import { easeView, eyesPose } from '../../lib/viewMode';

const DEG = Math.PI / 180;
export const WALK_VIEW = Object.freeze({
  // metres behind in an open room, and in a tight one
  arm: 2.15,
  tight: 1.35,
  // metres to his right, and over his shoulder
  side: 0.42,
  up: 0.18,
  // (hand: his shoulder under his eye)
  shoulder: 0.27,
  // the look's least and most, from behind
  pitch: Object.freeze([-55 * DEG, 65 * DEG]),
  // an arm pulled in shorter than this goes to his eyes
  squeeze: 0.55,
  // the blend a second: a quarter of a second from one view to the other
  rate: 12,
  // the arm let back out a second once clear (0.18 s); pulled in at once
  out: 1 / 0.18,
  // (hand: radians a second his body turns toward the way he walks)
  turn: 9,
});
export const TIGHT = Object.freeze(['lift']);

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// soldier.js's rows, the tour's: the arm, the cast's padding, pulled in at once and let out slowly
const rowsOf = (arm) => ({
  soldier: { maxPitch: 65, arm, reducedArm: null, collision: { padding: ARM_CAST.radius, blendIn: 120, blendOut: WALK_VIEW.out }, cull: { stand: WALK_VIEW.squeeze } },
});

export { createSoldierMemo };

export function ceilingOf(room, rooms = {}) {
  const tall = room?.ceiling ?? rooms[room?.id]?.size?.[1];
  return Number.isFinite(tall) ? (room.floor ?? 0) + tall : null;
}

export function solidOf(floor) {
  const [left, right, front, rear] = floor?.bounds ?? [-Infinity, Infinity, -Infinity, Infinity];
  const walkable = floor?.walkable;
  return (x, _y, z) => x < left || x > right || z < front || z > rear || (walkable ? !walkable(x, z) : false);
}

export function thirdPose({ eye, yaw = 0, pitch = 0, eyeUp, solid = null, floorAt = null, ceiling = null, arm = WALK_VIEW.arm, dt = 0, memo = createSoldierMemo() }) {
  const feet = [eye[0], eye[1] - eyeUp, eye[2]];
  const pose = soldierPose({ at: feet }, rowsOf(arm), {
    // (soldier.js's yaw 0 looks along +z; a camera's along −z)
    yaw: yaw + Math.PI,
    pitch: clamp(pitch, WALK_VIEW.pitch[0], WALK_VIEW.pitch[1]),
    height: eyeUp - WALK_VIEW.shoulder + WALK_VIEW.up,
    shoulder: WALK_VIEW.side,
    dt,
    castArm: solid ? (from, dir, len) => castCluster(solid, from, dir, len) : null,
    memo,
  });
  const ground = floorAt ? floorAt(pose.at[0], pose.at[2]) : feet[1];
  const y = clampHeight(pose.at[1], Number.isFinite(ground) ? ground : feet[1], ceiling);
  const lift = y - pose.at[1];
  return { at: [pose.at[0], y, pose.at[2]], lookAt: [pose.lookAt[0], pose.lookAt[1] + lift, pose.lookAt[2]], arm: pose.arm, squeezed: pose.arm < WALK_VIEW.squeeze };
}

export const eyePose = (eye, yaw = 0, pitch = 0) => eyesPose(eye, yaw + Math.PI, pitch);

export function stepBlend(k, { first = false, squeezed = false, dt = 0, reduced = false } = {}) {
  const eyes = Boolean(first || squeezed);
  return reduced ? (eyes ? 1 : 0) : easeView(k, eyes, dt, WALK_VIEW.rate);
}

export function bodyAt(eye, yaw = 0, eyeUp = 0, k = 0) {
  const back = EYE * clamp(k, 0, 1);
  // (a camera's yaw looks along (−sin, −cos): back is the other way)
  return [eye[0] + Math.sin(yaw) * back, eye[1] - eyeUp, eye[2] + Math.cos(yaw) * back];
}

export function facingOf({ yaw = null, look = 0, heading = null, moving = false, k = 0 } = {}) {
  if (k > 0.5 || yaw == null) return look;
  if (moving && heading != null) return heading;
  return yaw;
}

export function turnYaw(from, to, dt = 0, rate = WALK_VIEW.turn) {
  if (!Number.isFinite(from)) return to;
  const step = wrap(to - from);
  const most = Math.max(0, rate * dt);
  return Math.abs(step) <= most ? to : wrap(from + Math.sign(step) * most);
}

export const cineOf = ({ onFoot = true, holo = false, gliding = false, held = false, duel = false } = {}) => !onFoot || Boolean(holo || gliding || held || duel);
