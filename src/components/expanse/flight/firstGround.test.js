import { describe, expect, it } from 'vitest';
import { FIRST_GROUND, firstGround } from './firstGround';

const frame = () => Promise.resolve();

describe('the first ground, waited for before the first frame', () => {
  it('asks for the ground each frame until some stands, and says it came', async () => {
    let asked = 0;
    const came = await firstGround({ ask: () => (asked += 1), leaves: () => (asked >= 3 ? 6 : 0), frame, now: () => 0 });
    expect(came).toBe(true);
    expect(asked).toBe(3);
  });

  it('gives up at its wait: the world is warmed as it is, and the guard readies the ground when it lands', async () => {
    let t = 0;
    let asked = 0;
    const came = await firstGround({ ask: () => (asked += 1), leaves: () => 0, frame: async () => void (t += 500), now: () => t, wait: 2000 });
    expect(came).toBe(false);
    expect(asked).toBe(4);
    expect(FIRST_GROUND).toBeLessThanOrEqual(3000);
  });

  it('stops with the world', async () => {
    let asked = 0;
    const came = await firstGround({ ask: () => (asked += 1), leaves: () => 0, frame, now: () => 0, alive: () => asked < 2 });
    expect(came).toBe(false);
    expect(asked).toBe(2);
  });

  it('asks for nothing where the ground already stands', async () => {
    let asked = 0;
    expect(await firstGround({ ask: () => (asked += 1), leaves: () => 1, frame, now: () => 0 })).toBe(true);
    expect(asked).toBe(0);
  });
});
