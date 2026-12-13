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
      await Promise.resolve();
      await Promise.resolve();
    },
  };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('the arrival readied under the cover, or given up', () => {
  beforeEach(() => forgetGivenUp());

  it('runs its steps in order, each handed the last’s, and gives the last', async () => {
    const c = clock();
    const log = vi.fn();
    const got = await readyArrival(
      [
        { name: 'ground', ms: 100, run: () => 'leaves' },
        { name: 'plan', ms: 100, run: (g) => ({ g, kind: 'crash' }) },
        { name: 'hull', ms: 100, run: async (p) => ({ ...p, hull: true }) },
      ],
      { wait: c.wait, log },
    );
    expect(got).toEqual({ g: 'leaves', kind: 'crash', hull: true });
    expect(log).not.toHaveBeenCalled();
    expect(givenUp()).toBeNull();
  });

  it('gives the whole arrival up when a step outruns its time, and says so once', async () => {
    const c = clock();
    const log = vi.fn();
    const hull = vi.fn();
    const p = readyArrival(
      [
        { name: 'ground', ms: 100, run: () => new Promise(() => {}) }, // (the strike's ground never comes)
        { name: 'hull', ms: 100, run: hull },
      ],
      { wait: c.wait, log },
    );
    await flush();
    await c.tick(100);
    expect(await p).toBeNull();
    expect(hull).not.toHaveBeenCalled();
    expect(givenUp()).toBe('ground took over 100 ms');
    expect(log).toHaveBeenCalledTimes(1);
    // (again in the same visit: no second line)
    const q = readyArrival([{ name: 'hull', ms: 50, run: () => new Promise(() => {}) }], { wait: c.wait, log });
    await flush();
    await c.tick(50);
    expect(await q).toBeNull();
    expect(givenUp()).toBe('hull took over 50 ms');
    expect(log).toHaveBeenCalledTimes(1);
  });

  it('gives it up when a step fails or gives nothing (a plan with nowhere to go: the flight’s own start)', async () => {
    const c = clock();
    const log = vi.fn();
    expect(await readyArrival([{ name: 'plan', ms: 100, run: () => null }], { wait: c.wait, log })).toBeNull();
    expect(givenUp()).toBe('plan gave nothing');
    expect(
      await readyArrival(
        [
          {
            name: 'plan',
            ms: 100,
            run: () => {
              throw new Error('no ground');
            },
          },
        ],
        { wait: c.wait, log },
      ),
    ).toBeNull();
    expect(givenUp()).toBe('plan failed: no ground');
  });
});
