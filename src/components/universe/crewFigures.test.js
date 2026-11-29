import { describe, expect, it } from 'vitest';
import { MESHY } from '../rickmorty/portal/meshyCast';
import * as crew from './crewFigures';
import * as figures from './footFigures';
import { loadPartyFigure } from './footScene';

describe('crewFigures, the crews’ figures in the classic wardrobe', () => {
  it('is what footScene.js hands out, bound once', () => {
    expect(loadPartyFigure).toBe(crew.loadParty);
    expect(crew.PARTY).toBe(figures.PARTY);
    expect(crew.MESHY).toBe(MESHY);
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
