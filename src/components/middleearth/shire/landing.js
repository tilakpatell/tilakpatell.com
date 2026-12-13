// The Shire’s landing (docs/architecture/worlds.md, “Hobbiton”): the ship you flew in on from the
// universe map, brought down into Hobbiton live, as the world draws it, from the moment it breaks out
// of the cloud to the moment you stand by it. The engine is the site’s (lib/landing.js: the crash
// simulated on the Shire’s own heights, the smooth one flown through waypoints, the camera’s chase and
// its glide round to you); these are the Shire’s numbers in it. Both come in out of the south-east
// over the wooded hills, the sun at your back, into the meadow south of the stream, east of the Green
// Dragon: Hobbiton across the water, the mill, the bridge and the Hill with Bag End’s door on it.
//   smooth  slowed to a hover over the meadow and set down on its gear, nose to the Hill;
//   crash   too fast and out of hand: falling and smoking over the hills, striking their foot, a
//           bounce, a plough down the meadow and a slew round to rest short of the stream.
// The ship is the stock Falcon at SCALE (a hobbit is a metre high, and the Shire a hundred and thirty
// metres across). You stand off its side, looking across the water at the Hill with the wreck on the
// right of the picture: the walk’s own first frame (walkView, scene.js’s camera), so the hand-over has
// no jump. Pure.
//
//   landing: lib/landing.js’s makeLanding for the Shire (landingPlan(outcome) → a plan whose walker
//     is { at: [x, z], yaw, face }: face the hobbit’s, yaw the walk camera’s), as lib/three/landing.js
//     draws it
//   SCALE (the meadow it comes down in is kept clear of oaks: rules.js’s LANDING_LANE)
//   walkView({ x, z, face }, pitch) → { at, look, fov }: the walk camera behind a hobbit standing there
//     (at the walk’s own pitch, or `pitch`)
//   LOOK: the camera’s pitch as the landing hands you the walk, level enough to see the Hill

import { headingOf, makeLanding } from '../../../lib/landing';
import { WALK_CAM, WORLD, behindYaw, groundY } from './rules';

export const SCALE = 0.4;
const UP = [0, 1, 0];
// where you look from beside the ship: Bag End’s door, across the water
const LOOK_TO = [-18, -17];
// how far the wreck stands ahead of you and to your right as you look there (m)
const OFF = { ahead: 8, right: 7.5 };
// (the walk’s own pitch looks down at you: from the meadow the Hill would be over the top of the picture)
export const LOOK = 0.14;

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth01 = (k) => {
  const u = clamp(k, 0, 1);
  return u * u * (3 - 2 * u);
};
const mix = (a, b, k) => a + (b - a) * k;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

// the camera kept a little over the ground in Hobbiton, and over the woods' crowns on the hills round it
// (scene.js's rim of oaks, from four metres past the walk's edge, up to eleven metres tall)
const WOODS = { from: WORLD.radius, full: WORLD.radius + 4, over: 14, low: 1.2 };
function above(x, z) {
  const k = smooth01((Math.hypot(x, z) - WOODS.from) / (WOODS.full - WOODS.from));
  return groundY(x, z) + mix(WOODS.low, WOODS.over, k);
}

export function walkView({ x, z, face }, pitch = WALK_CAM.pitch) {
  const yaw = behindYaw(face);
  const dist = WALK_CAM.dist * WALK_CAM.back;
  const y = groundY(x, z) + WALK_CAM.eye;
  const at = [x + Math.sin(yaw) * Math.cos(pitch) * dist, y + Math.sin(pitch) * dist, z + Math.cos(yaw) * Math.cos(pitch) * dist];
  at[1] = Math.max(at[1], groundY(at[0], at[2]) + 0.6);
  return { at, look: [x, y, z], fov: WALK_CAM.lens.walk };
}

// off the ship’s side, the wreck ahead and to the right of you as you look across the water at Bag End
function stand(rest) {
  const d = [LOOK_TO[0] - rest[0], LOOK_TO[1] - rest[2]];
  const l = Math.hypot(d[0], d[1]);
  const f = [d[0] / l, d[1] / l];
  const right = [-f[1], f[0]];
  const at = [rest[0] - f[0] * OFF.ahead - right[0] * OFF.right, rest[2] - f[1] * OFF.ahead - right[1] * OFF.right];
  const face = Math.atan2(-f[1], f[0]); // (the hobbit’s: he faces (cos, −sin))
  const walker = { at, yaw: headingOf(f[0], f[1]), face };
  return { walker, end: walkView({ x: at[0], z: at[1], face }, LOOK) };
}

// ── the crash: out of the cloud 110 m over the ground, out of the south-east over the hills and
// steeply down, first striking at their foot and ploughing on down the meadow; the camera close
// behind it out of the cloud, falling behind (over the woods on the hills: `above`), and watching the
// rest from back up the plough, off to its left, a few metres up
const crash = {
  hit: [54, 42],
  out: 110,
  v: [-16, -22, -12],
  camera: ({ impact, rest, way, right }) => ({
    back: (t) => 13 + 0.6 * Math.min(t, impact),
    up: (t) => 7 + 1.4 * Math.min(t, impact),
    side: (t) => -2 - 0.8 * Math.min(t, impact),
    w: (t) => mix(5, 3.4, smooth01(t / impact)),
    watch: { at: impact, spot: add(add(add(rest, right, -6), way, -12), UP, 6), w: 0.8 },
    fov: 50,
  }),
};

// ── the smooth one: over the hills out of the south-east, slowed to a hover over the meadow and set
// down, its nose turned to the Hill ──
const PAD = [38, 30];
const PAD_Y = groundY(...PAD);
const HEAD = headingOf(-1, -0.8); // (nose to the north-west: the Hill)
const REST = [PAD[0], PAD_Y + SCALE * 1.1, PAD[1]];
const smooth = {
  keys: [
    { t: 0, at: [100, 96, 84], v: [-14, -17, -12] },
    { t: 1.5, at: [80, 71, 67], v: [-13, -16, -11] },
    { t: 3, at: [63, 46, 53], v: [-11, -14, -9] },
    { t: 4.3, at: [52, 26, 43], v: [-7, -10, -6], pitch: -0.15 },
    { t: 5.3, at: [44, 11, 35], v: [-3, -4, -2.5], heading: HEAD - 0.3, pitch: -0.04 },
    { t: 6.0, at: [PAD[0], PAD_Y + 2.5, PAD[1]], v: [0, -0.8, 0], heading: HEAD - 0.1, pitch: 0.02, bank: 0, throttle: 0.5 },
    { t: 6.8, at: REST, v: [0, 0, 0], heading: HEAD, pitch: 0, bank: 0, throttle: 0.2 },
    { t: 12, at: REST, v: [0, 0, 0], heading: HEAD, pitch: 0, bank: 0, throttle: 0 },
  ],
  down: 6.8,
  gear: [5.2, 0.9],
  pad: PAD_Y,
  camera: () => ({
    back: (t) => 16 + 0.3 * t,
    up: (t) => 4.5 + 0.4 * t,
    side: (t) => 2 + 1.2 * t,
    w: (t) => mix(5, 2.6, smooth01(t / 6)),
    watch: { at: 6.2, spot: [44, 8, 42], w: 0.9 },
    fov: 50,
  }),
};

export const landing = makeLanding({ ground: (x, z) => groundY(x, z), scale: SCALE, stand, crash, smooth, above });
