// Where each of the first stretch's models stands (src/components/avengers/
// manifest.js's rows, made with Meshy), in the plan's metres. Pure data and
// pure sums, so the scene and the tests read one list.
//
// A place: { name, at: [x, z], yaw?, roll?, fit, y }
//   fit   the size it is brought to, in metres: { w } (across x), { h } (up) or
//         { d } (along z), the first given scaling it evenly; `stretch: true`
//         scales each given axis on its own (a stair to its flight)
//   y     where it stands: { bottom } (its lowest point), { top } (its highest)
//   front the z its south face (the side toward the causeway) is brought to
//   carve  a box in its own fitted metres, about its middle, whose faces are
//          taken out (the doorway through the carved front)
//   cut    the same in world metres, { x, y, z } each [min, max] (a landing's lips)
//   solid  a circle the walk goes round, { r } about `at`
//   group  the stream group (manifest.js): boot before the first frame, hall as you climb
// Yaw turns it about its middle (0 as made, facing +z, south); roll lays a
// thing made lying down on its end (the pendulum).

import { FLIGHT, LANDING, PLAN, RISE } from '../rules/plan';

const HALF_PI = Math.PI / 2;
const mid = (a) => (a[0] + a[1]) / 2;

// the doorway through the front: as wide as the doors, as tall as the leaves
export const DOORWAY = { width: PLAN.doors.width + 1, height: 18 };

const flights = PLAN.flights.map((f) => ({
  name: 'mv-stair-run',
  at: [0, mid(f.z)],
  // (it climbs along +x as made: turned to climb north)
  yaw: HALF_PI,
  fit: { w: FLIGHT.width + 4, h: FLIGHT.rise + 4, d: FLIGHT.length, stretch: true },
  // (its side walls 2 m over its treads: the treads' top at the flight's)
  y: { top: f.y[1] + 2 },
  group: 'boot',
}));

// a landing's deck is 2.1 m under its corner blocks' tops, and a lip 1.3 m high
// crosses the path at each end: the lips are cut away where the path goes over
const landings = PLAN.landings.map((l) => ({
  name: 'mv-stair-landing',
  at: [0, mid(l.z)],
  fit: { w: LANDING + 4, d: LANDING + 2, stretch: true },
  y: { top: l.y[0] + 2.1 },
  cut: { x: [-6, 6], y: [l.y[0] + 0.25, l.y[0] + 2], z: [l.z[0] - 2, l.z[1] + 2] },
  group: 'boot',
}));

// a sentinel each side, turned to face the way between them
const pair = (z, y, x = 9) => [
  { name: 'mv-sentinel-left', at: [-x, z], yaw: HALF_PI, fit: { h: 5.5 }, y: { bottom: y }, solid: { r: 1.1 }, group: 'boot' },
  { name: 'mv-sentinel-right', at: [x, z], yaw: -HALF_PI, fit: { h: 5.5 }, y: { bottom: y }, solid: { r: 1.1 }, group: 'boot' },
];

export const PLACES = Object.freeze([
  // the shelf, its worn top where the ship sets down
  { name: 'mv-shelf', at: [0, 0], fit: { w: 46, d: 31, h: 44, stretch: true }, y: { top: 0.08 }, group: 'boot' },
  ...flights,
  ...landings,
  // the front: its middle with the doorway, its wings, the tower behind
  { name: 'mv-crown-centre', at: [0, 0], fit: { h: 36 }, y: { bottom: RISE - 4 }, front: PLAN.doors.z + 1.6, carve: { w: DOORWAY.width, h: DOORWAY.height + 4, d: 80, y: -2 }, group: 'boot' },
  { name: 'mv-crown-west', at: [-36, 0], fit: { w: 42 }, y: { bottom: RISE - 4 }, front: PLAN.doors.z + 0.4, group: 'boot' },
  { name: 'mv-crown-east', at: [36, 0], fit: { w: 42 }, y: { bottom: RISE - 4 }, front: PLAN.doors.z + 0.4, group: 'boot' },
  { name: 'mv-crown-tower', at: [-14, PLAN.doors.z - 24], fit: { h: 78 }, y: { bottom: 58 }, group: 'boot' },
  // the asteroid's body, round the causeway and at its rim
  { name: 'mv-rock-a', at: [-62, -64], fit: { h: 64 }, y: { bottom: -36 }, group: 'boot' },
  { name: 'mv-rock-a', at: [74, -126], yaw: 1.3, fit: { h: 80 }, y: { bottom: -30 }, group: 'boot' },
  { name: 'mv-rock-b', at: [34, -58], yaw: 0.4, fit: { w: 30 }, y: { top: 4 }, group: 'boot' },
  { name: 'mv-rock-c', at: [-40, -112], yaw: 2.2, fit: { w: 32 }, y: { bottom: 2 }, group: 'boot' },
  { name: 'mv-rock-d', at: [30, -150], fit: { w: 24 }, y: { bottom: 22 }, group: 'boot' },
  { name: 'mv-rock-e', at: [-34, -158], yaw: -0.6, fit: { w: 28 }, y: { bottom: 20 }, group: 'boot' },
  { name: 'mv-rock-f', at: [20, -28], yaw: 0.9, fit: { w: 22 }, y: { bottom: -7 }, group: 'boot' },
  { name: 'mv-rock-d', at: [-24, -32], yaw: 2.6, fit: { w: 16 }, y: { bottom: -8 }, group: 'boot' },
  // the sentinels: on the shelf's north end, each landing and the terrace
  ...pair(-9, 0, 12),
  ...pair(mid(PLAN.landings[0].z), PLAN.landings[0].y[0], 8.6),
  ...pair(mid(PLAN.landings[1].z), PLAN.landings[1].y[0], 8.6),
  ...pair(-140, RISE, 11),
  ...pair(-164, RISE, 11).slice(0, 1),
  // the fourth, broken across the terrace where its plinth stands empty
  { name: 'mv-sentinel-fallen', at: [12, -164], yaw: 0.5, fit: { d: 6.5 }, y: { bottom: RISE }, solid: { r: 3 }, group: 'boot' },
  // the hall: bays across the nave, columns down its sides, the dial, the pendulum
  ...[-6, -16, -44, -54].map((dz) => ({ name: 'mv-hall-bay', at: [0, PLAN.doors.z + dz], fit: { w: PLAN.hall.x[1] * 2 + 0.6, h: PLAN.hall.height - 2, stretch: true }, y: { bottom: RISE }, group: 'hall' })),
  ...[-11, -24, -36, -49].flatMap((dz) => [-1, 1].map((s) => ({ name: 'mv-hall-column', at: [s * 10.4, PLAN.doors.z + dz], fit: { h: 17 }, y: { bottom: RISE }, solid: { r: 1 }, group: 'hall' }))),
  { name: 'mv-dial', at: [PLAN.dial.x, PLAN.dial.z], fit: { w: PLAN.dial.radius * 2 }, y: { top: RISE + 0.06 }, group: 'hall' },
]);

// the moving parts: placed by the scene, which turns them
export const DOORS = Object.freeze({
  left: { name: 'mv-door-left', hinge: [-DOORWAY.width / 2 + 0.2, PLAN.doors.z - 0.6], fit: { w: DOORWAY.width / 2, h: DOORWAY.height, stretch: true }, group: 'boot' },
  right: { name: 'mv-door-right', hinge: [DOORWAY.width / 2 - 0.2, PLAN.doors.z - 0.6], fit: { w: DOORWAY.width / 2, h: DOORWAY.height, stretch: true }, group: 'boot' },
});
export const PENDULUM = Object.freeze({ name: 'mv-pendulum', roll: -HALF_PI, fit: { h: PLAN.pendulum.length }, group: 'hall' });

// the circles the walk goes round
export const solidsOf = (places = PLACES) => places.filter((p) => p.solid).map((p) => ({ at: p.at, r: p.solid.r }));

// The scale a model's size [x, y, z] is brought to by `fit`: one number for
// all three, or three where it is stretched.
export function scaleFor(size, fit) {
  const ax = { w: 0, h: 1, d: 2 };
  const given = Object.keys(ax).filter((k) => typeof fit[k] === 'number');
  if (!given.length) return [1, 1, 1];
  if (!fit.stretch) {
    const k = fit[given[0]] / Math.max(1e-6, size[ax[given[0]]]);
    return [k, k, k];
  }
  // (an axis not given keeps the mean of the others' scales)
  const ks = given.map((g) => fit[g] / Math.max(1e-6, size[ax[g]]));
  const mean = ks.reduce((a, b) => a + b, 0) / ks.length;
  return ['w', 'h', 'd'].map((g) => (typeof fit[g] === 'number' ? fit[g] / Math.max(1e-6, size[ax[g]]) : mean));
}
