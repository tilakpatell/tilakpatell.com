// The velocity marker follows the ship's slide as well as its nose. The
// landing cue samples the same solid spheres as the physics step, eight
// times a second. A glancing contact below crash speed needs no warning.
import { nose } from './targeting';
import { segmentSphere } from './siege';
import { inTrench, SHIP } from './ship';

const LOOK_AHEAD = 2; // seconds for the pilot to act
const SAMPLE = 1 / 8;

export function createFlightPath() {
  const direction = [0, 0, 0];
  const course = { direction, danger: false };
  const from = [0, 0, 0];
  const to = [0, 0, 0];
  let next = -Infinity;

  function read(ship, solids, time, collidable) {
    nose(ship, direction);
    const speed = ship.speed || 0;
    const vx = direction[0] * speed + (ship.slip?.[0] ?? 0);
    const vy = ship.vy ?? direction[1] * speed + (ship.slip?.[1] ?? 0) + (ship.lift ?? 0);
    const vz = direction[2] * speed + (ship.slip?.[2] ?? 0);
    const total = Math.hypot(vx, vy, vz);
    if (total <= SHIP.crash) {
      course.danger = false;
      next = -Infinity;
    }
    if (total < 0.1) return null;
    direction[0] = vx / total;
    direction[1] = vy / total;
    direction[2] = vz / total;
    if (total <= SHIP.crash || time < next) return course;

    next = time + SAMPLE;
    from[0] = ship.x;
    from[1] = ship.y;
    from[2] = ship.z;
    const reach = total * LOOK_AHEAD;
    for (let i = 0; i < 3; i++) to[i] = from[i] + direction[i] * reach;

    course.danger = false;
    for (const solid of solids) {
      let radius = solid.r + SHIP.radius;
      let k = segmentSphere(from, to, solid.at, radius);
      if (solid.band && (k === null || inTrench(solid, ship.x + vx * k * LOOK_AHEAD, ship.y + vy * k * LOOK_AHEAD, ship.z + vz * k * LOOK_AHEAD))) {
        radius = solid.band.floor + SHIP.radius;
        k = segmentSphere(from, to, solid.at, radius);
      }
      if (k === null || (collidable && !collidable(solid))) continue;
      // Only the speed into the surface at first contact counts. The same
      // speed across the face can carry the ship safely past it.
      const remaining = (solid.at[0] - ship.x) * direction[0] + (solid.at[1] - ship.y) * direction[1] + (solid.at[2] - ship.z) * direction[2] - k * reach;
      if (total * remaining / radius > SHIP.crash || solid.swallow) {
        course.danger = true;
        break;
      }
    }
    return course;
  }
  return { read };
}
