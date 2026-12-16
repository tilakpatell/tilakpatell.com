import { describe, expect, it } from 'vitest';
import { NOISE, TARGET, offBy } from './tolerance';

describe('the bench’s tolerances', () => {
  it('measures twice and half alike, and nothing as infinitely off', () => {
    expect(offBy(2)).toBeCloseTo(1, 9);
    expect(offBy(0.5)).toBeCloseTo(1, 9);
    expect(offBy(1)).toBe(0);
    expect(offBy(0)).toBe(Infinity);
  });
  it('holds every target over its own noise', () => {
    for (const k of Object.keys(TARGET)) expect(TARGET[k], k).toBeGreaterThan(NOISE[k]);
  });
});
