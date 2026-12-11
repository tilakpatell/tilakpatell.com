import { describe, expect, it } from 'vitest';
import { cabCrew, crewKey } from './cabs';

describe('who is in the cockpit', () => {
  it('seats Rick at the cruiser’s wheel and Morty beside him, unless you boarded as Morty', () => {
    expect(cabCrew('cruiser')).toEqual({ driver: 'rick', mate: 'morty' });
    expect(cabCrew('cruiser', { playing: 'rick' })).toEqual({ driver: 'rick', mate: 'morty' });
    expect(cabCrew('cruiser', { playing: 'morty' })).toEqual({ driver: 'morty', mate: 'rick' });
  });

  it('puts a second Rick beside you when your gunner flies a cruiser of their own', () => {
    expect(cabCrew('cruiser', { gunnerKind: 'cruiser' })).toEqual({ driver: 'rick', mate: 'rick' });
    expect(cabCrew('cruiser', { playing: 'morty', gunnerKind: 'cruiser' })).toEqual({ driver: 'morty', mate: 'rick' });
    // (a gunner from another ship is the pair’s other, as the crew pack has them)
    expect(cabCrew('cruiser', { gunnerKind: 'falcon' })).toEqual({ driver: 'rick', mate: 'morty' });
  });

  it('leaves every other cockpit’s crew as it is, keyed by its kind alone', () => {
    for (const kind of ['falcon', 'xwing', 'rv']) {
      expect(cabCrew(kind, { playing: 'morty', gunnerKind: 'cruiser' })).toBeNull();
      expect(crewKey(kind, null)).toBe(kind);
    }
    expect(crewKey('cruiser', cabCrew('cruiser'))).toBe('cruiser:rick:morty');
    expect(crewKey('cruiser', cabCrew('cruiser', { playing: 'morty' }))).not.toBe(crewKey('cruiser', cabCrew('cruiser')));
  });
});
