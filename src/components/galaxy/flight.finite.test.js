import { describe, expect, it } from 'vitest';
import { autopilot, spawn, step } from '../universe/ship';
import { makeSpace, parkBy } from './space';

// The galaxy's ship stepped as galaxy/scene.js steps it (universe/ship.js's
// step on the galaxy's own space), from its arrival through a frame of no
// time (a first frame, a held one), idling, the throttle and the boost, and
// the autopilot to a park: every number on it stays a number. (A frame of 0
// once made the whole ship NaN, the camera with it: the galaxy drew black.)
const tatooine = { id: 'planet', name: 'Tatooine', at: [0, 0, 0], r: 40, reach: 84, goal: true, planet: true };
const station = { id: 'port', at: [300, 0, -200], r: 6, reach: 12, goal: true };
const space = makeSpace([tatooine, station]);
const finite = (s, what) => {
  for (const [k, v] of Object.entries(s)) {
    if (typeof v === 'number') expect(Number.isFinite(v), `${what}: ${k}`).toBe(true);
    if (Array.isArray(v)) for (const x of v) expect(Number.isFinite(x), `${what}: ${k}`).toBe(true);
  }
};
const input = (o = {}) => ({ throttle: 0, turn: 0, climb: 0, roll: 0, turnRate: 1, pitchRate: 1, rollRate: 1, level: 1, assist: 1, ...o });

describe('the galaxy’s ship stays a number', () => {
  it('from its arrival against the planet, at a frame of no time, idle, on the throttle and the boost', () => {
    // (the arrival: parked at the planet's skin, as the scene puts it)
    let s = { ...spawn(null, { x: -2.65, y: 0, z: 40.06, heading: -0.066 }), speed: 0 };
    finite(s, 'arrival');
    for (const [o, dt, what] of [
      [{}, 0, 'a frame of no time'],
      [{}, 1 / 60, 'idle'],
      [{ throttle: 1 }, 1 / 60, 'throttle'],
      [{ throttle: 1, boost: true }, 1 / 60, 'boost'],
      [{ throttle: 1, assist: 0.4, turn: 1 }, 1 / 60, 'turning, the assist down'],
      [{ throttle: 1, assist: 0.4 }, 0, 'a frame of no time, the assist down'],
    ]) {
      for (let i = 0; i < 90; i++) {
        s = step(s, input(o), dt, space.solids, space).ship;
        finite(s, what);
      }
    }
  });

  it('on the autopilot to a park', () => {
    let s = { ...spawn(null, { x: 0, y: 0, z: 120, heading: 0 }), speed: 0 };
    const park = parkBy(station, [s.x, s.y, s.z], space.solids);
    for (let i = 0; i < 600; i++) {
      const a = autopilot(s, 'port', park, space);
      s = step(s, a.input, i % 7 === 0 ? 0 : 1 / 60, space.solids, space).ship;
      finite(s, `autopilot, frame ${i}`);
      if (a.done) break;
    }
  });
});
