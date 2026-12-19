import { describe, expect, it } from 'vitest';
import { GIVE, TEMPER, bend, createMemory, createMood, gone, paceOf, sense } from './temper';

// How each kind takes a pilot: a mood a group keeps, sensed each frame from
// where the ship is, how fast it comes and whether it shoots, and how that
// bends each one off its own way.

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const UP = [0, 1, 0];
const AHEAD = [0, 0, -1];
// a group's one member of `size`, `d` off a ship at the origin along +x
const member = (d, size = 10, more = {}) => ({ at: [d, 0, 0], size, i: 0, up: UP, ahead: AHEAD, ...more });
const SHIP = [0, 0, 0];
// `secs` of frames at 30 a second, the ship `near` (in units) and at `speed`
const run = (mood, secs, seen) => {
  for (let k = 0; k < Math.round(secs * 30); k++) sense(mood, { dt: 1 / 30, size: 10, near: Infinity, speed: 0, shot: false, ...seen });
  return mood;
};
const out = () => ({ at: [0, 0, 0], size: 1, glow: 1, look: null, sync: 0 });

describe('every temper', () => {
  it('leaves a group alone with no ship round, and settles in time', () => {
    for (const temper of Object.keys(TEMPER)) {
      const mood = run(createMood(temper), 5, {});
      const o = bend(mood, member(500), null, out());
      expect(o.at, temper).toEqual([500, 0, 0]);
      expect(o.size).toBe(1);
      expect(paceOf(mood)).toBe(1);
      run(mood, 0.5, { shot: true, near: 30 });
      if (temper !== 'jumper') {
        run(mood, 60, {});
        expect(mood.alarm, `${temper} calms`).toBeLessThan(0.05);
      }
    }
  });
  it('never lets the ship through one: a member it’s flown into is put out of its way', () => {
    for (const temper of Object.keys(TEMPER)) {
      // (a calm group and one stirred by a fast ship, each with the ship a unit off a member 10 long)
      for (const seen of [{}, { near: 1, speed: 30 }]) {
        const mood = run(createMood(temper), 1, seen);
        const o = bend(mood, member(1), SHIP, out());
        const clear = 10 * o.size * GIVE.reach + GIVE.pad;
        expect(len(o.at, SHIP), temper).toBeGreaterThanOrEqual(clear - 1e-9);
      }
      // and one the ship is dead on goes out along the group's up
      const o = bend(createMood(temper), member(0), SHIP, out());
      expect(o.at[1], temper).toBeGreaterThan(0);
    }
    // one far enough off is where its own steering has it
    expect(bend(createMood('jumper'), member(20), SHIP, out()).at).toEqual([20, 0, 0]);
  });

  it('remembers a group shot at for the visit, and not one left alone', () => {
    const memory = createMemory();
    const mood = createMood('curious', { id: 'herd:1', memory });
    run(mood, 0.2, { shot: true, near: 50 });
    expect(memory.has('herd:1')).toBe(true);
    expect(createMood('curious', { id: 'herd:1', memory }).wary).toBe(true);
    expect(createMood('curious', { id: 'herd:2', memory }).wary).toBe(false);
  });
});

describe('the curious (drift whales)', () => {
  it('sends the nearest to pace a slow ship that comes in, and stops it short of the ship', () => {
    const mood = run(createMood('curious'), 6, { near: 60, speed: 2, lead: 0 });
    expect(mood.lure).toBeGreaterThan(0.9);
    const o = bend(mood, member(60, 10, { lead: true }), SHIP, out());
    expect(len(o.at, SHIP)).toBeLessThan(30);
    expect(len(o.at, SHIP)).toBeGreaterThanOrEqual(TEMPER.curious.keep * 10 - 1e-9);
    expect(o.look, 'it turns to you').not.toBeNull();
    const other = bend(mood, member(60, 10, { lead: false }), SHIP, out());
    expect(other.at).toEqual([60, 0, 0]);
  });
  it('dives and speeds up when a ship comes in fast, and isn’t curious once shot at', () => {
    const mood = run(createMood('curious'), 0.5, { near: 60, speed: 40 });
    expect(mood.alarm).toBe(1);
    expect(mood.lure).toBe(0);
    const o = bend(mood, member(60), SHIP, out());
    expect(o.at[1]).toBeLessThan(-5);
    expect(paceOf(mood)).toBeGreaterThan(1.2);
    const shy = run(createMood('curious'), 0.2, { shot: true, near: 60 });
    run(shy, 60, { near: 60, speed: 1 });
    expect(shy.lure, 'once wary, never curious').toBe(0);
  });
  it('pays a far ship no mind', () => {
    const mood = run(createMood('curious'), 6, { near: 5000, speed: 2 });
    expect(mood.lure).toBe(0);
    expect(mood.alarm).toBe(0);
  });
});

describe('the jumpers (purrgil)', () => {
  it('ignore a ship flown past fast, but jump one after another when shot at', () => {
    const mood = run(createMood('jumper'), 3, { near: 20, speed: 300 });
    expect(mood.jumpAt).toBeNull();
    run(mood, 1 / 30, { shot: true, near: 20 });
    expect(mood.jumpAt).not.toBeNull();
    const sizes = () => [0, 1, 2].map((i) => bend(mood, member(100, 10, { i }), SHIP, out()).size);
    // (the first goes at once, the next a gap later)
    run(mood, TEMPER.jumper.blink * 0.5, {});
    const half = sizes();
    expect(half[0]).toBeLessThan(1);
    expect(half[2]).toBe(1);
    expect(gone(mood, 3)).toBe(false);
    run(mood, 2 * TEMPER.jumper.gap + TEMPER.jumper.blink, {});
    expect(sizes().every((s) => s === 0)).toBe(true);
    expect(gone(mood, 3)).toBe(true);
  });
  it('lunge forward as they go, in a flash', () => {
    const mood = run(createMood('jumper'), 1 / 30, { shot: true, near: 20 });
    run(mood, TEMPER.jumper.blink * 0.6, {});
    const o = bend(mood, member(100), SHIP, out());
    expect(o.at[2]).toBeLessThan(0);
    expect(o.glow).toBeGreaterThan(1);
  });
});

describe('the skittish (rime rays)', () => {
  it('keep further off the faster a ship comes, and wheel away as one', () => {
    const slow = run(createMood('skittish'), 0.5, { near: 45, speed: 3 });
    expect(slow.alarm, 'a slow ship near is let be').toBe(0);
    const fast = run(createMood('skittish'), 0.5, { near: 45, speed: 30 });
    expect(fast.alarm).toBe(1);
    expect(fast.flight).toBeGreaterThan(slow.flight);
    const o = bend(fast, member(45), SHIP, out());
    expect(o.at[0]).toBeGreaterThan(60);
    expect(o.look[0]).toBeGreaterThan(0.5);
    expect(paceOf(fast)).toBeGreaterThan(1.5);
  });
  it('lean away from even a slow ship that crowds them', () => {
    const mood = run(createMood('skittish'), 0.5, { near: 15, speed: 1 });
    expect(bend(mood, member(15), SHIP, out()).at[0]).toBeGreaterThan(15);
  });
  it('keep twice as far once shot at', () => {
    const wary = run(createMood('skittish'), 0.1, { shot: true, near: 500 });
    run(wary, 30, {});
    run(wary, 0.1, { near: 500, speed: 10 });
    const calm = run(createMood('skittish'), 0.1, { near: 500, speed: 10 });
    expect(wary.flight).toBeCloseTo(calm.flight * 2, 6);
  });
});

describe('the territorial (stone grazers)', () => {
  it('let a slow ship graze beside them', () => {
    const mood = run(createMood('territorial'), 5, { near: 30, speed: 2, lead: 0 });
    expect(mood.charge).toBeNull();
  });
  it('charge a ship that comes in hard, stop short of it, and go back', () => {
    const mood = run(createMood('territorial'), 0.1, { near: 30, speed: 20 });
    expect(mood.charge).not.toBeNull();
    const T = TEMPER.territorial;
    run(mood, T.out + T.hold * 0.5, { near: 30, speed: 0 });
    const lead = bend(mood, member(30, 10, { lead: true }), SHIP, out());
    expect(len(lead.at, SHIP)).toBeCloseTo(T.stop * 10, 5);
    expect(lead.look[0]).toBeLessThan(-0.9);
    const rest = bend(mood, member(40, 10, { lead: false }), SHIP, out());
    expect(rest.at).toEqual([40, 0, 0]);
    expect(rest.look, 'the rest face you').not.toBeNull();
    run(mood, T.hold + T.back + 0.1, { near: 30, speed: 0 });
    expect(mood.charge).toBeNull();
    expect(bend(mood, member(30, 10, { lead: true }), SHIP, out()).at).toEqual([30, 0, 0]);
  });
  it('wait their cool-off before charging again', () => {
    const mood = run(createMood('territorial'), 0.1, { near: 30, speed: 20 });
    const T = TEMPER.territorial;
    run(mood, T.out + T.hold + T.back + 0.2, { near: 30, speed: 20 });
    expect(mood.charge).toBeNull();
    run(mood, T.cool + 0.2, { near: 30, speed: 20 });
    expect(mood.charge).not.toBeNull();
  });
});

describe('the drawn (lantern jellies)', () => {
  it('drift in to a slow ship’s lights, no nearer than they keep, their pulses falling into step', () => {
    const mood = run(createMood('drawn'), 20, { near: 200, speed: 1, size: 2 });
    const o = bend(mood, member(200, 2), SHIP, out());
    expect(o.at[0]).toBeLessThan(200);
    expect(o.at[0]).toBeGreaterThanOrEqual(TEMPER.drawn.keep * 2 - 1e-9);
    expect(o.sync).toBeGreaterThan(0.9);
  });
  it('flash, shrink and scatter from a boost or a shot through them', () => {
    const mood = run(createMood('drawn'), 0.1, { near: 30, speed: 40, size: 2 });
    const o = bend(mood, member(30, 2), SHIP, out());
    expect(o.glow).toBeGreaterThan(2);
    expect(o.size).toBeLessThan(1);
    run(mood, 2, { near: 30, speed: 40, size: 2 });
    expect(bend(mood, member(30, 2), SHIP, out()).at[0]).toBeGreaterThan(30);
  });
});

describe('the seekers (ember skitters)', () => {
  it('leave a cruising ship be, but circle one that boosts through, for a while', () => {
    const idle = run(createMood('seeker'), 3, { near: 100, speed: 3, size: 4 });
    expect(idle.lure).toBe(0);
    const mood = run(createMood('seeker'), 3, { near: 100, speed: 20, size: 4 });
    expect(mood.lure).toBeGreaterThan(0.9);
    const ring = TEMPER.seeker.ring * 4;
    const o = bend(mood, member(100, 4), SHIP, out());
    expect(len(o.at, SHIP)).toBeLessThan(ring * 1.5);
    run(mood, TEMPER.seeker.cling + 5, { near: 100, speed: 0, size: 4 });
    expect(mood.lure).toBeLessThan(0.05);
  });
  it('scatter at a shot, and stop circling smoothly', () => {
    const mood = run(createMood('seeker'), 3, { near: 100, speed: 20, size: 4 });
    run(mood, 0.1, { shot: true, near: 100, size: 4 });
    expect(mood.lure).toBeLessThan(0.5);
    expect(mood.lure).toBeGreaterThan(0);
    run(mood, 0.5, { near: 100, size: 4 });
    expect(mood.lure).toBe(0);
    expect(bend(mood, member(100, 4), SHIP, out()).at[0]).toBeGreaterThan(100);
  });

  it('eases alarm upward rather than snapping to 1 in one frame, and cushions GIVE smoothly', () => {
    const mood = createMood('curious');
    sense(mood, { dt: 1 / 60, size: 10, near: 60, speed: 40 });
    expect(mood.alarm).toBeGreaterThan(0);
    expect(mood.alarm).toBeLessThan(0.5);
    run(mood, 0.5, { near: 60, speed: 40 });
    expect(mood.alarm).toBe(1);
    const clear = 10 * GIVE.reach + GIVE.pad;
    const calm = createMood('jumper');
    const edge = bend(calm, member(clear * 2), SHIP, out()).at[0];
    const inside = bend(calm, member(clear), SHIP, out()).at[0];
    const deep = bend(calm, member(0.1), SHIP, out()).at[0];
    expect(edge).toBeCloseTo(clear * 2, 6);
    expect(inside).toBeGreaterThan(clear);
    expect(inside).toBeLessThan(clear * 2);
    expect(deep).toBeGreaterThanOrEqual(clear);
  });
});
