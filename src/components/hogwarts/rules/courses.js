// Things to do on a broom once it’s yours (the owner’s “and stuff”): two
// courses of rings, timed, and three school hats the wind took up where no
// one on foot can reach them. A course is started by flying through its
// first ring, and goes on ring by ring in order; the clock runs from the
// first to the last, and the best time is kept. Leave one alone too long and
// it’s given up. The rings are this world’s own: gold hoops, the next one
// lit (play/air.js draws them).
//
// The frame is rules/places.js’s: metres, +x east, +z south, the lake at 0.
//
//   COURSES: [{ id, name, rings: [{ p: [x, y, z], yaw, r }], par (s) }]
//   HATS: [{ id, where, at: [x, z], y (null: the ground there), lift }] (lift: over what it lies on)
//   newRun() → { id: null, next: 0, t: 0, idle: 0 }
//   stepRun(run, from, to, dt) → { run, what: null | 'start' | 'ring' | 'done' | 'lost', id, time }
//   better(best, time) → whether a time beats the best kept (or there isn’t one)
//   clock(s) → “1:07.4”
//   found(at, p, reach) → whether a point is near enough a hat lying at `at` to pick it up

import { through } from './flight';

export const LOST = 40; // s with no ring through before a course is given up
export const REACH = 3.2; // m: a hat is picked up from this near

// a ring’s way through faces from the one before it to the one after it, so a course is a line
function course(points, r) {
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    return { p, yaw: Math.atan2(b[0] - a[0], b[2] - a[2]), r };
  });
}

export const COURSES = [
  {
    id: 'lake',
    name: 'The lake run',
    // low over the water from under the castle’s cliff, west round the end rock and back along the far side
    rings: course(
      [
        [10, 6, 100],
        [-90, 5, 118],
        [-200, 5, 160],
        [-200, 5, 236],
        [-80, 5, 280],
        [60, 5, 300],
        [190, 5, 262],
        [130, 6, 170],
      ],
      4.5,
    ),
    par: 75,
  },
  {
    id: 'towers',
    name: 'Round the towers',
    // in from the lawn over the courtyard, between the Headmaster’s tower and the Grand Staircase, round the
    // back of the Astronomy Tower, past Ravenclaw’s, out over the cliff and home over the east range
    rings: course(
      [
        [130, 88, -30],
        [50, 96, -62],
        [12, 110, -62],
        [-50, 128, -125],
        [-128, 118, -46],
        [-30, 76, 52],
        [100, 84, -2],
      ],
      5,
    ),
    par: 70,
  },
];

export const HATS = [
  { id: 'roof', where: 'the Entrance Hall’s roof', at: [37, 8], y: 74, lift: 0.1 },
  { id: 'wall', where: 'the wall walk by the Astronomy Tower', at: [-100, -72], y: 60, lift: 0.1 },
  { id: 'rock', where: 'the end rock in the lake', at: [-150, 150], y: null, lift: 0.1 },
];

export const newRun = () => ({ id: null, next: 0, t: 0, idle: 0 });

export function stepRun(run, from, to, dt) {
  // (not on one: through any course’s first ring starts it)
  if (!run.id) {
    for (const c of COURSES) if (through(c.rings[0], from, to)) return { run: { id: c.id, next: 1, t: 0, idle: 0 }, what: 'start', id: c.id, time: 0 };
    return { run, what: null, id: null, time: 0 };
  }
  const c = COURSES.find((k) => k.id === run.id);
  const t = run.t + dt;
  if (through(c.rings[run.next], from, to)) {
    const next = run.next + 1;
    if (next >= c.rings.length) return { run: newRun(), what: 'done', id: c.id, time: t };
    return { run: { ...run, next, t, idle: 0 }, what: 'ring', id: c.id, time: t };
  }
  const idle = run.idle + dt;
  if (idle > LOST) return { run: newRun(), what: 'lost', id: c.id, time: t };
  return { run: { ...run, t, idle }, what: null, id: c.id, time: t };
}

export const better = (best, time) => !(best > 0) || time < best;

export function clock(s) {
  const tenths = Math.round(s * 10);
  const m = Math.floor(tenths / 600);
  const r = (tenths - m * 600) / 10;
  return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`;
}

export const found = (at, p, reach = REACH) => Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) <= reach;
