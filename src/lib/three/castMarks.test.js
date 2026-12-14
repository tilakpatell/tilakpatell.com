import { describe, expect, it } from 'vitest';
import { KIT_NAMES, MARK_NAMES, kitFor, lookOfPersona, marksFor, scorchScars, shipScorchOf } from './castMarks';
import { PEOPLE_KITS, SHIP_KITS } from './castKits';
import { drawOf, lookFor } from './castLook';
import { PEOPLES } from '../npc/peoples';
import { personaOf } from '../npc/persona';

const STORY_MARKS = ['burn', 'plate', 'scorch', 'scar', 'patch'];

describe('the story’s marks and a people’s kit, in the names a model wears', () => {
  it('gives every story mark a name on the biped, and none twice', () => {
    const names = marksFor(STORY_MARKS, PEOPLE_KITS.biped);
    expect(names.length).toBe(4); // (at most four: castLook's scars)
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) expect(Object.hasOwn(PEOPLE_KITS.biped.marks, n)).toBe(true);
  });

  it('names only what a plan has: a floater takes a burn, not a scar', () => {
    expect(marksFor(['burn', 'scar'], PEOPLE_KITS.floater)).toEqual(['burn.sac']);
    expect(marksFor(['scar'], PEOPLE_KITS.quadruped)).toEqual(['scar.head']);
  });

  it('keeps a name a plan already knows, and drops nonsense', () => {
    expect(marksFor(['scar.arm', 'returned', 7, null], PEOPLE_KITS.biped)).toEqual(['scar.arm']);
  });

  it('wears a Warden’s and an Ashkin’s pieces on the biped’s kit', () => {
    expect(kitFor(['pauldron', 'visor'], PEOPLE_KITS.biped)).toEqual(['pauldron.left', 'pauldron.right', 'helm']);
    expect(kitFor(['scrap-plate', 'goggles', 'cable-coil'], PEOPLE_KITS.biped)).toEqual(['plate', 'helm']);
    for (const names of Object.values(KIT_NAMES)) for (const n of names) expect([...new Set(PEOPLE_KITS.biped.kits.flat())]).toContain(n);
    for (const names of Object.values(MARK_NAMES)) expect(names.length).toBeGreaterThan(0);
  });

  it('makes a persona’s look that castLook keeps whole, with what happened to it', () => {
    for (const p of PEOPLES) {
      const plan = PEOPLE_KITS[p.body];
      const persona = personaOf('adapter-1', { people: p.id, universe: 'tilakverse' });
      const look = lookOfPersona(persona, { marks: ['scar', 'burn', 'returned'] }, plan);
      // lookFor drops what a plan doesn't know: here, nothing
      expect(lookFor({ look }, plan)).toEqual(look);
      const drawn = drawOf(look, plan);
      expect(drawn.scars.length).toBe(look.marks.filter((m) => plan.marks[m]).length);
    }
  });

  it('scorches a ship for each mark, a burn bigger than a scar', () => {
    expect(shipScorchOf([])).toEqual([]);
    const s = shipScorchOf(['burn', 'scar', 'nonsense']);
    expect(s.length).toBe(2);
    expect(s[0].size).toBeGreaterThan(s[1].size);
    expect(s[0].at).toEqual(SHIP_KITS.biped.scorch[0]);
    const scars = scorchScars(s);
    expect(scars.every((x) => x.kind === 'burn' && x.len === 0 && x.width > 0)).toBe(true);
  });
});
