import { describe, expect, it } from 'vitest';
import * as crew from './crewFigures';
import * as figures from './footFigures';
import { loadPartyFigure, troopLook } from './footScene';
import { SIDES } from './sides';

describe('crewFigures, the crews’ figures in the classic wardrobe', () => {
  it('is what footScene.js hands out, bound once', () => {
    expect(loadPartyFigure).toBe(crew.loadParty);
    expect(crew.PARTY).toBe(figures.PARTY);
  });

  // (read from the universe's side: footScene.js loads the cast by these rows' assets, so a
  // crew's or a troop's Meshy figure with no row would never come)
  it('has a cast row, with its asset, for every Meshy figure a crew or a side’s troops ask for', () => {
    const party = Object.values(crew.PARTY).flat().map((s) => s.src.meshy);
    const troops = Object.values(SIDES).flatMap((side) => Object.keys(side.troops).map((k) => troopLook(k).meshy));
    const kinds = [...party, ...troops].filter(Boolean);
    expect(kinds).toEqual(expect.arrayContaining(['rick', 'morty', 'mortyclone']));
    for (const k of kinds) expect(typeof crew.MESHY[k]?.a, k).toBe('string');
  });

  it('names the file a figure loads, and none for one built from shapes', () => {
    expect(crew.partyUrl(crew.PARTY.xwing[1])).toBe(null);
    for (const spec of Object.values(crew.PARTY).flat()) {
      const url = crew.partyUrl(spec);
      expect(url === null || typeof url === 'string').toBe(true);
    }
  });

  it('makes a cast of its own each time it’s asked', () => {
    const a = crew.crewCast();
    const b = crew.crewCast();
    expect(a).not.toBe(b);
    for (const c of [a, b]) {
      expect(typeof c.make).toBe('function');
      expect(typeof c.load).toBe('function');
      c.dispose();
    }
  });
});
