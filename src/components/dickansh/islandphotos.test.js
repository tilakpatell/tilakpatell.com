import { describe, expect, it } from 'vitest';
import { slotsOf } from './islandphotos';

describe('his photos among the island’s stills', () => {
  it('takes every fifth still from the third, so three of the near ring’s fifteen', () => {
    expect(slotsOf(15)).toEqual([2, 7, 12]);
    expect(slotsOf(2)).toEqual([]);
    expect(slotsOf(13, 4, 0)).toEqual([0, 4, 8, 12]);
  });
});
