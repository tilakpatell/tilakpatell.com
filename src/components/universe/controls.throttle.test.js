import { afterEach, describe, expect, it, vi } from 'vitest';
import { readPad } from '../games/pad';
import { DEFAULTS, THROTTLE_SET, keyAxes, readControls, setThrottle, throttleMem, throttleOff } from './controls';
import { OPEN_SPACE, SHIP, SPACE, cruiseOf, spawn, step } from './ship';

const DT = 1 / 60;
// `frames` of the keys as keyAxes gives them (W − S) and the pad's reading, the throttle each gives, the last returned
const run = (mem, frames, keys = 0, pad = null, boost = false, dt = DT) => {
  let out = 0;
  for (let i = 0; i < frames; i++) out = setThrottle(mem, keys, pad, boost, dt);
  return out;
};
const tap = (mem, keys) => (run(mem, 6, keys), run(mem, 1, 0)); // (a tap: a tenth of a second down)

describe('the throttle setting', () => {
  it('is Hold W as it comes, Set it if chosen, and Hold W from anything unreadable', () => {
    expect(DEFAULTS.throttle).toBe('hold');
    expect(readControls({}).throttle).toBe('hold');
    expect(readControls({ throttle: 'set' }).throttle).toBe('set');
    expect(readControls({ throttle: 'cruise' }).throttle).toBe('hold');
  });
});

describe('a throttle set with the keys', () => {
  it('goes up a quarter a tap of W, to all of it, and down a quarter a tap of S', () => {
    const m = throttleMem();
    expect(tap(m, 1)).toBe(0.25);
    expect(tap(m, 1)).toBe(0.5);
    tap(m, 1);
    expect(tap(m, 1)).toBe(1);
    expect(tap(m, 1)).toBe(1);
    expect(tap(m, -1)).toBe(0.75);
  });

  it('steps from between the quarters to the next one, either way', () => {
    const m = throttleMem();
    m.set = 0.6;
    expect(tap(m, 1)).toBe(0.75);
    m.set = 0.6;
    expect(tap(m, -1)).toBe(0.5);
  });

  it('holds what it was set to with the keys let go: the same share for half a minute', () => {
    const m = throttleMem();
    tap(m, 1);
    tap(m, 1);
    for (let i = 0; i < 30 * 60; i++) expect(setThrottle(m, 0, null, false, DT)).toBe(0.5);
  });

  it('runs on held past its wait, at its ramp a second', () => {
    const m = throttleMem();
    const after = Math.ceil(THROTTLE_SET.after / DT);
    expect(run(m, after, 1)).toBe(0.25);
    const at = run(m, 1, 1);
    expect(run(m, 30, 1) - at).toBeCloseTo(THROTTLE_SET.ramp * 30 * DT, 9);
    expect(run(m, 120, 1)).toBe(1);
  });

  it('is the reverse with S at nothing, at once, as it always was; let go, nothing', () => {
    const m = throttleMem();
    expect(run(m, 30, -1)).toBe(-1);
    expect(run(m, 1, 0)).toBe(0);
  });

  it('is the reverse with S held on past nothing, only after its wait there; let go, nothing', () => {
    const m = throttleMem();
    tap(m, 1);
    expect(setThrottle(m, -1, null, false, DT)).toBe(0); // (the tap down to nothing)
    expect(run(m, Math.floor(THROTTLE_SET.after / DT) - 1, -1)).toBe(0);
    expect(run(m, 3, -1)).toBe(-1);
    expect(run(m, 1, 0)).toBe(0);
  });

  it('is all of it with the boost held and any of it set, and nothing with nothing set', () => {
    const m = throttleMem();
    expect(run(m, 10, 0, null, true)).toBe(0);
    tap(m, 1);
    expect(run(m, 10, 0, null, true)).toBe(1);
    expect(run(m, 1, 0, null, false)).toBe(0.25);
  });

  it('is let go of: nothing set (the autopilot, a jump, the guns taking the stick, the window losing the keys)', () => {
    const m = throttleMem();
    tap(m, 1);
    throttleOff(m);
    expect(run(m, 10, 0)).toBe(0);
  });

  it('stays a number with a frame of nothing, no number, or a long stall', () => {
    for (const dt of [0, Number.NaN, -1, 10, Infinity]) {
      const m = throttleMem();
      for (const keys of [1, 1, 0, -1, -1, -1, 0]) {
        const t = setThrottle(m, keys, { ly: -1 }, false, dt);
        expect(Number.isFinite(t)).toBe(true);
        expect(Math.abs(t)).toBeLessThanOrEqual(1);
        expect(m.set).toBeGreaterThanOrEqual(0);
        expect(m.set).toBeLessThanOrEqual(1);
      }
    }
    const m = throttleMem();
    m.set = Number.NaN;
    expect(setThrottle(m, 0, null, false, DT)).toBe(0);
  });
});

describe('a throttle set with a controller', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stick = (ly, more = {}) => {
    vi.stubGlobal('navigator', { getGamepads: () => [{ connected: true, mapping: 'standard', axes: [0, ly, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: Boolean(more[i]), value: more[i] ? 1 : 0 })) }] });
    return readPad();
  };

  it('nudges it with the left stick, up more and back less, and its centre holds it', () => {
    const m = throttleMem();
    expect(run(m, 60, 0, stick(-1))).toBeCloseTo(THROTTLE_SET.pad, 5);
    expect(run(m, 600, 0, stick(0))).toBeCloseTo(THROTTLE_SET.pad, 5);
    expect(run(m, 30, 0, stick(1))).toBeCloseTo(THROTTLE_SET.pad / 2, 5);
  });

  it('holds it with the stick resting a little off centre, inside its dead zone', () => {
    const m = throttleMem();
    m.set = 0.5;
    for (const ly of [0.05, -0.05, 0.09, -0.09]) expect(run(m, 600, 0, stick(ly))).toBe(0.5);
  });

  it('is the reverse pulled back at nothing past its wait, as far as it’s pulled', () => {
    const m = throttleMem();
    const back = stick(0.59); // (a half pull, past the dead zone)
    expect(run(m, Math.floor(THROTTLE_SET.after / DT) - 1, 0, back)).toBe(0);
    expect(run(m, 3, 0, back)).toBeCloseTo(-back.ly, 5);
    expect(run(m, 1, 0, stick(0))).toBe(0);
  });

  it('takes its left trigger as S', () => {
    const m = throttleMem();
    m.set = 1;
    expect(run(m, 1, 0, stick(0, { 6: true }))).toBe(0.75);
  });
});

describe('a throttle set with the touch stick', () => {
  // (`up`: stickInput's throttle, the drag's up held to its throw and dead zone, -1 to 1)
  const drag = (mem, frames, up) => {
    let out = 0;
    for (let i = 0; i < frames; i++) out = setThrottle(mem, 0, null, false, DT, up);
    return out;
  };

  it('nudges it as a controller’s left stick does: up raises it, let go holds it, back lowers it', () => {
    const m = throttleMem();
    expect(drag(m, 60, 1)).toBeCloseTo(THROTTLE_SET.pad, 5);
    expect(drag(m, 600, 0)).toBeCloseTo(THROTTLE_SET.pad, 5); // (the thumb lifted: the speed held)
    expect(drag(m, 30, -1)).toBeCloseTo(THROTTLE_SET.pad / 2, 5);
    expect(drag(m, 600, 0)).toBeCloseTo(THROTTLE_SET.pad / 2, 5);
  });

  it('is the reverse held back at nothing past its wait, and nothing once let go', () => {
    const m = throttleMem();
    expect(drag(m, Math.floor(THROTTLE_SET.after / DT) - 1, -0.5)).toBe(0);
    expect(drag(m, 3, -0.5)).toBeCloseTo(-0.5, 5);
    expect(drag(m, 1, 0)).toBe(0);
  });

  it('says while the stick is moving the set, for the HUD’s readout, and stops once the thumb lifts', () => {
    const m = throttleMem();
    drag(m, 10, 0.6);
    expect(m.nudging).toBe(true);
    drag(m, 1, 0);
    expect(m.nudging).toBe(false);
    run(m, 6, 1); // (the keys never show it: W’s taps are as they were)
    expect(m.nudging).toBe(false);
  });

  it('adds to a controller’s stick, held to all of it, and keeps the boost full', () => {
    const m = throttleMem();
    const pad = { ly: -1 };
    for (let i = 0; i < 60; i++) setThrottle(m, 0, pad, false, DT, 1);
    expect(m.set).toBeCloseTo(THROTTLE_SET.pad, 5); // (the two together no faster than one stick all the way)
    m.set = 0.25;
    expect(setThrottle(m, 0, null, true, DT, 0)).toBe(1);
  });

  it('is gone with the set: throttleOff lets go of the readout too', () => {
    const m = throttleMem();
    drag(m, 10, 1);
    throttleOff(m);
    expect(m).toMatchObject({ set: 0, nudging: false });
  });
});

// the ship flown on it (ship.js's step, out in the open at cruise)
const fly = (seconds, throttleAt) => {
  let s = { ...spawn(), x: 350, y: 0, z: 0, speed: 0 }; // (in home's open space: the map's middle is Earth now, where a ship is on its approach)
  let far = 0;
  const speeds = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    const before = s;
    s = step(s, { throttle: throttleAt(i * DT), turn: 0, climb: 0, roll: 0 }, DT, [], OPEN_SPACE).ship;
    far += Math.hypot(s.x - before.x, s.y - before.y, s.z - before.z);
    speeds.push(s.speed);
  }
  return { s, far, speeds };
};

describe('the ship on a throttle set', () => {
  it('holds a set half of the cruise within 2% for half a minute, hands off', () => {
    const m = throttleMem();
    run(m, 6, 1);
    run(m, 6, 0);
    run(m, 6, 1);
    const { speeds } = fly(40, () => setThrottle(m, 0, null, false, DT));
    const want = 0.5 * SHIP.cruise;
    for (const v of speeds.slice(10 * 60)) expect(Math.abs(v - want) / want).toBeLessThan(0.02);
  });

  it('takes the step of a tap of W, and the stop of S held from all of it, pinned', () => {
    // (a tap of W from at rest: to ¼ of the cruise, at 90% of it in 0.2 s, and 3.2 units flown in 4 s)
    const up = throttleMem();
    const step1 = fly(4, (t) => setThrottle(up, t < 0.1 ? 1 : 0, null, false, DT));
    expect(step1.s.speed).toBeCloseTo(0.25 * SHIP.cruise, 2);
    const at90 = step1.speeds.findIndex((v) => v >= 0.9 * 0.25 * SHIP.cruise) * DT;
    expect(at90).toBeCloseTo(0.2, 2);
    expect(step1.far).toBeCloseTo(3.21, 1);
    // (S held from all of it at cruise: down a quarter at once, then run down to nothing; stopped in 1.32 s and 2.07 units)
    const down = throttleMem();
    down.set = 1;
    const first = fly(6, () => 1);
    let s = first.s;
    let far = 0;
    let t = 0;
    while (s.speed > 1e-3 && t < 10) {
      const before = s;
      s = step(s, { throttle: Math.max(0, setThrottle(down, -1, null, false, DT)), turn: 0, climb: 0, roll: 0 }, DT, [], OPEN_SPACE).ship;
      far += Math.hypot(s.x - before.x, s.y - before.y, s.z - before.z);
      t += DT;
    }
    expect(t).toBeCloseTo(1.32, 1);
    expect(far).toBeCloseTo(2.07, 1);
  });

  it('is lifted on the approach to a world as the hand chose: none at a set quarter, all of it at a set full', () => {
    const at = (share) => {
      const m = Object.assign(throttleMem(), { set: share });
      let x = { ...spawn(), speed: 0 };
      for (let i = 0; i < 20 * 60; i++) x = step(x, { throttle: setThrottle(m, 0, null, false, DT) }, DT, [], { ...SPACE, approachAt: () => 1 }).ship;
      return x.speed;
    };
    expect(at(0.25)).toBeCloseTo(0.25 * SHIP.cruise, 2);
    expect(at(1)).toBeCloseTo(SHIP.approach, 2);
  });

  it('flies the keys’ way round with Hold W: the keys’ throttle as it always was', () => {
    expect(keyAxes({ up: true }, DEFAULTS).throttle).toBe(1);
    expect(keyAxes({}, DEFAULTS).throttle).toBe(0);
  });

  it('marks the cruise as the step works it out for what’s fitted', () => {
    expect(cruiseOf(undefined)).toBe(SHIP.cruise);
    expect(cruiseOf({ cruise: 1.2 })).toBeCloseTo(SHIP.cruise * 1.2, 9);
    expect(cruiseOf({ cruise: 9 })).toBeCloseTo(SHIP.cruise * 1.2, 9);
  });
});
