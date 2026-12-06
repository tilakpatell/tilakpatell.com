import { describe, expect, it } from 'vitest';
import { trunkOf } from './placerParts';

describe('a put model’s trunk', () => {
  it('is its catalogue row’s, at the size it is put at; none for a row that says none', () => {
    expect(trunkOf({ metres: 22, trunk: 1.4 })).toBe(1.4);
    expect(trunkOf({ metres: 22, trunk: 1.4 }, 1.25)).toBeCloseTo(1.75);
    // (a tower, a hut, a rock: solid over its box, as it was)
    expect(trunkOf({ metres: 60 })).toBe(null);
    expect(trunkOf({ trunk: 0 })).toBe(null);
    expect(trunkOf(undefined)).toBe(null);
  });
});
