import { describe, expect, it } from 'vitest';
import { openingMark } from './lastSystem';
import { FIRST } from './systems';

describe('openingMark', () => {
  it('is the system you were last in, by its lit mark', () => {
    expect(openingMark(() => 'hoth')).toBe('hoth');
  });

  it('is the galaxy’s first where nothing is kept, or nothing it marks', () => {
    expect(FIRST).toBe('tatooine');
    for (const kept of [null, undefined, 42, 'nowhere', 'toString']) expect(openingMark(() => kept)).toBe('tatooine');
  });
});
