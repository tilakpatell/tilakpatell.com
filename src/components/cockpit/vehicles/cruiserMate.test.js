import { describe, expect, it } from 'vitest';
import { MATES, cruiserCrew, mateIds } from './cruiserMate';

describe('who rides in the cruiser', () => {
  it('Rick drives and Morty sits beside him when nothing is said', () => {
    expect(cruiserCrew()).toEqual({ driver: 'rick', mate: 'morty' });
    expect(cruiserCrew({})).toEqual({ driver: 'rick', mate: 'morty' });
  });

  it('Morty at the wheel has Rick beside him', () => {
    expect(cruiserCrew({ driver: 'morty' })).toEqual({ driver: 'morty', mate: 'rick' });
  });

  it('two Ricks, when the mate is named', () => {
    expect(cruiserCrew({ driver: 'rick', mate: 'rick' })).toEqual({ driver: 'rick', mate: 'rick' });
  });

  it('an empty seat when the mate is null, and an unknown one falls back to the other', () => {
    expect(cruiserCrew({ driver: 'rick', mate: null })).toEqual({ driver: 'rick', mate: null });
    expect(cruiserCrew({ driver: 'morty', mate: 'jerry' })).toEqual({ driver: 'morty', mate: 'rick' });
    expect(cruiserCrew({ driver: 'jerry' })).toEqual({ driver: 'rick', mate: 'morty' });
  });

  it('loads the cast for a mate, and nothing for no one', () => {
    expect(mateIds('rick')).toEqual(['rick']);
    expect(mateIds('morty')).toEqual(['morty']);
    expect(mateIds(null)).toEqual([]);
    expect(mateIds('jerry')).toEqual([]);
  });

  it('every mate has a height and a palette of hex colours', () => {
    for (const m of Object.values(MATES)) {
      expect(m.tall).toBeGreaterThan(1);
      for (const c of m.palette) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});
