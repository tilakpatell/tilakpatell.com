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

// Quintic C2 smootherstep (zero velocity and zero acceleration at both ends).
export const smootherstep = (k) => {
  const u = clamp(k, 0, 1);
  return u * u * u * (u * (u * 6 - 15) + 10);
};

// Canonical chase camera framing (multiplied by max(1, spec.length / 9.2)).
export const CHASE_CAMERA = Object.freeze({
  offset: Object.freeze([0, 4.5, 24]),
  target: Object.freeze([0, 1.5, -40]),
  fov: 56,
  boostFov: 62,
  idleFov: 53,
  bayFov: 54,
  dropPeakFov: 60,
});

// Timing breakpoints matching carrierLaunch.js for a given craft spec.
export function launchTimings(spec = FIGHTER) {
  const fallDist = LAUNCH.height + spec.length * 0.6 + LAUNCH.clear;
  const tFall = Math.min(LAUNCH.drop, Math.sqrt((2 * fallDist) / LAUNCH.g));
  const holdEnd = LAUNCH.hold;
  const ignite = holdEnd + tFall;
  const handOver = ignite + LAUNCH.away;
  return { holdEnd, ignite, handOver };
}

// Smooth Gaussian ripple pulse as a craft passes through the bay mag-con field.
export function magFieldPulse(craftY, mouthY = -58.5, width = 9.0) {
  if (!Number.isFinite(craftY)) return 0;
  return Math.exp(-(((craftY - mouthY) / Math.max(0.5, width)) ** 2));
}

// Dynamic ion-ignition & bay rim PointLight intensity (0 -> 38 -> 0).
export function ionFillIntensity(phase, t, spec = FIGHTER, craftY = MOUTH.at[1]) {
  if (phase === 'release') {
    const { ignite, handOver } = launchTimings(spec);
    if (t < ignite - 0.45) return 0;
    // Brief pre-ignition capacitor charge flicker anticipation.
    if (t < ignite) return 6 * smootherstep((t - (ignite - 0.45)) / 0.45);
    const ta = t - ignite;
    if (ta < 0.42) return 6 + 32 * smootherstep(ta / 0.42);
    const fadeSpan = Math.max(0.5, handOver - (ignite + 0.42));
    return 38 * (1 - smootherstep((ta - 0.42) / fadeSpan));
  }
  if (phase === 'dock') return 22 * magFieldPulse(craftY, -54, 42);
  return 0;
}

const lerp3 = (a, b, k, scale = 1) => [
  (a[0] + (b[0] - a[0]) * k) * scale,
  (a[1] + (b[1] - a[1]) * k) * scale,
  (a[2] + (b[2] - a[2]) * k) * scale,
];

// Multi-stage C2 launch & dock camera choreography (zero snap into fly chase).
export function launchCameraState(phase, t, spec = FIGHTER, { boost = false, throttle = 0.5, craftY = MOUTH.at[1], dockProgress = 0 } = {}) {
  const s = Math.max(1, spec.length / 9.2);
  const magPulse = phase === 'release' || phase === 'dock' ? magFieldPulse(craftY, -58.5, 9.0) : 0;
  const engineLight = ionFillIntensity(phase, t, spec, craftY);

  const P0 = [14.5, -2.2, 24.0];
  const P1 = [15.2, -2.6, 25.2];
  const P2 = [8.5, 0.8, 28.5];
  const P3 = CHASE_CAMERA.offset;

  const T0 = [0, 2.2, -4.0];
  const T1 = [0, 1.8, -5.0];
  const T2 = [0, 1.2, -16.0];
  const T3 = CHASE_CAMERA.target;

  if (phase === 'held') {
    return { offset: P0.map((v) => v * s), target: T0.map((v) => v * s), fov: CHASE_CAMERA.bayFov, roll: -0.025, magPulse: 0, engineLight: 0 };
  }

  if (phase === 'release') {
    const { holdEnd, ignite, handOver } = launchTimings(spec);
    if (t < holdEnd) {
      const k = smootherstep(t / Math.max(0.01, holdEnd));
      return {
        offset: lerp3(P0, P1, k, s),
        target: lerp3(T0, T1, k, s),
        fov: CHASE_CAMERA.bayFov,
        roll: -0.025 - 0.007 * k,
        magPulse,
        engineLight,
      };
    }
    if (t < ignite) {
      const k = smootherstep((t - holdEnd) / Math.max(0.01, ignite - holdEnd));
      return {
        offset: lerp3(P1, P2, k, s),
        target: lerp3(T1, T2, k, s),
        fov: CHASE_CAMERA.bayFov + (CHASE_CAMERA.dropPeakFov - CHASE_CAMERA.bayFov) * k,
        roll: -0.032 + 0.05 * k,
        magPulse,
        engineLight,
      };
    }
    const k = smootherstep((t - ignite) / Math.max(0.01, handOver - ignite));
    return {
      offset: lerp3(P2, P3, k, s),
      target: lerp3(T2, T3, k, s),
      fov: CHASE_CAMERA.dropPeakFov + (CHASE_CAMERA.fov - CHASE_CAMERA.dropPeakFov) * k,
      roll: 0.018 * (1 - k),
      magPulse,
      engineLight,
    };
  }

  if (phase === 'dock') {
    const k = smootherstep(dockProgress);
    const D_OFF = [13.5, -2.4, 24.5];
    const D_TGT = [0, 2.0, -3.0];
    return {
      offset: lerp3(P3, D_OFF, k, s),
      target: lerp3(T3, D_TGT, k, s),
      fov: CHASE_CAMERA.fov + (CHASE_CAMERA.idleFov - CHASE_CAMERA.fov) * k,
      roll: -0.02 * k,
      magPulse,
      engineLight,
    };
  }

  // Cruise / boost flight chase camera with subtle dynamic FOV breathe.
  const fov = boost ? CHASE_CAMERA.boostFov : CHASE_CAMERA.idleFov + clamp(throttle, 0, 1) * (CHASE_CAMERA.fov - CHASE_CAMERA.idleFov);
  return { offset: P3.map((v) => v * s), target: T3.map((v) => v * s), fov, roll: 0, magPulse: 0, engineLight: 0 };
}

export function dockAt(t, from, spec = FIGHTER) {
  const k = ease(clamp(t / BAY.land, 0, 1));
  const to = [MOUTH.at[0], MOUTH.at[1] + spec.length * 0.6, MOUTH.at[2]];
  return from.map((v, i) => v + (to[i] - v) * k);
}

