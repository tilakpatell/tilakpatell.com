import { describe, expect, it } from 'vitest';
import { DEAD, WHEEL_MAX, pick, slots } from './wheel.js';

describe('the gestures’ wheel', () => {
  it('holds one to eight, the first at the top, the rest clockwise', () => {
    expect(WHEEL_MAX).toBe(8);
    const s = slots(4);
    expect(s[0].x).toBeCloseTo(0);
    expect(s[0].y).toBeCloseTo(-1);
    expect(s[1].x).toBeCloseTo(1);
    expect(s[2].y).toBeCloseTo(1);
    expect(() => slots(9)).toThrow(/one to 8/);
    expect(() => slots(0)).toThrow(/one to 8/);
  });

  it('picks the gesture leaned to, and none in the middle', () => {
    expect(pick({ n: 8, x: 0, y: -1 })).toBe(0);
    expect(pick({ n: 8, x: 1, y: 0 })).toBe(2);
    expect(pick({ n: 8, x: -0.7, y: -0.7 })).toBe(7);
    expect(pick({ n: 8, x: 0, y: -0.99 })).toBe(0);
    expect(pick({ n: 8, x: 0.1, y: 0.1 })).toBe(null);
    expect(pick({ n: 8, x: 0, y: -(DEAD - 0.01) })).toBe(null);
    expect(pick({ n: 3, x: -0.2, y: -1 })).toBe(0);
  });
});
