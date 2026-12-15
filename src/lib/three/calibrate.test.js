import { describe, expect, it } from 'vitest';
import { RETRY, calibrate, frameTime, keptNext, pickLevel, recall, remember, startOf } from './calibrate';

const now = () => Promise.resolve();

// a context with the timer extension, whose frames cost `cost(level)` ms on the chip
const timedGl = (cost, state) => {
  const ext = { TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 };
  return {
    QUERY_RESULT_AVAILABLE: 3,
    QUERY_RESULT: 4,
    getExtension: (n) => (n === 'EXT_disjoint_timer_query_webgl2' ? ext : null),
    createQuery: () => ({ ms: cost(state.level) }),
    beginQuery() {},
    endQuery() {},
    deleteQuery() {},
    isContextLost: () => false,
    getParameter: () => false,
    getQueryParameter: (q, p) => (p === 3 ? true : q.ms * 1e6),
  };
};

describe('pickLevel', () => {
  it('takes the sharpest level that fits the budget', () => {
    const samples = [0, 0, 0, 1, 1, 1].map((level, i) => ({ level, ms: level === 0 ? 20 + i : 9 }));
    expect(pickLevel(samples, 12)).toBe(1);
  });
  it('takes the softest measured when nothing fits', () => {
    expect(pickLevel([{ level: 0, ms: 40 }, { level: 2, ms: 30 }], 12)).toBe(2);
  });
  it('judges by the typical frame, not the worst', () => {
    expect(pickLevel([5, 6, 7, 50].map((ms) => ({ level: 0, ms })), 12)).toBe(0);
  });
});

describe('calibrate', () => {
  it('walks down until a level fits and stops there', async () => {
    const state = { level: -1 };
    const gl = timedGl((l) => [30, 20, 10, 6, 4][l], state);
    const tried = [];
    const level = await calibrate({
      renderer: { getContext: () => gl },
      draw() {},
      setLevel: (l) => {
        state.level = l;
        tried.push(l);
      },
      budget: 12,
      frames: 4,
      frame: now,
    });
    expect(level).toBe(2);
    expect(tried).toEqual([0, 1, 2]);
  });

  it('starts from where it was kept', async () => {
    const state = { level: -1 };
    const gl = timedGl(() => 5, state);
    const tried = [];
    await calibrate({ renderer: { getContext: () => gl }, draw() {}, setLevel: (l) => tried.push((state.level = l)), frames: 2, frame: now, start: 2 });
    expect(tried).toEqual([2]);
  });

  // (a software renderer draws a frame in seconds: the walk at fourteen frames a step, five steps, held the
  // loading screen for most of a minute before a world was shown)
  it('leaves a step after a few frames when they are far over the budget', async () => {
    const state = { level: -1, timed: [] };
    const gl = timedGl((l) => {
      state.timed.push(l);
      return [60, 40, 10][l];
    }, state);
    const level = await calibrate({ renderer: { getContext: () => gl }, draw() {}, setLevel: (l) => (state.level = l), levels: [0, 1, 2], budget: 12, frames: 12, frame: now });
    expect(level).toBe(2);
    expect(state.timed.filter((l) => l === 0)).toHaveLength(3);
    expect(state.timed.filter((l) => l === 1)).toHaveLength(3);
    expect(state.timed.filter((l) => l === 2)).toHaveLength(12);
  });

  it('walks every frame of a step that is near the budget, as before', async () => {
    const state = { level: -1, timed: [] };
    const gl = timedGl((l) => {
      state.timed.push(l);
      return [20, 10][l];
    }, state);
    expect(await calibrate({ renderer: { getContext: () => gl }, draw() {}, setLevel: (l) => (state.level = l), levels: [0, 1], budget: 12, frames: 6, frame: now })).toBe(1);
    expect(state.timed.filter((l) => l === 0)).toHaveLength(6);
  });

  it('stops at its deadline, and starts at the softest step when nothing measured fits', async () => {
    const state = { level: -1 };
    let t = 0;
    const gl = timedGl(() => 30, state);
    const tried = [];
    const level = await calibrate({
      renderer: { getContext: () => gl },
      draw: () => (t += 1000),
      setLevel: (l) => tried.push((state.level = l)),
      budget: 12,
      frames: 12,
      frame: now,
      clock: () => t,
      deadline: 6000,
    });
    expect(level).toBe(4);
    expect(tried.length).toBeLessThan(5);
  });

  // (a slow but real device: its frames take tens of milliseconds, so the walk takes a second or two and the
  // deadline never comes; a step past three budgets was never going to be chosen, so leaving it early
  // changes nothing; the level is the one the whole walk measured)
  it('lands a slow but real device on the level the whole walk would, as before the bound', async () => {
    for (const costs of [
      [40, 40, 40, 40, 40],
      [40, 30, 15, 10, 8],
      [40, 38, 11, 6, 4],
      [36, 24, 13, 12.5, 9],
    ]) {
      const state = { level: -1 };
      let t = 0;
      const gl = timedGl((l) => costs[l], state);
      const level = await calibrate({ renderer: { getContext: () => gl }, draw: () => (t += costs[state.level]), setLevel: (l) => (state.level = l), budget: 12, frames: 12, frame: now, clock: () => t });
      // (the whole walk: every step's twelve frames, the sharpest whose typical frame fits, else the softest)
      const whole = pickLevel(costs.flatMap((ms, l) => Array.from({ length: 12 }, () => ({ level: l, ms }))), 12);
      expect(level, costs.join(' ')).toBe(whole);
    }
  });

  it('keeps the sharpest step that fits when its deadline comes after one did', async () => {
    const state = { level: -1 };
    let t = 0;
    const gl = timedGl((l) => [30, 8, 4][l], state);
    const level = await calibrate({ renderer: { getContext: () => gl }, draw: () => (t += 500), setLevel: (l) => (state.level = l), levels: [0, 1, 2], budget: 12, frames: 4, frame: now, clock: () => t, deadline: 60000 });
    expect(level).toBe(1);
  });
});

// (a level that keeps its sharpness takes no calibrated step, but its frames
// are still timed: lib/device's holdMeasured reads what the chip carries)
describe('frameTime', () => {
  it('is the typical frame of the picture as it is, and moves nothing', async () => {
    const costs = [40, 38, 300, 42, 41]; // (the timed frames: the two before them are not asked)
    let i = 0;
    const gl = timedGl(() => costs[i++], {});
    let drawn = 0;
    const ms = await frameTime({ renderer: { getContext: () => gl }, draw: () => (drawn += 1), frames: 5, frame: now });
    // (the first two draws are the warm-up, not timed; one hitch among the rest is not the pace)
    expect(drawn).toBe(7);
    expect(ms).toBe(41);
  });

  it('is null with nothing to time: no context, or stopped before a frame', async () => {
    const lost = { getContext: () => { throw new Error('lost'); } };
    expect(await frameTime({ renderer: lost, draw() {}, frame: now })).toBe(null);
    const gl = timedGl(() => 5, {});
    expect(await frameTime({ renderer: { getContext: () => gl }, draw() {}, frame: now, alive: () => false })).toBe(null);
  });
});

describe('the store', () => {
  it('keeps a level per key', () => {
    const mem = {};
    globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = v) };
    expect(recall('a')).toBe(null);
    remember('a', 2);
    expect(recall('a')).toBe(2);
    delete globalThis.localStorage;
  });

  it('tries a step sharper again after a few visits at the same step, or a week', () => {
    const mem = {};
    globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = v) };
    const day = 86400000;
    let now = 1000 * day;
    remember('w', 2, now);
    for (let i = 1; i < RETRY.visits; i++) {
      expect(recall('w', now)).toBe(2);
      remember('w', 2, (now += day / 10));
    }
    // (enough visits at 2: the walk starts at 1, measured, and kept if it fits)
    expect(recall('w', now)).toBe(1);
    remember('w', 1, now);
    expect(recall('w', now)).toBe(1);
    remember('w', 1, now);
    remember('w', 1, now);
    expect(recall('w', now)).toBe(0);
    // (the sharper step did not fit: the walk came back to 1, and it waits again)
    remember('w', 1, now);
    expect(recall('w', now)).toBe(1);
    // (a week on, once more)
    expect(recall('w', now + RETRY.days * day)).toBe(0);
    delete globalThis.localStorage;
  });

  it('reads a level kept before the retry as one to try sharper from, once', () => {
    const mem = { 'tp-calibration': JSON.stringify({ old: 3 }) };
    globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = v) };
    expect(recall('old', Date.now())).toBe(2);
    remember('old', 3, Date.now());
    expect(recall('old', Date.now())).toBe(3);
    delete globalThis.localStorage;
  });
});

describe('the retry, pure', () => {
  const day = 86400000;
  it('never starts sharper than one step over what was kept, nor past the sharpest', () => {
    expect(startOf(null, 0)).toBe(null);
    expect(startOf({ l: 0, n: 99, at: 0 }, 99 * day)).toBe(0);
    expect(startOf({ l: 3, n: RETRY.visits, at: 0 }, 0)).toBe(2);
    expect(startOf({ l: 3, n: 1, at: 0 }, RETRY.days * day)).toBe(2);
    expect(startOf({ l: 3, n: 1, at: 0 }, RETRY.days * day - 1)).toBe(3);
  });

  it('counts the visits at one step, and starts again when the step moves or a retry fails', () => {
    expect(keptNext(null, 2, 5)).toEqual({ l: 2, n: 1, at: 5 });
    expect(keptNext({ l: 2, n: 1, at: 5 }, 2, 6)).toEqual({ l: 2, n: 2, at: 5 });
    expect(keptNext({ l: 2, n: 2, at: 5 }, 1, 7)).toEqual({ l: 1, n: 1, at: 7 });
    expect(keptNext({ l: 2, n: 2, at: 5 }, 3, 7)).toEqual({ l: 3, n: 1, at: 7 });
    // (a retry was due and the walk came back to the same step: the count begins again)
    expect(keptNext({ l: 2, n: RETRY.visits, at: 5 }, 2, 7)).toEqual({ l: 2, n: 1, at: 7 });
  });
});
