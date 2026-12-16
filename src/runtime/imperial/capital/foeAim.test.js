import { describe, expect, it } from 'vitest';
import { elevation, slewTo } from './foeAim';

const LIMITS = [-0.09, 1.05];

describe('a foe’s gun laid on the ship', () => {
  it('lifts its barrels toward a point above its level, and dips them toward one below', () => {
    expect(elevation({ x: 0, y: 100, z: 100 }, LIMITS)).toBeCloseTo(Math.PI / 4, 9);
    expect(elevation({ x: 0, y: -2, z: 100 }, LIMITS)).toBeCloseTo(Math.atan2(-2, 100), 9);
  });

  it('holds inside its limits: never under the deck, never past its highest', () => {
    expect(elevation({ x: 0, y: -100, z: 10 }, LIMITS)).toBe(-0.09);
    expect(elevation({ x: 0, y: 1000, z: 1 }, LIMITS)).toBe(1.05);
  });

  it('turns no faster than its slew, and stops on the angle it wants', () => {
    expect(slewTo(0, 1, 0.25)).toBe(0.25);
    expect(slewTo(0, -1, 0.25)).toBe(-0.25);
    expect(slewTo(0.9, 1, 0.25)).toBe(1);
  });
});
