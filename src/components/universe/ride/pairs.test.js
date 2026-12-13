import { describe, expect, it } from 'vitest';
import { PAIRS, crewOf, crewWho, pairFor, pairOf } from './pairs';

describe('who is who in a ship of two', () => {
  it('keeps the four pairs as they stand on foot', () => {
    expect(pairOf('cruiser')).toMatchObject({ pilot: 'Rick', gunner: 'Morty', face: 'morty', pilotFace: 'rick' });
    expect(pairOf('tie')).toBeNull();
    for (const kind of Object.keys(PAIRS)) expect(pairFor(kind)).toBe(pairOf(kind));
  });

  it('reads only Rick or Morty from the wire', () => {
    expect(crewWho('rick')).toBe('rick');
    expect(crewWho('morty')).toBe('morty');
    for (const v of ['Rick', 'summer', '', null, undefined, 1, {}]) expect(crewWho(v)).toBeNull();
  });

  it('crews a cruiser from what its two say, and guesses only where the gunner says nothing', () => {
    expect(crewOf('cruiser')).toEqual({ driver: 'rick', mate: 'morty' });
    expect(crewOf('cruiser', { pilot: 'morty' })).toEqual({ driver: 'morty', mate: 'rick' });
    expect(crewOf('cruiser', { pilot: 'morty', gunner: 'morty' })).toEqual({ driver: 'morty', mate: 'morty' });
    expect(crewOf('cruiser', { gunner: 'rick' })).toEqual({ driver: 'rick', mate: 'rick' });
    expect(crewOf('cruiser', { gunnerKind: 'cruiser' })).toEqual({ driver: 'rick', mate: 'rick' });
    expect(crewOf('cruiser', { gunner: 'morty', gunnerKind: 'cruiser' })).toEqual({ driver: 'rick', mate: 'morty' });
    expect(crewOf('falcon', { pilot: 'morty', gunner: 'morty' })).toBeNull();
  });

  it('names a cruiser’s pair by its crew, and leaves the rest of the pair as it was', () => {
    const two = pairFor('cruiser', crewOf('cruiser', { pilot: 'morty', gunner: 'morty' }));
    expect(two).toMatchObject({ pilot: 'Morty', pilotFace: 'morty', gunner: 'Morty', face: 'morty', station: 'the belly gun', ship: 'the space cruiser' });
    expect(Object.isFrozen(two)).toBe(true);
    expect(pairFor('cruiser', crewOf('cruiser', { pilot: 'morty' }))).toMatchObject({ pilot: 'Morty', gunner: 'Rick', face: 'rick', pilotFace: 'morty' });
    expect(pairFor('falcon', crewOf('falcon'))).toBe(pairOf('falcon'));
  });
});
