import { describe, expect, it } from 'vitest';
import { CABS, cabCrew, crewKey, hasCab, seatFor } from './cabs';
import { CREW_IDS } from './crewIds';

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

  it('seats whoever the gunner aboard says they played, over any guess from their ship', () => {
    expect(cabCrew('cruiser', { gunnerWho: 'morty', gunnerKind: 'cruiser' })).toEqual({ driver: 'rick', mate: 'morty' });
    expect(cabCrew('cruiser', { playing: 'morty', gunnerWho: 'morty' })).toEqual({ driver: 'morty', mate: 'morty' });
    expect(cabCrew('cruiser', { playing: 'rick', gunnerWho: 'rick', gunnerKind: 'falcon' })).toEqual({ driver: 'rick', mate: 'rick' });
    // (anything else from the wire is no one: the guess stands)
    expect(cabCrew('cruiser', { gunnerWho: 'summer', gunnerKind: 'cruiser' })).toEqual({ driver: 'rick', mate: 'rick' });
    expect(crewKey('cruiser', cabCrew('cruiser', { playing: 'morty', gunnerWho: 'morty' }))).toBe('cruiser:morty:morty');
  });

  it('leaves every other cockpit’s crew as it is, keyed by its kind alone', () => {
    for (const kind of ['falcon', 'xwing', 'rv']) {
      expect(cabCrew(kind, { playing: 'morty', gunnerKind: 'cruiser' })).toBeNull();
      expect(crewKey(kind, null)).toBe(kind);
    }
    expect(crewKey('cruiser', cabCrew('cruiser'))).toBe('cruiser:rick:morty');
    expect(crewKey('cruiser', cabCrew('cruiser', { playing: 'morty' }))).not.toBe(crewKey('cruiser', cabCrew('cruiser')));
  });

  it('has a cockpit for every ship but the Star Destroyer, whose bridge nobody has built: V keeps it behind the ship', () => {
    expect(Object.keys(CABS).sort()).toEqual(['cruiser', 'falcon', 'rv', 'xwing']);
    // (every ship is one or the other on purpose: a sixth ship is added to one of these lists)
    const none = ['destroyer'];
    expect([...Object.keys(CABS), ...none].sort()).toEqual([...CREW_IDS].sort());
    for (const kind of Object.keys(CABS)) {
      expect(hasCab(kind), kind).toBe(true);
      expect(seatFor(kind, 'cockpit'), kind).toBe('cockpit');
      expect(seatFor(kind, 'chase'), kind).toBe('chase');
    }
    for (const kind of [...none, null, undefined, 'nope', 'constructor', '__proto__']) {
      expect(hasCab(kind), String(kind)).toBe(false);
      expect(seatFor(kind, 'cockpit'), String(kind)).toBe('chase');
      expect(seatFor(kind, 'chase'), String(kind)).toBe('chase');
    }
    // (junk for a seat is the chase view)
    expect(seatFor('xwing', 'map')).toBe('chase');
    expect(seatFor('xwing', undefined)).toBe('chase');
  });
});
