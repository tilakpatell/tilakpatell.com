// The bridge officer: the ship's own command while the player is out in the fighter or away from
// the helm. It decides a few times a second, never every frame, and what it decides is an order
// like any other (lib/capital/orders.js's, `by: 'officer'`), so it can do nothing the player cannot.
// Pure.
//
//   THINK: seconds between its decisions
//   officerOrders(ship, pose, { fighter } = {}) → [order]   what it would order now (without `by`)
//     With the player out it brings the ship level and holds it at steerage way; once the fighter is
//     back within RECOVER of the ship it heaves to, so the bay is still for the landing (a bay under
//     way has to be matched, which the landing's rule would refuse as too fast). With the player
//     aboard it gives no orders: the helm is theirs.
//     fighter: the flown fighter's place in space ([x, y, z]), where it is out

import { commandOf } from '../../../lib/capital/hangar';

export const THINK = 0.5;
export const STEERAGE = 0.1;
export const RECOVER = 2500;

const round = (x) => Math.round(x * 100) / 100;

export function officerOrders(ship, pose, { fighter = null } = {}) {
  if (commandOf(ship.bay) !== 'ship') return [];
  // (level off: a pitch held would climb the ship away from its fighter)
  const pitch = round(Math.max(-1, Math.min(1, -pose.pitch * 4)));
  const home = fighter && Math.hypot(fighter[0] - pose.at[0], fighter[1] - pose.at[1], fighter[2] - pose.at[2]) < RECOVER;
  const want = { yaw: 0, pitch, throttle: home ? 0 : STEERAGE };
  const c = ship.course;
  if (c.yaw === want.yaw && c.pitch === want.pitch && c.throttle === want.throttle) return [];
  return [{ type: 'course', ...want }];
}
