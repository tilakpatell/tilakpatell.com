import { describe, expect, it } from 'vitest';
import { EFFECTS } from './fightFx';
import * as draw from './fightDraw';

describe('the look of a capital fight, by the event’s type', () => {
  // the types the fight gives today (lib/capital/events.js's table holds them once #3330 lands)
  const GIVEN = ['hit', 'kill', 'spent', 'part', 'struck', 'fighter-hit', 'section-break', 'phase', 'system-out', 'system-back', 'ship-lost', 'fight-end'];

  it('draws only events the fight gives, and every one it drew before the split', () => {
    for (const type of Object.keys(EFFECTS)) expect(GIVEN, type).toContain(type);
    expect(Object.keys(EFFECTS).sort()).toEqual(['fighter-hit', 'hit', 'kill', 'part', 'section-break', 'struck']);
  });

  it('is lent by the frame under the names it had', () => {
    for (const name of ['BOLT_LOOK', 'ION_COLOUR', 'SIDE_COLOUR', 'boltLights', 'colourOf', 'shieldSize', 'sideOf', 'FIRE_EVERY', 'SECTION_BLAST', 'POOL', 'FOE_SLEW', 'createFightDraw']) expect(draw[name], name).toBeDefined();
  });
});
