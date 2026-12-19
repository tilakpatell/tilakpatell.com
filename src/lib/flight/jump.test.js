import { describe, expect, it } from 'vitest';
import { CLEAR, DROP, GLIDE, LAUNCH, LENGTH, alignInput, clearLine, dropAt, glideAt, launchAt, launchTime, lengthOf, paceOf } from './jump';

// each map's own drive, as speedFeel.test.js has them
const UNIVERSE = { cruise: 3.3, boost: 12, top: 900 };
const GALAXY = { cruise: 3.3, boost: 12, top: 360 };

describe('the jump: how fast the ship is going into it', () => {
  it('reads nothing standing or cruising, some at the boost and all of it at super speed’s top', () => {
    expect(paceOf({ ...UNIVERSE, speed: 0 })).toBe(0);
    expect(paceOf({ ...UNIVERSE, speed: UNIVERSE.cruise })).toBe(0);
    const boost = paceOf({ ...UNIVERSE, speed: 12 });
    const pulse = paceOf({ ...UNIVERSE, speed: 300 });
    expect(boost).toBeGreaterThan(0.2);
    expect(pulse).toBeGreaterThan(boost);
    expect(paceOf({ ...UNIVERSE, speed: 900 })).toBeCloseTo(1, 9);
    expect(paceOf({ ...UNIVERSE, speed: 5000 })).toBe(1);
    // (backing up, or nothing known: standing)
    expect(paceOf({ ...UNIVERSE, speed: -2 })).toBe(0);
    expect(paceOf({ ...UNIVERSE, speed: NaN })).toBe(0);
  });
  it('reads the same share of either map’s drive the same', () => {
    const at = (m, k) => paceOf({ ...m, speed: m.boost * (m.top / m.boost) ** k });
    for (const k of [0.2, 0.6]) expect(at(GALAXY, k)).toBeCloseTo(at(UNIVERSE, k), 9);
  });
});

describe('the jump: coming round onto it', () => {
  const base = { cruise: 3.3, boost: 12 };
  it('maintains smooth forward cruise momentum while turning onto the line', () => {
    expect(alignInput({ ...base, speed: 1, aligned: 0 })).toEqual({ throttle: 0.5, boost: false });
    expect(alignInput({ ...base, speed: 40, aligned: 0.2 })).toEqual({ throttle: 0.5, boost: false });
  });
  it('keeps a fast ship’s way once it’s near the line, boosting if it was', () => {
    expect(alignInput({ ...base, speed: 40, aligned: 0.97 })).toEqual({ throttle: 1, boost: true });
    expect(alignInput({ ...base, speed: 3.6, aligned: 0.97 })).toEqual({ throttle: 1, boost: false });
    expect(alignInput({ ...base, speed: 1, aligned: 0.97 })).toEqual({ throttle: 1, boost: false });
  });
});

describe('the jump: its length', () => {
  it('never holds a jump’s tunnel for a blink: even a hop has seconds of it (the owner saw one frame)', () => {
    // (the tunnel's own 650 ms and this: 2 s at least, and the far side of the map over 4)
    expect(lengthOf(10)).toBeGreaterThanOrEqual(1.4);
    expect(lengthOf(LENGTH.far)).toBeGreaterThanOrEqual(3.4);
  });

  it('is a breath for a hop and grows by the log of the distance to its most', () => {
    expect(lengthOf(10)).toBe(LENGTH.least);
    expect(lengthOf(LENGTH.near)).toBe(LENGTH.least);
    expect(lengthOf(LENGTH.far)).toBeCloseTo(LENGTH.most, 9);
    expect(lengthOf(LENGTH.far * 10)).toBe(LENGTH.most);
    const mid = lengthOf(Math.sqrt(LENGTH.near * LENGTH.far));
    expect(mid).toBeCloseTo((LENGTH.least + LENGTH.most) / 2, 9);
    // (each doubling counts alike: a longer jump is never shorter)
    let last = 0;
    for (let d = 100; d < 2e6; d *= 1.7) {
      const s = lengthOf(d);
      expect(s).toBeGreaterThanOrEqual(last);
      last = s;
    }
  });
  it('takes a map’s own reach, and nothing it can’t read', () => {
    expect(lengthOf(1000, { near: 10, far: 1000, least: 0.5, most: 3 })).toBeCloseTo(3, 9);
    expect(lengthOf(NaN)).toBe(LENGTH.least);
  });
});

describe('the jump: the launch, before the flash', () => {
  it('is shorter the faster the ship already is', () => {
    expect(launchTime(0)).toBe(LAUNCH.most);
    expect(launchTime(1)).toBe(LAUNCH.least);
    expect(launchTime(0.5)).toBeLessThan(LAUNCH.most);
    expect(launchTime(NaN)).toBe(LAUNCH.most);
  });
  it('from behind: the camera lets the ship go and it draws out into a streak up the line', () => {
    const d = launchTime(0);
    const start = launchAt(0, d, { pace: 0 });
    const end = launchAt(d, d, { pace: 0 });
    expect(start.go).toBe(0);
    expect(start.stretch).toBe(1);
    expect(end.k).toBe(1);
    expect(end.go).toBeCloseTo(LAUNCH.reach, 9);
    expect(end.stretch).toBeCloseTo(LAUNCH.stretch, 9);
    expect(end.thin).toBeLessThan(1);
    expect(end.hold).toBe(1);
    // (eased in, so a ship already moving doesn't jolt the camera to a stop)
    expect(launchAt(0.02, d).hold).toBeLessThan(0.5);
    // it goes faster and faster, never back
    let go = -1;
    let speed = -1;
    for (let t = 0; t <= d; t += d / 30) {
      const a = launchAt(t, d, { pace: 0 });
      expect(a.go).toBeGreaterThanOrEqual(go);
      expect(a.speed).toBeGreaterThanOrEqual(speed - 1e-9);
      go = a.go;
      speed = a.speed;
    }
  });
  it('carries a fast ship’s speed in from the first frame, where a standing one starts slow', () => {
    const slow = launchAt(0.05, launchTime(0), { pace: 0 });
    const fast = launchAt(0.05, launchTime(1), { pace: 1 });
    expect(fast.speed).toBeGreaterThan(slow.speed * 3);
    expect(launchAt(0, launchTime(1), { pace: 1 }).speed).toBeGreaterThan(0);
  });
  it('from the seat: the lens opens and the ride shakes more than from behind', () => {
    const d = launchTime(0);
    const seat = launchAt(d, d, { first: true });
    const behind = launchAt(d, d, { first: false });
    expect(seat.fov).toBeGreaterThan(behind.fov);
    expect(seat.shake).toBeGreaterThan(behind.shake);
    expect(launchAt(0, d, { first: true }).fov).toBe(0);
  });
  it('is clamped either side, and survives a zero length', () => {
    expect(launchAt(-1, 1).k).toBe(0);
    expect(launchAt(9, 1).k).toBe(1);
    expect(launchAt(0.1, 0).k).toBe(1);
  });
});

describe('the jump: dropping out at the far end', () => {
  it('comes in drawn long and snaps forward from back to park, the lens closing back', () => {
    const start = dropAt(0);
    const end = dropAt(DROP.time);
    expect(DROP.time).toBeCloseTo(0.35, 6);
    expect(start.stretch).toBeCloseTo(DROP.stretch, 9);
    expect(start.back).toBeCloseTo(DROP.back, 9);
    expect(start.thin).toBeLessThan(1);
    expect(end.stretch).toBe(1);
    expect(end.thin).toBe(1);
    expect(end.back).toBe(0);
    expect(end.done).toBe(true);
    expect(start.done).toBe(false);
    // most of the snap is early: halfway, most of the stretch and back offset have gone
    expect(dropAt(DROP.time / 2).stretch - 1).toBeLessThan((DROP.stretch - 1) * 0.25);
    expect(dropAt(DROP.time / 2).back).toBeLessThan(DROP.back * 0.25);
    expect(dropAt(DROP.time * 2).stretch).toBe(1);
  });
});

describe('the jump: out of a crew’s door', () => {
  it('comes out short of its park with the way it went in, and coasts to rest on it', () => {
    const start = glideAt(0);
    expect(start.back).toBeCloseTo(GLIDE.back, 9);
    expect(start.fov).toBeCloseTo(GLIDE.fov, 9);
    expect(start.done).toBe(false);
    const end = glideAt(GLIDE.time);
    expect(end.back).toBe(0);
    expect(end.fov).toBe(0);
    expect(end.done).toBe(true);
    // never backing up: nearer its park every step, quickest at the mouth
    let was = start.back;
    let step = Infinity;
    for (let t = 0.05; t <= GLIDE.time + 1e-9; t += 0.05) {
      const b = glideAt(t).back;
      expect(b).toBeLessThanOrEqual(was);
      expect(was - b).toBeLessThanOrEqual(step + 1e-12);
      step = was - b;
      was = b;
    }
    // and at rest on it: no step at the end
    expect(glideAt(GLIDE.time - 0.01).back).toBeLessThan(1e-4);
    // well clear of the chase camera (1.1 behind the ship, in a ship of 0.26)
    expect(GLIDE.back * 0.26).toBeLessThan(0.7);
    expect(glideAt(Number.NaN).back).toBeCloseTo(GLIDE.back, 9);
  });
});

describe('the jump: the line it launches up, clear of what stands on it', () => {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = (a) => Math.hypot(...a);
  // how far the line from `from` along `dir` passes from a body's middle, in its radii
  const miss = (from, dir, body) => {
    const c = body.at.map((v, i) => v - from[i]);
    const along = dot(c, dir);
    return Math.sqrt(Math.max(0, dot(c, c) - along * along)) / body.r;
  };
  const sun = { id: 'sun', at: [0, 0, -1000], r: 100 };
  const ahead = [0, 0, -1];

  it('keeps the line, the same array, with nothing on it', () => {
    expect(clearLine([0, 0, 0], ahead, [])).toBe(ahead);
    expect(clearLine([0, 0, 0], ahead, [{ id: 'off', at: [900, 0, -1000], r: 100 }])).toBe(ahead);
    expect(clearLine([0, 0, 0], ahead, null)).toBe(ahead);
  });

  it('comes off a sun standing on it, by its disc and the margin, and no further than it must', () => {
    const dir = clearLine([0, 0, 0], ahead, [sun]);
    expect(dir).not.toBe(ahead);
    expect(len(dir)).toBeCloseTo(1, 9);
    expect(miss([0, 0, 0], dir, sun)).toBeGreaterThanOrEqual(CLEAR.margin - 1e-6);
    // (the disc's edge with its margin and the least gap past it, no more)
    expect(Math.acos(dot(dir, ahead))).toBeCloseTo(Math.asin((sun.r * CLEAR.margin) / 1000) + CLEAR.least, 6);
  });

  it('turns the short way: off the side the line already leans to', () => {
    const lean = [0.05, 0, -1].map((v) => v / Math.hypot(0.05, 1));
    const dir = clearLine([0, 0, 0], lean, [sun]);
    expect(dir[0]).toBeGreaterThan(lean[0]);
    expect(Math.abs(dir[1])).toBeLessThan(1e-9);
    const other = clearLine([0, 0, 0], [-lean[0], 0, lean[2]], [sun]);
    expect(other[0]).toBeCloseTo(-dir[0], 9);
  });

  it('dead on, it goes the way the nose already leans, or over it', () => {
    const over = clearLine([0, 0, 0], ahead, [sun]);
    expect(over[1]).toBeGreaterThan(0);
    expect(Math.abs(over[0])).toBeLessThan(1e-9);
    const right = clearLine([0, 0, 0], ahead, [sun], { nose: [1, 0, 0] });
    expect(right[0]).toBeGreaterThan(0);
    expect(Math.abs(right[1])).toBeLessThan(1e-9);
  });

  it('leaves alone what is behind, what the ship is inside, and what stands past where it is going', () => {
    expect(clearLine([0, 0, 0], ahead, [{ id: 'behind', at: [0, 0, 1000], r: 100 }])).toBe(ahead);
    expect(clearLine([0, 0, 0], ahead, [{ id: 'in', at: [0, 0, -50], r: 100 }])).toBe(ahead);
    // (the world it parks short of is on the line, and is where it is going)
    expect(clearLine([0, 0, 0], ahead, [sun], { far: 800 })).toBe(ahead);
    expect(clearLine([0, 0, 0], ahead, [sun], { far: 5000 })).not.toBe(ahead);
  });

  it('clears every body, not only the first: two side by side are gone round both', () => {
    const pair = [sun, { id: 'twin', at: [0, 260, -1000], r: 100 }];
    const dir = clearLine([0, 0, 0], ahead, pair);
    for (const b of pair) expect(miss([0, 0, 0], dir, b)).toBeGreaterThanOrEqual(CLEAR.margin - 1e-6);
    // (over the sun runs into its twin: it goes round another way)
    expect(dir[1]).toBeLessThan(0.2);
  });

  it('skips what is no ball (a hull, a box) and never gives a line that is not a number', () => {
    expect(clearLine([0, 0, 0], ahead, [{ id: 'hull' }, { id: 'nan', at: [0, 0, NaN], r: 5 }, { id: 'flat', at: [0, 0, -10], r: 0 }])).toBe(ahead);
    const close = clearLine([0, 0, 0], ahead, [{ id: 'close', at: [0, 0, -101], r: 100 }]);
    expect(close.every(Number.isFinite)).toBe(true);
    expect(len(close)).toBeCloseTo(1, 9);
  });
});
