// How the foundry’s set pieces move (home/projects.js’s SET says where they
// stand; home/projectsScene.js draws them): the gantry crane’s round, the
// belt’s prototypes, the robot arms’ joints, the range’s targets and the
// printer’s head, each a function of the time alone, so a frame of any
// length draws the same motion and nothing is kept between frames. Every
// ease is lib/noise.js’s smoothstep (proofs/Proofs/Sky.lean: in [0, 1],
// never falling). Pure.
//
//   CRANE = { cycle, … }   craneAt(t) → { x, z, drop, loaded }: the trolley over the floor, its hook let
//     down (0 up, 1 at the work) and whether a crate hangs on it
//   BELT = { count, speed }   beltAt(t, i) → x of the i-th prototype on the belt
//   ARM = { shoulder, l1, l2, tool, turn }   armAt(t, i, job) → { turn, lift, bend, spark }: the arm’s
//     turn about its post (radians from the way it faces), its upper link’s lean from upright, its
//     elbow’s bend, and its welder’s arc (0 off … 1)
//   armTip(arm, pose) → { x, y, z }: where its tool’s tip is, the station’s frame
//   targetAt(t, lane) → { x, hit, bolt }: a target along its rail, its flash as a test lands, and the
//     bolt on its way to it (−1 none, else 0 at the firing line … 1 at the target)
//   pressAt(t) → how far the press’s ram is down (0 up … 1 on the work)
//   printAt(t) → { x, z, done }: the print head over the bed (from the frame’s middle), and how much of
//     the print stands (0 … 1)

import { smoothstep } from '../../../../lib/noise';
import { SET } from './projects';

const TAU = Math.PI * 2;
const ease = (t) => smoothstep(0, 1, t);
const mix = (a, b, k) => a + (b - a) * k;

// the crane’s round, seconds each: out to the belt’s end, down, up with the crate, across to the stack,
// down, up empty (and round again)
const LEGS = [
  ['go', 7],
  ['down', 3],
  ['up', 3],
  ['carry', 9],
  ['down', 3],
  ['up', 3],
];
export const CRANE = Object.freeze({ cycle: LEGS.reduce((n, [, s]) => n + s, 0) });

export function craneAt(t) {
  const { pick, drop } = SET.crane;
  let s = ((t % CRANE.cycle) + CRANE.cycle) % CRANE.cycle;
  let leg = 0;
  while (leg < LEGS.length - 1 && s >= LEGS[leg][1]) s -= LEGS[leg++][1];
  const k = ease(s / LEGS[leg][1]);
  const at = (p, d, loaded) => ({ x: p[0], z: p[1], drop: d, loaded });
  if (leg === 0) return { x: mix(drop[0], pick[0], k), z: mix(drop[1], pick[1], k), drop: 0, loaded: false };
  if (leg === 1) return at(pick, k, false);
  if (leg === 2) return at(pick, 1 - k, true);
  if (leg === 3) return { x: mix(pick[0], drop[0], k), z: mix(pick[1], drop[1], k), drop: 0, loaded: true };
  if (leg === 4) return at(drop, k, true);
  return at(drop, 1 - k, false);
}

export const BELT = Object.freeze({ count: 6, speed: 0.55 });

export function beltAt(t, i) {
  const { x0, x1 } = SET.conveyor;
  const len = x1 - x0;
  const gap = len / BELT.count;
  return x0 + ((((t * BELT.speed + i * gap) % len) + len) % len);
}

export const ARM = Object.freeze({ shoulder: 1, l1: 1.5, l2: 1.4, tool: 0.35, turn: 1.1 });
// an arm’s poses, [lift, bend]: at rest, over the work, at it (worked out for ARM’s links: the belt 2.3 m
// before its post at a prototype’s height, the rover’s side 1.7 m before a welder’s)
const POSES = Object.freeze({
  belt: { rest: [-0.093, 1.369], over: [0.416, 1.064], at: [0.684, 1.149] },
  weld: { rest: [-0.158, 1.425], over: [0.147, 1.592], at: [0.422, 1.773] },
});
const BEAT = Object.freeze({ belt: 6.5, weld: 11 }); // seconds a round of its work

export function armAt(t, i, job = 'belt') {
  const poses = POSES[job] ?? POSES.belt;
  const beat = BEAT[job] ?? BEAT.belt;
  // (each arm a little out of step with the next, so no two nod together)
  const s = (((t + i * 2.37) % beat) + beat) % beat;
  const u = s / beat;
  // rest → over → at (the work) → over → rest
  const down = ease((u - 0.12) / 0.16);
  const touch = ease((u - 0.3) / 0.1);
  const lift = ease((u - 0.7) / 0.1);
  const back = ease((u - 0.82) / 0.14);
  const blend = (j) => {
    const over = mix(poses.rest[j], poses.over[j], down - back);
    return over + (poses.at[j] - poses.over[j]) * (touch - lift);
  };
  const working = touch - lift;
  const turn = job === 'weld' ? Math.sin(u * TAU) * 0.32 * (down - back) : mix(0.45, -0.45, ease((u - 0.1) / 0.8)) * (down - back);
  // the arc: struck once the tool is down, in fits, never while it travels
  const fits = Math.sin(s * 9.1 + i) + Math.sin(s * 23.7 + i * 3) * 0.6;
  const spark = job === 'weld' && working > 0.98 ? Math.max(0, Math.min(1, 0.55 + fits * 0.45)) : 0;
  return { turn: Math.max(-ARM.turn, Math.min(ARM.turn, turn)), lift: blend(0), bend: blend(1), spark };
}

export function armTip(arm, pose) {
  const reach = ARM.l1 * Math.sin(pose.lift) + ARM.l2 * Math.sin(pose.lift + pose.bend);
  const y = ARM.shoulder + ARM.l1 * Math.cos(pose.lift) + ARM.l2 * Math.cos(pose.lift + pose.bend) - ARM.tool;
  // (an arm at yaw 0 faces north, toward the belt: −z; its turn goes with its yaw)
  const a = arm.yaw + pose.turn;
  return { x: arm.x - Math.sin(a) * reach, y, z: arm.z - Math.cos(a) * reach };
}

export function targetAt(t, lane) {
  const mid = SET.range.lanes[lane] ?? 0;
  const x = mid + Math.sin(t * (0.5 + lane * 0.13) + lane * 2.1) * 1.3;
  // a test lands every few seconds, each lane in its turn: a flash that dies away
  const every = 3.6;
  const s = (((t - lane * 1.2) % every) + every) % every;
  // (its bolt leaves the firing line a little before: −1 while none is in the air, else how far down the lane)
  const FLY = 0.45;
  return { x, hit: s < 0.6 ? 1 - ease(s / 0.6) : 0, bolt: s > every - FLY ? (s - (every - FLY)) / FLY : -1 };
}

const PRINT = Object.freeze({ time: 48, rest: 6, rows: 9 });

export function printAt(t) {
  const whole = PRINT.time + PRINT.rest;
  const s = ((t % whole) + whole) % whole;
  const done = Math.min(1, s / PRINT.time);
  const { w, d } = SET.fab;
  const hx = w / 2 - 0.7;
  const hz = d / 2 - 0.7;
  if (s >= PRINT.time) return { x: -hx, z: -hz, done: 1 };
  // back and forth across the bed, a row at a time, the rows over and over as the layers rise
  const pass = s * 0.9;
  const row = Math.floor(pass) % (PRINT.rows * 2);
  const k = ease(pass - Math.floor(pass));
  const along = row % 2 ? 1 - k : k;
  const r = row < PRINT.rows ? row : PRINT.rows * 2 - 1 - row;
  return { x: mix(-hx, hx, along) * 0.55, z: mix(-hz, hz, r / (PRINT.rows - 1)) * 0.55, done };
}

// the press’s ram: held up, brought down quickly, held on the work, let up slowly (0 up … 1 down)
const PRESS = 5.2; // seconds a stroke
export function pressAt(t) {
  const u = (((t % PRESS) + PRESS) % PRESS) / PRESS;
  return ease((u - 0.3) / 0.08) - ease((u - 0.55) / 0.3);
}

