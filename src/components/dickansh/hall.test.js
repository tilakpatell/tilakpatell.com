import { describe, expect, it } from 'vitest';
import { webcrypto } from 'node:crypto';
import { BODY, FADE, FLOOR, PERIOD, SOLID, START, headingOf, reelAt, roomOf, stepWalk } from './hall';

const walk = (from, move, seconds) => {
  let h = from;
  for (let i = 0; i < seconds * 60; i++) h = stepWalk(h, move, 1 / 60);
  return h;
};

describe('walking the picture hall', () => {
  it('starts you on the floor, clear of everything', () => {
    expect(Math.hypot(START.x, START.z)).toBeLessThan(FLOOR);
    for (const [x0, x1, z0, z1] of SOLID) expect(START.x > x0 - BODY && START.x < x1 + BODY && START.z > z0 - BODY && START.z < z1 + BODY).toBe(false);
  });

  it('keeps you on the terrace however long you walk', () => {
    for (const move of [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0.7, z: 0.7 }]) {
      const h = walk(START, move, 20);
      expect(Math.hypot(h.x, h.z)).toBeLessThanOrEqual(FLOOR + 1e-9);
    }
  });

  it('stops you at the stage and the seats, and lets you slide along them', () => {
    const atStage = walk({ x: 6, z: -3 }, { x: 0, z: -1 }, 5);
    expect(atStage.z).toBeGreaterThan(-4.9 + BODY - 0.05);
    const along = walk({ x: 0, z: 5.2 }, { x: 0.6, z: -1 }, 3);
    expect(along.z).toBeGreaterThan(4.4 + BODY - 0.05);
    expect(along.x).toBeGreaterThan(1);
  });

  it('stands still with nothing held, and runs faster than it walks', () => {
    expect(stepWalk(START, { x: 0, z: 0 }, 0.1)).toEqual({ x: START.x, z: START.z, moving: false });
    const a = stepWalk({ x: 0, z: 6 }, { x: 1, z: 0 }, 0.1);
    const b = stepWalk({ x: 0, z: 6 }, { x: 1, z: 0, run: true }, 0.1);
    expect(b.x).toBeGreaterThan(a.x);
  });

  it('walks toward the screen when the eyes face it', () => {
    const m = headingOf(0, 1, 0);
    expect(m.x).toBeCloseTo(0);
    expect(m.z).toBeCloseTo(-1);
    expect(headingOf(0, 0, 1).x).toBeCloseTo(1);
    expect(headingOf(Math.PI / 2, 1, 0).x).toBeCloseTo(-1);
  });
});

describe('the reel everyone watches', () => {
  it('shows the same still to everyone at the same second', () => {
    expect(reelAt(1700000000, 15)).toEqual(reelAt(1700000000, 15));
    expect(reelAt(0, 15)).toEqual({ i: 0, next: 1, k: 0 });
    expect(reelAt(PERIOD * 15 + 0.2, 15).i).toBe(0);
  });

  it('fades into the next one over the last of its time', () => {
    expect(reelAt(PERIOD - FADE - 0.01, 15).k).toBe(0);
    const mid = reelAt(PERIOD - FADE / 2, 15);
    expect(mid.k).toBeCloseTo(0.5, 1);
    expect(mid.next).toBe(1);
    expect(reelAt(10, 0)).toEqual({ i: 0, next: 0, k: 0 });
  });
});

describe('the hall’s room', () => {
  it('is the same for the same museum, another for another, and says nothing', async () => {
    const a = await roomOf('{"a":1}', webcrypto.subtle);
    const b = await roomOf('{"a":1}', webcrypto.subtle);
    const c = await roomOf('{"a":2}', webcrypto.subtle);
    expect(a.room).toBe(b.room);
    expect(a.room).not.toBe(c.room);
    expect(a.room).toMatch(/^h[0-9a-f]{14}$/);
    expect(a.key.type).toBe('secret');
    expect(await roomOf('', webcrypto.subtle)).toBe(null);
  });
});
