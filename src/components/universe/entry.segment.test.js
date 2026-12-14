import { describe, expect, it } from 'vitest';
import { ENTRY, airTop, entering } from './entry';
import { SHIP } from './ship';

// Into a body's air between two frames (the coordinator's, from E2's dive at the boost into a small moon): the segment
// flown from the ship as it was, not only the point it's at now. A body (a generated moon's ball, as sceneLanding.js
// gathers it): its middle at the origin, its radius r, its air's top r × AIR
const moon = (r) => ({ id: 'moon', at: [0, 0, 0], r });
// a ship along −z (heading 0) at z, at `speed`, level
const at = (z, speed = SHIP.boost, x = 0) => ({ x, y: 0, z, heading: 0, pitch: 0, bank: 0, speed, vy: 0, lift: 0 });

describe('entering, the segment flown', () => {
  it('a ship at the boost that crossed a small moon’s air between two frames, and its solid too, is going in: hot', () => {
    const m = moon(1);
    const was = at(airTop(m) + 0.1); // (outside the air)
    const now = at(-airTop(m) - 0.1); // (out the far side: through the air and the moon both, in one frame)
    expect(entering(now, [m])).toBeNull(); // (the point alone: nothing)
    const e = entering(now, [m], was);
    expect(e).toMatchObject({ id: 'moon', kind: 'hot' });
    expect(e.speed).toBeCloseTo(SHIP.boost);
    // (where it went in: the air's top on the near side, its height over the ground the air's depth)
    expect(e.n[2]).toBeCloseTo(1);
    expect(e.h).toBeCloseTo(airTop(m) - m.r);
  });

  it('pushed back out to the solid’s face by the step, it goes in where it crossed the air, at the speed it came in at', () => {
    const m = moon(7.63); // (E:1,0:256:3:2, Clecaecal III: its air 1.5 deep)
    const was = at(airTop(m) + 0.3);
    const now = { ...at(m.r + SHIP.radius), speed: 0 }; // (met the solid this frame: stopped against it)
    const e = entering(now, [m], was);
    expect(e).toMatchObject({ id: 'moon', kind: 'hot' });
    expect(e.speed).toBeCloseTo(SHIP.boost); // (the speed it flew in with, not the stop)
    expect(e.n[2]).toBeCloseTo(1);
  });

  it('at a speed it can land at, the same crossing is a landing', () => {
    const m = moon(1);
    const e = entering(at(-0.5, SHIP.cruise), [m], at(airTop(m) + 0.05, SHIP.cruise));
    expect(e).toMatchObject({ id: 'moon', kind: 'enter' });
    expect(SHIP.cruise).toBeLessThan(ENTRY.fast);
  });

  it('a segment that passes the air by, or skims along it, or comes out of it, is not going in', () => {
    const m = moon(1);
    const top = airTop(m);
    expect(entering(at(-3, SHIP.boost, top + 0.2), [m], at(3, SHIP.boost, top + 0.2))).toBeNull(); // (wide of it)
    const out = { ...at(top + 0.5), heading: Math.PI }; // (flying away, +z)
    expect(entering(out, [m], { ...at(top - 0.1), heading: Math.PI })).toBeNull(); // (from inside, out)
  });

  it('with no segment, or one already inside the air, it is what it was: the point', () => {
    const m = moon(2);
    const inside = at(airTop(m) - 0.1, SHIP.cruise);
    expect(entering(inside, [m], at(airTop(m) - 0.05, SHIP.cruise))).toEqual(entering(inside, [m]));
    expect(entering(at(airTop(m) + 1), [m], null)).toBeNull();
  });
});
