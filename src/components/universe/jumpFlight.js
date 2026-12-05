// The cruiser and RV shoot a doorway along their nose. The bolt, the opening
// and the ship share the scene's clock, including pauses and slow frames.
// Past the mouth the ship sinks into the goo and stops (gunPull.js's
// sinkAt), short of the chase camera: frozen on the mouth, it sat whole in
// front of the swirl until the page's jump covered it.
import { gunSpot } from './gunPortal';
import { SINK, sinkAt } from './gunPull';
import { segmentSphere } from './siege';

export const JUMP_FLIGHT = 1.15; // seconds from firing to the mouth of the portal

export function jumpFlight(ship, solids) {
  const from = [ship.x, ship.y, ship.z];
  const spot = gunSpot(ship);
  const range = Math.hypot(...spot.at.map((v, i) => v - from[i]));
  let distance = range;
  for (const solid of solids) {
    const hit = segmentSphere(from, spot.at, solid.at, solid.r);
    if (hit !== null) distance = Math.min(distance, Math.max(0, range * hit - 0.25));
  }
  spot.at = from.map((v, i) => v + spot.normal[i] * distance);
  // The starting velocity carries into the shot; the engines then accelerate
  // through the open mouth. Shorten the run-up when a wall is close ahead.
  const initial = Math.min(distance / JUMP_FLIGHT, Math.max(0, ship.speed));
  return { ship, from, spot, distance, initial };
}

export function jumpShipAt({ ship, from, spot, distance, initial }, age) {
  const k = Math.min(1, Math.max(0, age / JUMP_FLIGHT));
  const coast = initial * JUMP_FLIGHT;
  const end = initial + (2 * (distance - coast)) / JUMP_FLIGHT; // (the speed at the mouth)
  const over = age - JUMP_FLIGHT;
  const d = k * (coast + (distance - coast) * k) + sinkAt(over, end);
  const [nx, ny, nz] = spot.normal;
  return {
    ...ship,
    x: from[0] + nx * d,
    y: from[1] + ny * d,
    z: from[2] + nz * d,
    speed: over > 0 ? end * Math.exp((-over * Math.max(end, 1)) / SINK) : initial + 2 * (distance - coast) * k / JUMP_FLIGHT,
    vy: 0, lift: 0, rate: 0, tipRate: 0, rollRate: 0,
  };
}
