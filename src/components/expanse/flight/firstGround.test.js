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

  it('waits for local collision on a world whose visible terrain is drawn in full by Astra', async () => {
    let step = 0;
    const stats = () => ({ leaves: step, holes: 12, under: step >= 3 });
    expect(await firstGround({ ask: () => step++, stats, frame, now: () => step * 1000, coverWait: 8000, depthOnly: true })).toBe(true);
    expect(step).toBe(3);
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
