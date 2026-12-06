import { describe, expect, it } from 'vitest';
import { createFlightPath, flightVelocity } from './flightPath';
import { SHIP } from './ship';
import { gunPull, gunPullAt } from './gunPull';
import { gunSpot } from './gunPortal';
import { JUMP_FLIGHT, jumpFlight, jumpShipAt } from './jumpFlight';

const ship = { x: 0, y: 0, z: 0, heading: 0, speed: 5 };
const body = { id: 'world', at: [0, 0, -7], r: 1 };
const read = (s, solids = []) => createFlightPath().read(s, solids, 0);

describe('the flight path instrument', () => {
  it('reads speed across the map even with the throttle at zero or in reverse', () => {
    const velocity = [0, 0, 0];
    expect(flightVelocity({ ...ship, speed: 0, slip: [3, 4, 0], lift: 2 }, velocity)).toBeCloseTo(Math.hypot(3, 6));
    expect(velocity).toEqual([3, 6, 0]);
    expect(flightVelocity({ ...ship, speed: -7, vy: 0 }, velocity)).toBe(7);
    expect(velocity[2]).toBe(7);
  });
  it('follows the actual velocity through a slide and climb', () => {
    const course = read({ ...ship, speed: 4, slip: [3, 2, 0], vy: 0 });
    expect(course.direction).toEqual([0.6, 0, -0.8]);
    expect(read({ ...ship, speed: 0, vy: 1 }).direction).toEqual([0, 1, 0]);
    expect(read({ ...ship, speed: 0 })).toBeNull();
  });
  it('reads the velocity along a portal approach even after a slide, up or through a curve', () => {
    const start = { ...ship, pitch: Math.PI / 2, slip: [5, 0, -2], vy: 0 };
    const spot = gunSpot(start);
    const up = gunPull(start, spot);
    const curved = gunPull({ ...start, x: 2, pitch: 1.1 }, spot);
    const jump = jumpFlight(start, []);
    const paths = [
      [up.time, (t) => gunPullAt(up, t)],
      [curved.time, (t) => gunPullAt(curved, t)],
      [JUMP_FLIGHT, (t) => jumpShipAt(jump, t)],
    ];
    for (const [time, pose] of paths) {
      for (const t of [time * 0.3, time + 0.05]) {
        const velocity = [0, 0, 0];
        expect(flightVelocity(pose(t), velocity)).toBeGreaterThan(0);
        const dt = 0.00001;
        const before = pose(t - dt);
        const after = pose(t + dt);
        for (const [i, axis] of ['x', 'y', 'z'].entries()) {
          expect(velocity[i]).toBeCloseTo((after[axis] - before[axis]) / (2 * dt), 5);
        }
      }
    }
  });
  it('warns on an intersecting course at crash speed, in either direction', () => {
    expect(read(ship, [body]).danger).toBe(true);
    expect(read({ ...ship, speed: -5 }, [body]).danger).toBe(false);
    expect(read({ ...ship, speed: -5 }, [{ ...body, at: [0, 0, 7] }]).danger).toBe(true);
    expect(read({ ...ship, speed: 0, slip: [4, 0, 0] }, [{ ...body, at: [7, 0, 0] }]).danger).toBe(true);
  });
  it('keeps the warning clear for a slow contact, a grazing pass or a distant body', () => {
    expect(read({ ...ship, speed: SHIP.crash }, [{ ...body, at: [0, 0, -2] }]).danger).toBe(false);
    expect(read(ship, [{ ...body, at: [body.r + SHIP.radius - 0.02, 0, -5] }]).danger).toBe(false);
    expect(read(ship, [{ ...body, at: [0, 0, -40] }]).danger).toBe(false);
  });
  it('reads the trench floor and skips the broad proxies for shaped hulls', () => {
    const trench = { ...body, at: [0, 0, -14], r: 8, band: { floor: 1, half: 1, arc: Math.PI } };
    expect(read(ship, [trench]).danger).toBe(false);
    expect(read({ ...ship, z: -7 }, [trench]).danger).toBe(true);
    expect(createFlightPath().read(ship, [body], 0, () => false).danger).toBe(false);
  });
  it('rechecks the solids on a clock and clears a warning immediately when stopped', () => {
    const path = createFlightPath();
    const course = path.read(ship, [body], 0);
    expect(course.danger).toBe(true);
    expect(path.read(ship, [], 0.01)).toBe(course);
    expect(course.danger).toBe(true);
    expect(path.read(ship, [], 0.2).danger).toBe(false);
    expect(path.read(ship, [body], 0.4).danger).toBe(true);
    expect(path.read({ ...ship, speed: 0 }, [], 0.41)).toBeNull();
    expect(path.read(ship, [], 0.42).danger).toBe(false);
  });
});
