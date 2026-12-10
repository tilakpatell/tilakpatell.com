import { describe, expect, it } from 'vitest';
import { SINK } from '../gunPull';
import { noseOf } from '../ship';
import { LAUNCH, RUN, dockPath, dockShipAt, fieldOf, inField, launchAt, launchClear } from './dockRun';

// a mouth 2 units across facing +x, at (40, 3, -5)
const mouth = { at: [40, 3, -5], face: [1, 0, 0], r: 1 };
// a ship parked 20 out along its face, nose toward it (heading π/2 faces −x)
const ship = { x: 60, y: 3, z: -5, heading: Math.PI / 2, pitch: 0, bank: 0, speed: 0.5 };
const at = (s) => [s.x, s.y, s.z];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('the run into a mouth', () => {
  it('takes distance over its speed, inside its bounds', () => {
    expect(dockPath(ship, mouth).time).toBeCloseTo(20 / RUN.speed);
    expect(dockPath({ ...ship, x: 41 }, mouth).time).toBe(RUN.min);
    expect(dockPath({ ...ship, x: 400 }, mouth).time).toBe(RUN.max);
    expect(dockPath(ship, mouth).arrive).toBeCloseTo(20 / RUN.speed + RUN.settle);
  });

  it('starts where the ship is and comes in square on the mouth, through it into the bay', () => {
    const p = dockPath(ship, mouth);
    expect(dist(at(dockShipAt(p, 0)), at(ship))).toBeLessThan(1e-9);
    const end = dockShipAt(p, p.time);
    expect(dist(at(end), mouth.at)).toBeLessThan(1e-6);
    expect(noseOf(end)[0]).toBeCloseTo(-1, 3); // (nose in, against the face)
    const stopped = dockShipAt(p, p.arrive + 5);
    expect(dist(at(stopped), [40 - SINK, 3, -5])).toBeLessThan(1e-3);
  });

  it('comes round from a ship parked facing away', () => {
    const p = dockPath({ ...ship, heading: -Math.PI / 2 }, mouth);
    let far = 0;
    for (let t = 0; t <= p.time; t += 0.05) far = Math.max(far, dist(at(dockShipAt(p, t)), mouth.at));
    expect(far).toBeLessThan(40); // (it swings out, not off into space)
    expect(dist(at(dockShipAt(p, p.time)), mouth.at)).toBeLessThan(1e-6);
  });

  it('is in the field from RUN.field radii out, and never leaves it', () => {
    const p = dockPath(ship, mouth);
    expect(fieldOf(mouth)).toBe(RUN.field);
    expect(p.field).toBeGreaterThan(0);
    expect(p.field).toBeLessThan(p.time);
    expect(20 - (20 - dist(at(dockShipAt(p, p.field)), mouth.at))).toBeCloseTo(RUN.field, 1);
    expect(inField(p, p.field - 0.01)).toBe(false);
    for (let t = p.field; t < p.arrive; t += 0.1) expect(inField(p, t)).toBe(true);
    // a ship starting in the field is in it at once
    expect(dockPath({ ...ship, x: 41.5 }, mouth).field).toBe(0);
  });
});

describe('the launch out of it', () => {
  it('starts still where the run in stopped, and goes out along the face, nose out', () => {
    const s0 = launchAt(ship, mouth, 0);
    expect(dist(at(s0), [40 - SINK, 3, -5])).toBeLessThan(1e-9);
    expect(s0.speed).toBe(0);
    const s1 = launchAt(ship, mouth, 1);
    expect(s1.x).toBeGreaterThan(s0.x);
    expect(noseOf(s1)[0]).toBeCloseTo(1, 6);
    expect(s1.speed).toBeCloseTo(LAUNCH.accel);
    expect(launchAt(ship, mouth, 10).speed).toBe(LAUNCH.speed);
  });

  it('points up a mouth that faces up', () => {
    const up = { ...mouth, face: [0, 1, 0] };
    const s = launchAt(ship, up, 2);
    expect(s.pitch).toBeCloseTo(Math.PI / 2);
    expect(s.y).toBeGreaterThan(3);
    expect(s.heading).toBe(ship.heading);
  });

  it('is clear once past the field', () => {
    let t = 0;
    while (!launchClear(mouth, t)) t += 0.01;
    expect(dist(at(launchAt(ship, mouth, t)), mouth.at)).toBeCloseTo(RUN.field, 1);
    expect(t).toBeLessThan(4);
  });
});
