import { describe, expect, it } from 'vitest';
import { HEADROOM, WORLDS, createSampler, lineMs, median, noteRun, raises, screenKey, wanted } from './headroom';

const NOW = 1e12;
const DAY = 86400000;
const on = { chip: 'Apple GPU', screen: '10x6@2' };

describe('the line', () => {
  it('is three tenths of a 60 Hz frame: High must leave more than two thirds of it', () => {
    expect(lineMs()).toBeCloseTo(5, 1);
    expect(HEADROOM.share).toBeLessThanOrEqual(1 / 3);
  });
  it('takes the middle of a run, a hitch left out', () => {
    expect(median([3, 4, 90, 3.5, 4.2])).toBe(4);
    expect(median([2, 4])).toBe(3);
    expect(median([])).toBe(null);
    expect(median([Number.NaN, 5])).toBe(5);
  });
});

describe('a run kept', () => {
  it('counts only the universe map and the planet flight', () => {
    expect(WORLDS).toEqual(['universe', 'flight']);
    expect(noteRun(null, { ...on, world: 'dotmatrix', ms: 1, at: NOW })).toBe(null);
    expect(noteRun(null, { ...on, world: 'universe', ms: 3.456, at: NOW })).toEqual({ ...on, runs: [{ world: 'universe', ms: 3.46, at: NOW }] });
  });
  it('keeps the last four, and starts afresh on another chip or another screen', () => {
    let kept = null;
    for (let i = 1; i <= 6; i++) kept = noteRun(kept, { ...on, world: 'flight', ms: i, at: NOW + i });
    expect(kept.runs.map((r) => r.ms)).toEqual([3, 4, 5, 6]);
    expect(noteRun(kept, { chip: 'Apple GPU', screen: '20x9@2', world: 'flight', ms: 2, at: NOW }).runs).toHaveLength(1);
    expect(noteRun(kept, { chip: 'Other', screen: on.screen, world: 'flight', ms: 2, at: NOW }).runs).toHaveLength(1);
  });
  it('drops a reading that is no time at all', () => {
    const kept = noteRun(null, { ...on, world: 'flight', ms: 2, at: NOW });
    for (const ms of [0, -1, Number.NaN, null, undefined, Infinity]) expect(noteRun(kept, { ...on, world: 'flight', ms, at: NOW })).toBe(kept);
  });
});

describe('a raise', () => {
  const runs = (...ms) => ({ ...on, runs: ms.map((v, i) => ({ world: i % 2 ? 'flight' : 'universe', ms: v, at: NOW - i })) });
  it('wants the last two runs under the line: one is not enough, and one over it is none', () => {
    expect(raises(runs(3), { ...on, now: NOW })).toBe(false);
    expect(raises(runs(3, 4.9), { ...on, now: NOW })).toBe(true);
    expect(raises(runs(3, 5.2), { ...on, now: NOW })).toBe(false);
    expect(raises(runs(9, 3, 4), { ...on, now: NOW })).toBe(true);
    expect(raises(runs(3, 4, 9), { ...on, now: NOW })).toBe(false);
  });
  it('is this chip’s on this screen, and not from a run a month old', () => {
    expect(raises(runs(3, 4), { chip: 'Apple GPU', screen: '20x9@2', now: NOW })).toBe(false);
    expect(raises(runs(3, 4), { chip: 'Mesa', screen: on.screen, now: NOW })).toBe(false);
    expect(raises(runs(3, 4), { ...on, now: NOW + 31 * DAY })).toBe(false);
    expect(raises(null, { ...on, now: NOW })).toBe(false);
    expect(raises({ ...on, runs: 'x' }, { ...on, now: NOW })).toBe(false);
  });
  it('names a screen by its size in steps and its ratio', () => {
    expect(screenKey(2560, 1440, 2)).toBe('10x6@2');
    expect(screenKey(3840, 2160, 1)).toBe('15x8@1');
  });
});

describe('whether a visit is timed', () => {
  const high = { mode: 'auto', tier: 'high', phone: false, detail: 'high', score: null };
  it('times Auto’s own High on a chip with no score, and nothing else', () => {
    expect(wanted(high)).toBe(true);
    expect(wanted({ ...high, mode: 'high' })).toBe(false); // (picked by hand)
    expect(wanted({ ...high, score: 60 })).toBe(false); // (an M1 by its name: graded)
    expect(wanted({ ...high, phone: true })).toBe(false);
    expect(wanted({ ...high, tier: 'mid', detail: 'mid' })).toBe(false);
    expect(wanted({ ...high, detail: 'low' })).toBe(false); // (held)
    expect(wanted({ ...high, detail: 'ultra' })).toBe(false); // (raised already)
    expect(wanted()).toBe(false);
  });
});

describe('the sampler', () => {
  // (a clock stepped by hand; `later` run at once, as the microtask is after the frame's task)
  const make = (cost = 4, opts = {}) => {
    let clock = 0;
    const got = [];
    const queue = [];
    const s = createSampler({
      now: () => clock,
      wait: async () => {
        clock += cost;
        return opts.wait?.();
      },
      onRun: (r) => got.push(r),
      later: (fn) => queue.push(fn),
    });
    const frames = async (count, world, ok = true, t0 = 0) => {
      for (let i = 0; i < count; i++) {
        s.frame(t0 + i * 16.7, { world, ok });
        while (queue.length) await queue.shift()();
      }
    };
    return { s, got, frames };
  };

  it('times nothing in a world’s first eight seconds, then every twentieth frame, eight of them, and says the run once', async () => {
    const { s, got, frames } = make(4);
    await frames(Math.floor(HEADROOM.after / 16.7), 'universe');
    expect(got).toEqual([]);
    await frames(HEADROOM.after / 16.7 + HEADROOM.every * HEADROOM.frames + 5, 'universe');
    expect(got).toEqual([{ world: 'universe', ms: 4 }]);
    expect(s.done).toBe(true);
    await frames(2000, 'universe', true, 60000);
    expect(got).toHaveLength(1);
  });

  it('times no world but the two, and nothing while loading or hidden', async () => {
    const a = make(4);
    await a.frames(3000, 'hogwarts');
    expect(a.got).toEqual([]);
    const b = make(4);
    await b.frames(3000, 'flight', false);
    expect(b.got).toEqual([]);
  });

  it('starts a world’s count again when another comes up', async () => {
    const { got, frames } = make(3);
    await frames(540, 'universe');
    await frames(100, 'flight', true, 540 * 16.7);
    expect(got).toEqual([]);
    await frames(1000, 'flight', true, 640 * 16.7);
    expect(got).toEqual([{ world: 'flight', ms: 3 }]);
  });

  it('measures nothing where the chip cannot be waited on', async () => {
    const { s, got, frames } = make(4, { wait: () => false });
    await frames(3000, 'universe');
    expect(got).toEqual([]);
    expect(s.done).toBe(true);
  });
});
