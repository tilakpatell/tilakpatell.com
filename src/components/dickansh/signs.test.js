import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { WORDS, canTelugu, catenary, say, teluguReady } from './signs';

describe('the signs’ Telugu', () => {
  it('has a Latin spelling for every Telugu line', () => {
    for (const w of Object.values(WORDS)) {
      expect(w.te).toMatch(/[ఀ-౿]/);
      expect(w.en).toMatch(/^[A-Z0-9 ·]+$/);
    }
  });

  it('settles at once where there is no page to load a face into', async () => {
    await expect(teluguReady()).resolves.toBeUndefined();
    expect(teluguReady()).toBe(teluguReady());
    expect(canTelugu()).toBe(false);
  });

  it('keeps the words of a line that was said already (the gate’s welcome read “undefined”)', () => {
    const once = say({ te: 'స్వాగతం', en: 'WELCOME' });
    expect(once.text).toBe('WELCOME');
    expect(say({ ...once, y: 128 }).text).toBe('WELCOME');
    expect(say({ ...once, y: 128 }).family).toBe(once.family);
  });
});

describe('a rope hung between two points', () => {
  it('starts and ends at its two points and sags in between', () => {
    const pts = catenary(new Vector3(0, 5, 0), new Vector3(4, 5, 0), 1, 8);
    expect(pts).toHaveLength(9);
    expect(pts[0].y).toBeCloseTo(5);
    expect(pts[8].x).toBeCloseTo(4);
    expect(pts[4].y).toBeLessThan(5);
  });
});
