import { describe, expect, it } from 'vitest';
import { STEPS } from '../../../lib/three/pace';
import { sharpnessAt } from './qualityStep';

describe('the governor’s level as the world draws it', () => {
  it('is the pace’s steps in order, the sharpest first', () => {
    expect(STEPS.map((_, i) => sharpnessAt(i))).toEqual(STEPS);
    expect(sharpnessAt(0)).toBe(1);
  });

  it('holds at the softest past the last step, and with no level', () => {
    expect(sharpnessAt(STEPS.length)).toBe(STEPS.at(-1));
    expect(sharpnessAt(99)).toBe(STEPS.at(-1));
    expect(sharpnessAt(undefined)).toBe(STEPS.at(-1));
    expect(sharpnessAt(-2)).toBe(1);
    expect(sharpnessAt(1.7)).toBe(STEPS[1]);
  });

  it('is 1 at every level on a device that keeps its sharpness', () => {
    for (const l of [0, 1, 3, STEPS.length, 99, undefined]) expect(sharpnessAt(l, { held: true })).toBe(1);
  });
});
