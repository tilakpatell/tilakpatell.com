import { describe, expect, it } from 'vitest';
import { CREW_IDS } from './crewIds';
import { CREWS } from './crews';

describe('the crews’ ids', () => {
  it('are the crews’, in their order', () => {
    expect(CREW_IDS).toEqual(CREWS.map((c) => c.id));
  });
});
