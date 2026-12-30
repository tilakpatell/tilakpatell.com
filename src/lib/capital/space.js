// The flown hull in space: its pose from the helm's motion, and the way between the ship's frame
// (+x starboard, +y up, −z the bow: lib/capital/batteries.js's) and the space it flies in. Pure;
// metres, radians, plain arrays.
//
//   stepPose(pose, motion, dt) → pose   pose: { at: [x, y, z], yaw, pitch }; yaw 0 is −z and grows
//     to starboard, pitch grows nose up and is held inside PITCH_MAX (a ship of the line does not loop)
//   forwardOf(pose) → [x, y, z]   the bow's way, unit
//   velocityOf(pose, motion) → [x, y, z] metres a second
//   fromShip(pose, p) → the point p of the ship's frame, in space; toShip(pose, p) its inverse
//   turnFromShip(pose, v), turnToShip(pose, v): the same for a direction or a velocity (no offset)
//   outsideFor(pose, standing) → { sun, world }   what lies outside the ship's windows as it heads now:
//     the deck lane's outside (its outsideState.js: unit ways to the sun and to the world, as they
//     lay with the ship on its first heading) turned into the ship's frame, so the view through the
//     bridge glass comes round as the helm does

export const PITCH_MAX = 0.45;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export const forwardOf = ({ yaw, pitch }) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

export function stepPose(pose, motion, dt) {
  const t = Math.max(0, dt);
  const yaw = pose.yaw + (motion.yawRate ?? 0) * t;
  const pitch = clamp(pose.pitch + (motion.pitchRate ?? 0) * t, -PITCH_MAX, PITCH_MAX);
  const f = forwardOf({ yaw, pitch });
  const s = (motion.speed ?? 0) * t;
  return { at: [pose.at[0] + f[0] * s, pose.at[1] + f[1] * s, pose.at[2] + f[2] * s], yaw, pitch };
}

export const velocityOf = (pose, motion) => forwardOf(pose).map((v) => v * (motion.speed ?? 0));

// ship → space: the pitch about the ship's own beam, then the yaw about space's up
export function turnFromShip({ yaw, pitch }, [x, y, z]) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const y1 = y * cp - z * sp;
  const z1 = y * sp + z * cp;
  return [x * cy - z1 * sy, y1, x * sy + z1 * cy];
}

export function turnToShip({ yaw = 0, pitch = 0 }, [x, y, z]) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  return [x1, y * cp + z1 * sp, -y * sp + z1 * cp];
}

export const fromShip = (pose, p) => turnFromShip(pose, p).map((v, i) => v + pose.at[i]);
export const toShip = (pose, p) => turnToShip(pose, [p[0] - pose.at[0], p[1] - pose.at[1], p[2] - pose.at[2]]);

export function outsideFor(pose, standing) {
  const turned = { at: [0, 0, 0], yaw: pose.yaw, pitch: pose.pitch };
  return {
    sun: turnToShip(turned, standing.sun),
    world: standing.world ? { ...standing.world, dir: turnToShip(turned, standing.world.dir) } : null,
  };
}
