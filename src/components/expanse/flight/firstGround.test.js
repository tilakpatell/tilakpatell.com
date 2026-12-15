import { describe, expect, it } from 'vitest';
import { FIRST_GROUND, firstGround } from './firstGround';

const frame = () => Promise.resolve();

describe('the first ground, waited for before the first frame', () => {
  it('asks for the ground each frame until some stands, and says it came', async () => {
    let asked = 0;
    const came = await firstGround({ ask: () => (asked += 1), stats: () => ({ leaves: asked >= 3 ? 6 : 0 }), frame, now: () => 0 });
    expect(came).toBe(true);
    expect(asked).toBe(3);
  });

  it('gives up at its wait: the world is warmed as it is, and the guard readies the ground when it lands', async () => {
    let t = 0;
    let asked = 0;
    const came = await firstGround({ ask: () => (asked += 1), stats: () => ({ leaves: 0 }), frame: async () => void (t += 500), now: () => t, wait: 2000 });
    expect(came).toBe(false);
    expect(asked).toBe(4);
    expect(FIRST_GROUND).toBeLessThanOrEqual(3000);
  });

  it('keeps the loader up for distant gaps and for a coarse tile under the ship', async () => {
    let step = 0;
    const stats = () => ({ leaves: step, holes: step < 4 ? 12 : 0, under: step >= 5 });
    const ready = await firstGround({ ask: () => step++, stats, frame, now: () => step * 1000, coverWait: 8000 });
    expect(ready).toBe(true);
    expect(step).toBe(5);
  });

  it('bounds the wait for both silent and partially loaded terrain workers', async () => {
    for (const leaves of [0, 4]) {
      let t = 0;
      const stats = () => ({ leaves, holes: 1, under: true });
      const ready = await firstGround({ ask: () => t += 500, stats, frame, now: () => t, coverWait: 8000 });
      expect(ready).toBe(false);
      expect(t).toBe(8000);
    }
  });

  it('lets a cold worker finish when coverage is improving but puts a ceiling on the wait', async () => {
    for (const count of [12, 40]) {
      let t = 0;
      const stats = () => ({ leaves: t / 1000, holes: count - t / 1000, under: true });
      const ready = await firstGround({ ask: () => t += 1000, stats, frame, now: () => t, coverWait: 8000 });
      expect(ready).toBe(count === 12);
      expect(t).toBe(Math.min(count * 1000, 24000));
    }
  });

  it('made behind the dive, waits for as long as holes keep closing, ends only on a stall, and says how far it has come', async () => {
    // (40 holes closing one a second: past the 24 s ceiling of a page's own wait, to the ground whole)
    let t = 0;
    const told = [];
    const stats = () => ({ leaves: 1 + t / 1000, holes: Math.max(0, 40 - t / 1000), under: true });
    const ready = await firstGround({ ask: () => (t += 1000), stats, frame, now: () => t, coverWait: 20000, most: Infinity, progress: (v) => told.push(v) });
    expect(ready).toBe(true);
    expect(t).toBe(40000);
    expect(told.length).toBeGreaterThan(30);
    for (let i = 1; i < told.length; i++) expect(told[i]).toBeGreaterThanOrEqual(told[i - 1]);
    // (and a stall, no hole closed for 20 s, ends it)
    let u = 0;
    const stuck = await firstGround({ ask: () => (u += 1000), stats: () => ({ leaves: 3, holes: 5, under: true }), frame, now: () => u, coverWait: 20000, most: Infinity });
    expect(stuck).toBe(false);
    expect(u).toBe(20000);
  });

  it('stops with the world', async () => {
    let asked = 0;
    const came = await firstGround({ ask: () => (asked += 1), stats: () => ({ leaves: 0 }), frame, now: () => 0, alive: () => asked < 2 });
    expect(came).toBe(false);
    expect(asked).toBe(2);
  });

  it('asks for nothing where the ground already stands', async () => {
    let asked = 0;
    expect(await firstGround({ ask: () => (asked += 1), stats: () => ({ leaves: 1 }), frame, now: () => 0 })).toBe(true);
    expect(asked).toBe(0);
  });
});
