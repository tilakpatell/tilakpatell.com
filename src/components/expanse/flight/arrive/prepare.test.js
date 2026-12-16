import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetGivenUp, givenUp, readyArrival } from './prepare.js';

// a clock of its own: wait(ms) settles once `tick(ms)` passes it
function clock() {
  let now = 0;
  const due = [];
  return {
    wait: (ms) => new Promise((done) => due.push({ at: now + ms, done })),
    async tick(ms) {
      now += ms;
      for (const d of due.filter((d) => d.at <= now)) d.done();
      for (let i = 0; i < 6; i++) await Promise.resolve();
    },
  };
}
const flush = () => new Promise((r) => setTimeout(r, 0));
const later = (ms, value, c) => c.wait(ms).then(() => value);

describe('the arrival readied under the cover, or given up', () => {
  beforeEach(() => forgetGivenUp());

  it('lets its time go once settled: no timer left behind', async () => {
    vi.useFakeTimers();
    try {
      expect(await readyArrival([{ name: 'plan', run: () => 'plan' }], { log: () => {} })).toBe('plan');
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('runs its steps in order, each handed the last’s, and gives the last, its progress only ever forward', async () => {
    const c = clock();
    const log = vi.fn();
    const seen = [];
    const got = await readyArrival(
      [
        { name: 'ground', run: () => 'leaves' },
        { name: 'plan', run: (g) => ({ g, kind: 'crash' }) },
        { name: 'hull', run: async (p) => ({ ...p, hull: true }) },
      ],
      { wait: c.wait, log, progress: (k) => seen.push(k), from: 0.1, to: 0.7 },
    );
    expect(got).toEqual({ g: 'leaves', kind: 'crash', hull: true });
    expect(log).not.toHaveBeenCalled();
    expect(givenUp()).toBeNull();
    expect(seen.map((k) => Math.round(k * 100) / 100)).toEqual([0.3, 0.5, 0.7]);
  });

  it('shares one time between its steps: slow ones together run it out', async () => {
    const c = clock();
    const log = vi.fn();
    const hull = vi.fn(() => later(1500, 'hull', c));
    const p = readyArrival(
      [
        { name: 'ground', run: () => later(1500, 'leaves', c) },
        { name: 'plan', run: () => later(1500, 'plan', c) },
        { name: 'hull', run: hull },
      ],
      { within: 4000, wait: c.wait, log },
    );
    await flush();
    await c.tick(1500);
    await c.tick(1500);
    await c.tick(1000);
    expect(await p).toBeNull();
    expect(hull).toHaveBeenCalled();
    expect(givenUp()).toBe('the arrival took over 4000 ms, at hull');
    expect(log).toHaveBeenCalledTimes(1);
  });

  it('gives the whole arrival up when a step never ends, and says so once a visit', async () => {
    const c = clock();
    const log = vi.fn();
    const hull = vi.fn();
    const p = readyArrival(
      [
        { name: 'ground', run: () => new Promise(() => {}) }, // (the strike's ground never comes)
        { name: 'hull', run: hull },
      ],
      { within: 100, wait: c.wait, log },
    );
    await flush();
    await c.tick(100);
    expect(await p).toBeNull();
    expect(hull).not.toHaveBeenCalled();
    expect(givenUp()).toBe('the arrival took over 100 ms, at ground');
    expect(log).toHaveBeenCalledTimes(1);
    const q = readyArrival([{ name: 'hull', run: () => new Promise(() => {}) }], { within: 50, wait: c.wait, log });
    await flush();
    await c.tick(50);
    expect(await q).toBeNull();
    expect(log).toHaveBeenCalledTimes(1);
  });

  it('gives it up when a step fails, gives nothing, or the world is let go between steps', async () => {
    const c = clock();
    const log = vi.fn();
    expect(await readyArrival([{ name: 'plan', run: () => null }], { wait: c.wait, log })).toBeNull();
    expect(givenUp()).toBe('plan gave nothing');
    const boom = () => {
      throw new Error('no ground');
    };
    expect(await readyArrival([{ name: 'plan', run: boom }], { wait: c.wait, log })).toBeNull();
    expect(givenUp()).toBe('plan failed: no ground');
    let on = true;
    const plan = vi.fn(() => 'plan');
    const got = await readyArrival(
      [
        {
          name: 'ground',
          run: () => {
            on = false;
            return 'leaves';
          },
        },
        { name: 'plan', run: plan },
      ],
      { wait: c.wait, log, alive: () => on },
    );
    expect(got).toBeNull();
    expect(plan).not.toHaveBeenCalled();
    expect(givenUp()).toBe('the world was let go');
  });

  it('with a stall, waits for as long as a step says it is coming, far past the covered time', async () => {
    const c = clock();
    let beat = null;
    let done = null;
    const got = readyArrival(
      [{ name: 'ground', run: (_, signal, b) => ((beat = b), new Promise((r) => (done = r))) }],
      { stall: 30000, wait: c.wait, log: () => {} },
    );
    await flush();
    // (five minutes of a slow machine's ground, a word every twenty seconds)
    for (let t = 0; t < 300000; t += 20000) {
      beat();
      await c.tick(20000);
    }
    done('ground');
    expect(await got).toBe('ground');
    expect(givenUp()).toBeNull();
  });

  it('with a stall, gives up a step that has stopped coming, and says so', async () => {
    const c = clock();
    const log = vi.fn();
    const got = readyArrival([{ name: 'plan', run: () => 'plan' }, { name: 'ground', run: () => new Promise(() => {}) }], { stall: 30000, wait: c.wait, log });
    await flush();
    await c.tick(30000);
    await c.tick(30000);
    expect(await got).toBeNull();
    expect(givenUp()).toBe('the arrival stopped coming for over 30000 ms, at ground');
    expect(log).toHaveBeenCalledTimes(1);
  });
});
