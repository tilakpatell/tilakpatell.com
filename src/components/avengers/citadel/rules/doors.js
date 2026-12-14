// The doors (the design, §4.4): fourteen metres tall, they open by
// themselves when you come within twelve metres and close behind you. Pure.
//
//   doorStep(open, distance, dt, { reduced }) → open (0 shut … 1 wide)
//   leafAngle(open) → radians each leaf has turned (the left one negated)
//   passable(open) → whether the doorway can be walked through
//   doorDistance({ x, z }) → metres from the doorway's middle

import { PLAN } from './plan';

export const OPEN_SECONDS = 3.2; // a slow, heavy swing
export const LEAF_TURN = (Math.PI / 180) * 84; // wide, not flat to the wall
export const PASSABLE = 0.72;

const ease = (k) => k * k * (3 - 2 * k);

// toward wide when you are near, toward shut when you are not; with less
// motion, straight there
export function doorStep(open, distance, dt, { reduced = false } = {}) {
  const want = distance <= PLAN.doors.opensWithin ? 1 : 0;
  if (reduced) return want;
  const step = Math.max(0, dt) / OPEN_SECONDS;
  return want > open ? Math.min(1, open + step) : Math.max(0, open - step);
}

export const leafAngle = (open) => LEAF_TURN * ease(Math.min(1, Math.max(0, open)));

export const passable = (open) => open >= PASSABLE;

export const doorDistance = ({ x, z }) => Math.hypot(x, z - PLAN.doors.z);
