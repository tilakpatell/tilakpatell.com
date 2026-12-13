// A persona (lib/npc/persona.js) describes a look that castLook.js draws:
// they must name its builds alike and have a palette for every index a
// persona can hold, or the look drops what the persona says.
import { describe, expect, it } from 'vitest';
import { PEOPLES } from '../npc/peoples';
import { BUILDS as PERSONA_BUILDS } from '../npc/persona';
import { BUILDS } from './castLook';
import { PEOPLE_KITS } from './castKits';

describe('a persona’s look and the look drawn agree', () => {
  it('names the builds alike', () => {
    expect([...PERSONA_BUILDS]).toEqual([...BUILDS]);
  });

  it('has a kit for every people’s body, with a palette for every index', () => {
    for (const p of PEOPLES) {
      expect(PEOPLE_KITS[p.body]).toBeTruthy();
      expect(PEOPLE_KITS[p.body].palettes.length).toBeGreaterThanOrEqual(p.palettes);
    }
  });
});
