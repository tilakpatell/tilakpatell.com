// Hogwarts’ landing (docs/architecture/worlds.md, “The landing”): the ship you flew in on from the
// universe map, brought down into the grounds live, as the world draws it, from the moment it breaks
// out of the cloud to the moment you stand beside it. Two ways down:
//   smooth  flown down out of the south over the lake, slowed to a hover over the Quidditch pitch,
//           turned to face the castle and set down on its gear;
//   crash   come in too fast and out of hand: falling, rolling and smoking out of the east over the
//           lake, into the field north of the pitch, a bounce, a long plough and a slew round to rest.
// The engine is the site’s (lib/landing.js: the crash simulated on the grounds’ own heights,
// world/terrain.js; the smooth one flown through waypoints; the camera’s chase and its glide round
// to you); these are Hogwarts’ numbers in it: where it strikes, the waypoints, the camera, and where
// you stand, the walk’s own first frame (rules/behind.js, as shared/cutscene.js’s openingPose takes
// it), so the hand-over has no jump. Pure.
//
// The ship’s frame: its origin is the bottom of its hull under the hull’s middle; heading, pitch and
// bank are three’s ‘YXZ’ turns of a ship whose nose is −z (world/landing.js turns the model so).
//
//   landingPlan(outcome) → { outcome, T, step, ship[], camera[], walker: { at: [x, z], yaw }, rest,
//     impact, still } (null for an outcome it has no way down for)
//     ship[i]: { at, heading, pitch, bank, gear, speed } and camera[i]: { at, look, fov }, every `step`
//     seconds from 0 (out of the cloud) to T (yours); impact: the blow’s time (crash), still: when it stops
//   landingAt(plan, t) → { ship, camera } at t, blended between steps and held past the ends; the
//     camera with its shake in it
//   smokeAt(plan, t), dustAt(plan, t) → [{ at, size, opacity, turn }] the puffs now: the smoke it
//     trails and the column off the wreck (on past T, thinning), the earth it throws up, the downwash
//   scarOf(plan) → [{ at: [x, y, z], t }] the furrow’s line along the ground from the blow, each point
//     with the time the ship ploughed it (empty for a set-down)
//   solidsOf(plan) → [{ at: [x, z], r }] the ship where it came to rest, as the walk’s circles
//   LIFT, MIDDLE, SPAN, LONG; landing: all of it, as lib/three/landing.js draws it

import { FALCON, headingOf, makeLanding } from '../../../lib/landing';
import { heightAt } from '../world/terrain';
import { BEHIND, behindOf } from './behind';
import { WALK } from './walk';

// its gear holds its hull this high over the ground; the hull’s middle is MIDDLE over its bottom;
// the saucer’s half-width and the nose’s and tail’s reach from the middle (the stock Falcon’s, m)
export const LIFT = FALCON.lift;
export const MIDDLE = FALCON.middle;
export const SPAN = FALCON.span;
export const LONG = FALCON.long;
const FOV = 55; // (module.js’s camera)
const CASTLE = [-6, -40];
const UP = [0, 1, 0];

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth01 = (k) => {
  const u = clamp(k, 0, 1);
  return u * u * (3 - 2 * u);
};
const mix = (a, b, k) => a + (b - a) * k;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

// ── where you stand: off the ship toward the castle, a little round, facing it with the ship to the
// right of the middle of the picture; and the walk’s first frame from behind you there
const STAND = { off: 34, round: 0.5, look: -0.32 };
function standBy(rest) {
  const toCastle = headingOf(-(CASTLE[0] - rest[0]), -(CASTLE[1] - rest[2])); // (the heading that points at the castle)
  const way = toCastle + STAND.round;
  const at = [rest[0] - Math.sin(way) * STAND.off, rest[2] - Math.cos(way) * STAND.off];
  // (facing the ship, turned a little so it sits right of the middle)
  const yaw = headingOf(rest[0] - at[0], rest[2] - at[1]) + STAND.look;
  return { at, yaw };
}
// your eye where you stand, looking level along your way: where the walk leaves the camera, which the
// figure's draw (play/you.js's frame) takes back behind you, to walkerView; the landing ends here, so
// the draw does the same to its last frames as to the walk's first
export function eyeView({ at, yaw }) {
  const eye = [at[0], heightAt(at[0], at[1]) + WALK.eye, at[1]];
  return { at: eye, look: [eye[0] - Math.sin(yaw) * 10, eye[1], eye[2] - Math.cos(yaw) * 10], fov: FOV };
}
export function walkerView(you) {
  const { at: eye } = eyeView(you);
  const v = behindOf(eye, [-Math.sin(you.yaw), 0, -Math.cos(you.yaw)], UP, { floorAt: heightAt }, BEHIND.foot);
  return { at: v.pos, look: v.look, fov: FOV };
}
const stand = (rest) => {
  const walker = standBy(rest);
  return { walker, end: eyeView(walker) };
};

// ── the crash: out of the cloud 300 m over the ground going [−64, −26, −7] m/s, out of the east over
// the lake, and first striking the field north of the pitch, on the lake side; the camera close on it
// out of the cloud, then falling behind (by the blow it is eighty metres or so back), and watching the
// rest from off to the side of the plough, up, ahead of where it stops
const crash = {
  hit: [430, -186],
  out: 300,
  v: [-64, -26, -7],
  camera: ({ impact, rest, way, right }) => ({
    back: (t) => 26 + Math.min(t, impact),
    up: (t) => 14 + 1.5 * Math.min(t, impact),
    side: (t) => -5 - 2 * Math.min(t, impact),
    w: (t) => mix(5, 3.4, smooth01(t / impact)),
    watch: { at: impact, spot: add(add(add(rest, right, -46), way, -30), UP, 22), w: 0.75 },
    fov: 52,
  }),
};

// ── the smooth one: flown through its waypoints, out of the south over the lake and onto the pitch ──
const PITCH_Y = 8;
const REST = [296, PITCH_Y + LIFT, -45];
const WEST = Math.PI / 2;
const smooth = {
  keys: [
    { t: 0, at: [255, 212, 480], v: [-6, -50, -120] },
    { t: 1.25, at: [266, 152, 330], v: [8, -48, -122] },
    { t: 2.75, at: [279, 80, 140], v: [10, -40, -122] },
    { t: 4.25, at: [293, 36, 0], v: [4, -21, -58], heading: -0.07, pitch: -0.28 },
    { t: 5.15, at: [295.5, 18, -40], v: [1, -3, -20], heading: 0.7, pitch: -0.05 },
    { t: 5.75, at: [REST[0], PITCH_Y + 7, REST[2]], v: [0, -1.5, 0], heading: WEST - 0.45, pitch: 0.04, bank: 0, throttle: 0.5 },
    { t: 6.6, at: REST, v: [0, 0, 0], heading: WEST, pitch: 0, bank: 0, throttle: 0.2 },
    { t: 12, at: REST, v: [0, 0, 0], heading: WEST, pitch: 0, bank: 0, throttle: 0 },
  ],
  down: 6.6,
  gear: [5.0, 0.9],
  pad: PITCH_Y,
  camera: () => ({
    back: (t) => 40 + 0.5 * t,
    up: (t) => 10 + 0.6 * t,
    side: (t) => 4 + 2.5 * t,
    w: (t) => mix(5, 2.6, smooth01(t / 6)),
    watch: { at: 6.2, spot: [324, 15, -20], w: 0.9 },
    fov: 52,
  }),
};

export const landing = makeLanding({ ground: heightAt, scale: 1, stand, crash, smooth });
export const { GLIDE, landingPlan, landingAt, shakeAt, smokeAt, cloudAt, dustAt, scarOf, solidsOf } = landing;
