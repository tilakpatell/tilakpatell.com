import { describe, expect, it } from 'vitest';
import { STATES, readMouth } from './mouthReading';
import { FLY_IN, fliesIn, homeBerth, mouthAt } from './homeBays';
import { mouthOf } from './stationKit';
import { METRE } from '../foot';
import { byId } from '../universes';

const m = Object.freeze({ at: [0, 0, 0], face: [0, 0, 1], r: 3 });
const nose = [0, 0, -1];
const ship = (x, y, z, speed = 2) => ({ x, y, z, speed });

describe('a station mouth’s read-only face', () => {
  it('reads nothing where there is no mouth or no ship', () => {
    expect(readMouth({ mouth: null, ship: ship(0, 0, 2), nose })).toBeNull();
    expect(readMouth({ mouth: m, ship: null, nose })).toBeNull();
  });

  it('gives the run in’s four tests as meters, in metres, metres a second and radians, against the rule’s own limits', () => {
    const r = readMouth({ mouth: m, ship: ship(1, 0, 2, 2), nose });
    expect(r.out.value).toBeCloseTo(2 / METRE, 6);
    expect(r.out.max).toBeCloseTo((m.r * FLY_IN.ahead) / METRE, 6);
    expect(r.off.value).toBeCloseTo(1 / METRE, 6);
    expect(r.off.max).toBeCloseTo((m.r * FLY_IN.reach) / METRE, 6);
    expect(r.angle.value).toBeCloseTo(0, 6);
    expect(r.angle.max).toBeCloseTo(Math.acos(FLY_IN.nose), 6);
    expect(r.speed.value).toBeCloseTo(2 / METRE, 6);
    expect(r.speed.min).toBeCloseTo(FLY_IN.speed / METRE, 6);
    expect(r.state).toBe('in');
    expect(STATES).toContain(r.state);
  });

  it('names the first test a ship fails, in the rule’s order', () => {
    expect(readMouth({ mouth: m, ship: ship(0, 0, -0.5), nose }).state).toBe('behind');
    expect(readMouth({ mouth: m, ship: ship(0, 0, m.r * FLY_IN.ahead + 0.1), nose }).state).toBe('far');
    expect(readMouth({ mouth: m, ship: ship(m.r * FLY_IN.reach + 0.1, 0, 2), nose }).state).toBe('wide');
    expect(readMouth({ mouth: m, ship: ship(0, 0, 2), nose: [1, 0, 0] }).state).toBe('angle');
    expect(readMouth({ mouth: m, ship: ship(0, 0, 2, 0.05), nose }).state).toBe('slow');
  });

  it('says “in” exactly where the scene lands a ship flown in by hand (homeBays.js’s fliesIn), over a grid of ships', () => {
    const noses = [nose, [1, 0, 0], [0, 0, 1], [0.6, 0, -0.8], [0, -0.7071, -0.7071]];
    for (let x = -6; x <= 6; x += 1.5)
      for (let y = -3; y <= 3; y += 1.5)
        for (let z = -1; z <= 6; z += 0.75)
          for (const n of noses)
            for (const speed of [0.05, 0.5, -2])
              expect(readMouth({ mouth: m, ship: ship(x, y, z, speed), nose: n }).state === 'in').toBe(fliesIn(m, ship(x, y, z, speed), n));
  });

  it('gives the mouth’s size: a hull’s door from its tunnel, any other mouth as its reach’s disc', () => {
    const own = homeBerth(byId('home'), 0, [0, 0, 0]).mouth;
    const a = readMouth({ mouth: own, ship: ship(own.at[0], own.at[1], own.at[2] + 1), nose });
    const t = own.shape.tunnel[0];
    expect(a.size.width).toBeCloseTo(((t.a1 - t.a0) * own.shape.s) / METRE, 6);
    expect(a.size.height).toBeCloseTo(((t.y1 - t.y0) * own.shape.s) / METRE, 6);
    const old = mouthAt([0, 0, 0], 10, 0);
    expect(readMouth({ mouth: old, ship: ship(0, 0, 5), nose }).size).toEqual({ width: (2 * old.r) / METRE, height: (2 * old.r) / METRE });
  });

  it('reads a generated station’s mouth the same way', () => {
    const g = mouthOf(null, [0, 0, 0], 1);
    const r = readMouth({ mouth: g, ship: ship(g.at[0], g.at[1], g.at[2]), nose });
    expect(STATES).toContain(r.state);
    expect(r.out.value).toBeCloseTo(0, 6);
  });

  it('changes nothing it reads', () => {
    const mouth = structuredClone(m);
    const s = ship(1, 0, 2);
    readMouth({ mouth, ship: s, nose });
    expect(mouth).toEqual(m);
    expect(s).toEqual(ship(1, 0, 2));
  });
});
