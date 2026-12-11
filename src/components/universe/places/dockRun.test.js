import { describe, expect, it } from 'vitest';
import { SINK } from '../gunPull';
import { noseOf } from '../ship';
import { LAUNCH, RUN, SHOT, approachView, dockPath, dockShipAt, fieldOf, inField, launchAt, launchClear, launchShot, sealShot, ventShot } from './dockRun';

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

describe('the way in and out, filmed', () => {
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const cos = (a, b) => (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b);
  // (a home bay's mouth, several units across, the ship under one)
  const bay = { at: [40, 3, -5], face: [1, 0, 0], r: 3 };
  const parked = { x: 70, y: 6, z: 4, heading: Math.PI / 2, pitch: 0, bank: 0, speed: 0.4 };

  it('keeps the ship and the bay before the camera all the way in, close behind the ship as it starts', () => {
    for (const from of [parked, { ...parked, heading: -Math.PI / 2 }, { ...parked, z: -14 }]) {
      const p = dockPath(from, bay);
      const v0 = approachView(p, bay, 0);
      expect(Math.hypot(...sub(v0.pos, at(from)))).toBeLessThan(SHOT.back + SHOT.up + SHOT.side + 0.1);
      for (let t = 0; t <= p.arrive + 1; t += 1 / 30) {
        const s = dockShipAt(p, t);
        const v = approachView(p, bay, t);
        const look = sub(v.look, v.pos);
        expect(cos(look, sub(at(s), v.pos))).toBeGreaterThan(Math.cos((25 * Math.PI) / 180));
        expect(cos(look, sub(bay.at, v.pos))).toBeGreaterThan(Math.cos((30 * Math.PI) / 180));
      }
    }
  });

  it('stops on the doorstep, never nearer the mouth, and moves without a jump', () => {
    const p = dockPath(parked, bay);
    let was = approachView(p, bay, 0).pos;
    let fastest = 0;
    for (let t = 1 / 60; t <= p.arrive + 1; t += 1 / 60) {
      const v = approachView(p, bay, t);
      expect(v.pos[0] - bay.at[0]).toBeGreaterThanOrEqual(SHOT.door); // (out along the face, x here)
      fastest = Math.max(fastest, Math.hypot(...sub(v.pos, was)) * 60);
      was = v.pos;
    }
    expect(fastest).toBeLessThan(RUN.speed * 4); // (no frame jumps: as fast as the ship at most, near enough)
    const end = approachView(p, bay, p.arrive + 1).pos;
    expect(end[0] - bay.at[0]).toBeLessThan(SHOT.door + SHOT.soft);
    expect(Math.hypot(...sub(end, approachView(p, bay, p.arrive + 0.5).pos))).toBeLessThan(1e-3); // (still once the ship is, near enough: it settles)
  });

  it('films the launch from the doorstep, looking at the ship as it comes out', () => {
    const stopped = dockShipAt(dockPath(parked, bay), 100);
    for (const t of [0, 0.5, 1, 2, 4]) {
      const s = launchAt(stopped, bay, t);
      const v = launchShot(s, bay);
      expect(v.pos[0] - bay.at[0]).toBeCloseTo(SHOT.out.door);
      expect(cos(sub(v.look, v.pos), sub(at(s), v.pos))).toBeGreaterThan(Math.cos((12 * Math.PI) / 180));
    }
  });
  it('draws back off the doorway as a home bay’s doors shut, and eases in onto the launch’s shot as they open', () => {
    const p = dockPath(parked, bay);
    const close = (a, b) => expect(dist(a, b)).toBeLessThan(1e-9);
    // (shut: it starts where the run in stopped, and ends SHOT.seal further out and up, still looking where it did)
    close(sealShot(p, bay, 0).pos, approachView(p, bay, p.arrive).pos);
    const shut = sealShot(p, bay, 1);
    close(shut.pos, sub(approachView(p, bay, p.arrive).pos, [-SHOT.seal.back, -SHOT.seal.up, 0]));
    close(shut.look, approachView(p, bay, p.arrive).look);
    expect(sealShot(p, bay, 2).pos).toEqual(shut.pos); // (held once it's through)
    // (opened: from SHOT.vent further out, onto the launch's own shot, which then goes on with the ship)
    const out = launchAt(parked, bay, 0);
    close(ventShot(out, bay, 1).pos, launchShot(out, bay).pos);
    close(ventShot(out, bay, 0).pos, sub(launchShot(out, bay).pos, [-SHOT.vent, 0, 0]));
    let last = ventShot(out, bay, 0).pos;
    for (let k = 0; k <= 1; k += 0.02) {
      const now = ventShot(out, bay, k).pos;
      expect(dist(now, last)).toBeLessThan(0.05); // (no jumps)
      last = now;
    }
  });
});
