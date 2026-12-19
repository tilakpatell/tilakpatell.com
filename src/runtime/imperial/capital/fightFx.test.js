import { describe, expect, it } from 'vitest';
import { BOLT_LOOK, EFFECTS, TORPEDO_COLOUR, boltLights, colourOf, sideOf } from './fightFx';
import * as draw from './fightDraw';

describe('the look of a capital fight, by the event’s type', () => {
  // the types the fight gives today (lib/capital/events.js's table holds them)
  const GIVEN = ['hit', 'kill', 'spent', 'part', 'struck', 'fighter-hit', 'section-break', 'phase', 'system-out', 'system-back', 'ship-lost', 'fight-end', 'attack-begin', 'attack-end', 'launch'];

  it('draws only events the fight gives, and every one it drew before the split', () => {
    for (const type of Object.keys(EFFECTS)) expect(GIVEN, type).toContain(type);
    expect(Object.keys(EFFECTS).sort()).toEqual(['attack-begin', 'attack-end', 'fighter-hit', 'hit', 'kill', 'part', 'section-break', 'struck']);
  });

  it('is lent by the frame under the names it had', () => {
    for (const name of ['BOLT_LOOK', 'ION_COLOUR', 'SIDE_COLOUR', 'boltLights', 'colourOf', 'shieldSize', 'sideOf', 'FIRE_EVERY', 'SECTION_BLAST', 'POOL', 'FOE_SLEW', 'createFightDraw']) expect(draw[name], name).toBeDefined();
  });

  it('treats fighter bolts as friendly and handles proton torpedoes without crashing', () => {
    expect(sideOf({ by: 'fighter' })).toBe('empire');
    expect(sideOf({ by: 'fighter' }, { own: 'rebel', enemy: 'empire' })).toBe('rebel');
    expect(BOLT_LOOK.torpedo).toMatchObject({ radius: expect.any(Number), length: expect.any(Number), max: expect.any(Number), candela: expect.any(Number), reach: expect.any(Number), blast: expect.any(Number) });
    expect(colourOf('torpedo', 'empire')).toBe(TORPEDO_COLOUR);
    const lights = boltLights([
      { kind: 'torpedo', by: 'fighter', at: [10, 0, -50] },
      { kind: 'unknown-kind', by: 'foe', at: [0, 0, 0] },
    ]);
    expect(lights).toHaveLength(1);
    expect(lights[0]).toMatchObject({ strength: BOLT_LOOK.torpedo.candela, reach: BOLT_LOOK.torpedo.reach });
  });
});
