// Dot Matrix’s landing (docs/architecture/worlds.md, “Dot Matrix”): the ship you flew in on from the
// universe map, brought down onto the island live, as the island draws it (four greens and all), from
// the moment it breaks out of the cloud to the moment you stand by it. The engine is the site’s
// (lib/landing.js: the crash simulated on the island’s own ground, the smooth one flown through
// waypoints, the camera’s chase and its glide round to you); these are the island’s numbers in it.
// Both come in low off the sea out of the south-west, the sun behind them, onto the south-west beach,
// the one stretch of the island with nothing on it (no tree, coin, walker or islander’s beat: the
// tests keep it so), west of the dock:
//   smooth  slowed to a hover over the sand and set down on its gear, nose to the dock;
//   crash   too fast and out of hand: falling and smoking over the sea, striking the sand at the
//           water’s edge, a bounce, a plough along the beach and a slew round to rest.
// The ship is the stock Falcon at SCALE (the hero is under a metre, a house two). You stand east of
// it on the sand, the wreck ahead of you on the left, the island beyond: the orbit camera’s own first
// frame of you (yaw 0, from the south, at its starting distance), so the hand-over has no jump.
// Pure.
//
//   landing: lib/landing.js’s makeLanding for the island (landingPlan(outcome) → a plan whose walker is
//     { at: [x, z], yaw, face }: face the hero’s, yaw the orbit camera’s), as lib/three/landing.js draws it
//   ground(x, z) → y: what the ship comes down on (the tiles’ ground, the water over the sea)
//   SCALE
//   orbitView({ x, z }, yaw, dist) → { at, look, fov }: the orbit camera round a hero standing on the
//     ground there (scene.js’s, on a wide screen: a tall one stands it further back)
//   keepOut(h, solids) → h: the hero put back outside the wreck, if he walked into it (on a circle’s
//     edge, along the line from its middle through him: proofs/Proofs/IslandLanding.lean)

import { headingOf, makeLanding } from '../../lib/landing';
import { HERO, LENS, WATER, ZOOM, floorAt, pitchFor, tileAt } from './rules';

export const SCALE = 0.15;
const UP = [0, 1, 0];
// where you stand by the ship at rest (m east and south of it), facing up the island
const OFF = { east: 2.8, south: 1.9 };

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mix = (a, b, k) => a + (b - a) * k;
const smooth01 = (k) => {
  const u = Math.min(1, Math.max(0, k));
  return u * u * (3 - 2 * u);
};

export const ground = (x, z) => Math.max(WATER, tileAt(x, z).ground);

// the camera kept over whatever stands near (a tree’s crown, a roof), and over the water
function above(x, z) {
  let top = WATER;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) top = Math.max(top, floorAt(x + dx, z + dz));
  return top + 0.8;
}

export function orbitView({ x, z }, yaw = 0, dist = ZOOM.start) {
  const pitch = pitchFor(dist);
  const y = 0.7; // (scene.js’s: 0.7 over the feet of a hero on the ground)
  const at = [x + Math.sin(yaw) * Math.cos(pitch) * dist, y + Math.sin(pitch) * dist, z + Math.cos(yaw) * Math.cos(pitch) * dist];
  return { at, look: [x, y, z], fov: LENS.fov };
}

function stand(rest) {
  const at = [rest[0] + OFF.east, rest[2] + OFF.south];
  const walker = { at, yaw: 0, face: Math.PI };
  return { walker, end: orbitView({ x: at[0], z: at[1] }) };
}

// ── the crash: out of the cloud over the sea, falling east onto the beach at the water’s edge and
// ploughing on along the sand; the camera close behind it, falling behind, and watching the rest from
// the sea off its right, a few metres up ──
const crash = {
  hit: [11.4, 34.1],
  out: 60,
  v: [9, -12, -0.8],
  camera: ({ impact, rest, way, right }) => ({
    back: (t) => 6 + 0.3 * Math.min(t, impact),
    up: (t) => 3 + 0.6 * Math.min(t, impact),
    side: (t) => 0.8 + 0.3 * Math.min(t, impact),
    w: (t) => mix(5, 3.4, smooth01(t / impact)),
    watch: { at: impact, spot: add(add(add(rest, right, 5), way, -3.5), UP, 3), w: 0.8 },
    fov: 48,
  }),
};

// ── the smooth one: in off the sea out of the south-west, slowed to a hover over the sand and set down,
// its nose turned to the dock ──
const PAD = [16.4, 33.9];
const PAD_Y = ground(...PAD);
const HEAD = headingOf(1, -0.15); // (nose east, a little north: the dock and the road up the island)
const REST = [PAD[0], PAD_Y + SCALE * 1.1, PAD[1]];
const smooth = {
  keys: [
    { t: 0, at: [-14, 44, 58], v: [7, -9, -6] },
    { t: 1.5, at: [-3.5, 31, 49], v: [6.5, -8, -5.5] },
    { t: 3, at: [5.5, 19, 42], v: [5.5, -7, -4] },
    { t: 4.3, at: [11.5, 9, 37.5], v: [3.5, -5, -2.2], pitch: -0.15 },
    { t: 5.3, at: [14.6, 3.5, 35], v: [1.4, -2, -0.8], heading: HEAD + 0.3, pitch: -0.04 },
    { t: 6.0, at: [PAD[0], PAD_Y + 1, PAD[1]], v: [0, -0.4, 0], heading: HEAD + 0.1, pitch: 0.02, bank: 0, throttle: 0.5 },
    { t: 6.8, at: REST, v: [0, 0, 0], heading: HEAD, pitch: 0, bank: 0, throttle: 0.2 },
    { t: 12, at: REST, v: [0, 0, 0], heading: HEAD, pitch: 0, bank: 0, throttle: 0 },
  ],
  down: 6.8,
  gear: [5.2, 0.9],
  pad: PAD_Y,
  camera: () => ({
    back: (t) => 7 + 0.15 * t,
    up: (t) => 2.2 + 0.2 * t,
    side: (t) => -1 - 0.5 * t,
    w: (t) => mix(5, 2.6, smooth01(t / 6)),
    watch: { at: 6.2, spot: [14, 3.2, 38.5], w: 0.9 },
    fov: 48,
  }),
};

// (its smoke a little more than its size makes it: a column over the trees off the wreck)
export const landing = makeLanding({ ground, scale: SCALE, stand, crash, smooth, above, smoke: 0.2 });

export function keepOut(h, solids = []) {
  let { x, z } = h;
  for (const s of solids) {
    const dx = x - s.at[0];
    const dz = z - s.at[1];
    const d = Math.hypot(dx, dz);
    const r = s.r + HERO.r;
    if (d < r) {
      const k = d > 1e-6 ? r / d : 1;
      x = s.at[0] + (d > 1e-6 ? dx * k : r);
      z = s.at[1] + (d > 1e-6 ? dz * k : 0);
    }
  }
  return x === h.x && z === h.z ? h : { ...h, x, z };
}
