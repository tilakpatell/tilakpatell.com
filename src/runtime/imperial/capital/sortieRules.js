// The ship's fighter outside: the TIE Advanced let go from the ventral bay, flown, and brought back
// up into it. Pure. The release is the site's one carrier launch (lib/flight/carrierLaunch.js's
// launchAt, the hovering hull's too), read in the ship's frame; the bay's rules (when a landing is
// allowed, how long each takes) are lib/capital/hangar.js's.
//
//   MOUTH: the bay's mouth in the ship's frame (hangar.js's shape): under the keel, its axis down
//   FIGHTER: the TIE Advanced's length and how it flies (src/data/hulls.js's row, metres and seconds)
//   releaseAt(t) → { at: [x, y, z], pitch, speed, engines, handOver, phase }   in the ship's frame,
//     t seconds after the launch order: held on its clamps, let go, clear of the keel, away
//   createFighter(pose, shipPose, shipSpeed) → fighter   the flown state in space, from a release's pose
//   stepFighter(fighter, input, dt) → fighter
//     fighter: { at, yaw, pitch, bank, yawRate, pitchRate, speed }; input: { yaw, pitch } −1 … 1,
//     throttle 0 … 1, boost: bool. Turns build at FIGHTER.snap; the speed holds between FIGHTER.least
//     and its boost; the bank follows the turn.
//   velocityOfFighter(fighter) → [x, y, z]
//   approach(fighter, shipPose, shipMotion) → { mouth, fighter }   the `land` order's facts, the
//     fighter's place and velocity in the ship's frame (its velocity less the ship's)
//   dockAt(t, from) → [x, y, z]   the fighter drawn up into the bay over BAY.land, from where it was

import { HULLS } from '../../../data/hulls';
import { BAY } from '../../../lib/capital/hangar';
import { LAUNCH, launchAt } from '../../../lib/flight/carrierLaunch';
import { forwardOf, fromShip, toShip, turnToShip, velocityOf } from './space';

// (the hull's own bay, read off the owner's file by bayMouth.test.js, as ruled on 17 December (#3001,
// 7801614720, ruling 5): the keel's ventral well opens x −80.5 … 80.5, its fore edge at z −201.5 and its
// lip at y −59 there; the owner's hangar stands in it from z −142.15 aft. The mouth is the well's middle
// fore of his room, axis straight down, so a fighter leaves and comes home through the opening a visitor
// sees, not through his floor. With the axis down landingOk reads the side off it round the axis, so the
// funnel is round: its width and height are the clear round there (29.5 m) less the craft's half length,
// twice, to the metre below)
export const MOUTH = Object.freeze({ at: Object.freeze([0, -60, -172]), axis: Object.freeze([0, -1, 0]), width: 49, height: 49 });

const row = HULLS.tieadvanced;
export const FIGHTER = Object.freeze({ length: row.metres, cruise: row.cruise, boost: row.boost, accel: row.accel, brake: row.brake, turn: row.turn * 0.5, snap: 5, least: 25, pitchMax: 1.5 });

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const toward = (now, want, step) => (want > now ? Math.min(want, now + step) : Math.max(want, now - step));

export function releaseAt(t, spec = FIGHTER) {
  // (launchAt's keel is the hull's lowest point, the bay LAUNCH.height over it: the mouth is where MOUTH says)
  const p = launchAt(t, { x: 0, z: 0, heading: 0, keel: MOUTH.at[1] - LAUNCH.height }, { length: spec.length });
  // launchAt's bay is LAUNCH.bay along its carrier's length; this hull's is where MOUTH says
  return { at: [p.x, p.y, p.z - LAUNCH.bay + MOUTH.at[2]], pitch: p.pitch, speed: p.speed, engines: p.engines, handOver: p.handOver, phase: p.phase };
}

export function createFighter(release, shipPose, shipSpeed = 0, spec = FIGHTER) {
  return {
    at: fromShip(shipPose, release.at),
    yaw: shipPose.yaw, pitch: clamp(shipPose.pitch + release.pitch, -spec.pitchMax, spec.pitchMax), bank: 0,
    yawRate: 0, pitchRate: 0, speed: clamp(release.speed + shipSpeed, spec.least, spec.boost),
  };
}

export function stepFighter(f, input = {}, dt, spec = FIGHTER) {
  const t = Math.max(0, dt);
  const yawRate = toward(f.yawRate, clamp(input.yaw ?? 0, -1, 1) * spec.turn, spec.snap * t);
  const pitchRate = toward(f.pitchRate, clamp(input.pitch ?? 0, -1, 1) * spec.turn, spec.snap * t);
  const top = input.boost ? spec.boost : spec.cruise;
  const want = spec.least + clamp(input.throttle ?? 0.5, 0, 1) * (top - spec.least);
  const speed = toward(f.speed, want, (want > f.speed ? spec.accel : spec.brake) * t);
  const yaw = f.yaw + yawRate * t;
  const pitch = clamp(f.pitch + pitchRate * t, -spec.pitchMax, spec.pitchMax);
  const dir = forwardOf({ yaw, pitch });
  return {
    at: [f.at[0] + dir[0] * speed * t, f.at[1] + dir[1] * speed * t, f.at[2] + dir[2] * speed * t],
    yaw, pitch, yawRate, pitchRate, speed,
    bank: toward(f.bank, -(yawRate / spec.turn) * 0.9, 3 * t),
  };
}

export const velocityOfFighter = (f) => forwardOf(f).map((v) => v * f.speed);

export function approach(fighter, shipPose, shipMotion) {
  const v = velocityOfFighter(fighter);
  const sv = velocityOf(shipPose, shipMotion);
  return { mouth: MOUTH, fighter: { at: toShip(shipPose, fighter.at), velocity: turnToShip(shipPose, [v[0] - sv[0], v[1] - sv[1], v[2] - sv[2]]) } };
}

const ease = (k) => k * k * (3 - 2 * k);

export function dockAt(t, from, spec = FIGHTER) {
  const k = ease(clamp(t / BAY.land, 0, 1));
  const to = [MOUTH.at[0], MOUTH.at[1] + spec.length * 0.6, MOUTH.at[2]];
  return from.map((v, i) => v + (to[i] - v) * k);
}
