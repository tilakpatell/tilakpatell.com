import { describe, expect, it } from 'vitest';
import { TURN, turnToward, wrap } from './staffmove';

describe('the staff’s turns', () => {
  it('wraps a heading the short way round', () => {
    expect(wrap(0)).toBe(0);
    expect(wrap(Math.PI * 2)).toBeCloseTo(0);
    expect(wrap(-Math.PI)).toBeCloseTo(Math.PI);
    expect(wrap(Math.PI * 1.5)).toBeCloseTo(-Math.PI / 2);
    for (let a = -20; a < 20; a += 0.37) {
      const w = wrap(a);
      expect(w).toBeGreaterThan(-Math.PI);
      expect(w).toBeLessThanOrEqual(Math.PI + 1e-12);
      expect(Math.cos(w)).toBeCloseTo(Math.cos(a));
      expect(Math.sin(w)).toBeCloseTo(Math.sin(a));
    }
  });

  it('turns toward the goal, the short way, never past it', () => {
    // (from just short of +π to just past −π is a small turn, not nearly a whole one)
    const f = turnToward(3, -3, 1 / 60);
    expect(f).toBeGreaterThan(3);
    let face = 0;
    const goal = Math.PI / 2;
    let left = goal;
    for (let i = 0; i < 60; i++) {
      face = turnToward(face, goal, 1 / 60);
      const now = Math.abs(wrap(goal - face));
      expect(now).toBeLessThanOrEqual(left + 1e-12);
      left = now;
    }
    expect(left).toBeLessThan(0.01); // (there in a second)
    // (a quarter of a second: most of the way, not snapped)
    const q = turnToward(0, goal, 0.25);
    expect(q).toBeGreaterThan(goal * 0.8);
    expect(q).toBeLessThan(goal);
    expect(turnToward(1, 2, 0)).toBe(1);
    expect(TURN).toBeGreaterThan(0);
  });
});
