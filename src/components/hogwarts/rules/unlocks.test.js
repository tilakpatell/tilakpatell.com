import { describe, expect, it } from 'vitest';
import { HP_ACHIEVEMENTS, UNLOCKS, finishOf, firstFinds, isOpen, lightOf, unlocksOf } from './unlocks';
import { DARK, FOUND } from './grimoire';
import { ACHIEVEMENTS } from '../../Achievements';
import { paintsFor } from '../../universe/shared/paints';

describe('what Hogwarts’ achievements open', () => {
  it('each achievement is in the site’s table, and each unlock’s too', () => {
    for (const id of HP_ACHIEVEMENTS) expect(ACHIEVEMENTS[id], id).toBeTruthy();
    for (const u of UNLOCKS) expect(ACHIEVEMENTS[u.achievement], u.id).toBeTruthy();
  });
  it('a locked one says how to earn it', () => {
    for (const u of unlocksOf([])) {
      expect(u.open).toBe(false);
      expect(u.hint.length).toBeGreaterThan(10);
    }
    expect(unlocksOf(['hp-dark']).find((u) => u.id === 'nightshade').open).toBe(true);
    expect(isOpen('nightshade', ['hp-dark'])).toBe(true);
    expect(isOpen('nightshade', [])).toBe(false);
    expect(isOpen('nothing', ['hp-dark'])).toBe(false);
  });
  it('lights are lights and finishes finishes', () => {
    expect(lightOf('nightshade')).toMatch(/^#/);
    expect(lightOf('silvered')).toBeNull();
    expect(finishOf('silvered')).toMatch(/^#/);
  });
  it('every dark spell found earns a ship paint in the shipyard', () => {
    const paint = paintsFor('hp-dark-all')[0];
    expect(paint).toBeTruthy();
    expect(paint.hint).toMatch(/Hogwarts/);
  });
});

describe('finding spells earns', () => {
  it('the first dark one, all seven, all ten', () => {
    expect(firstFinds([])).toEqual([]);
    expect(firstFinds(['murus'])).toEqual([]);
    expect(firstFinds(['fulgur'])).toEqual(['hp-dark']);
    expect(firstFinds(DARK)).toEqual(['hp-dark', 'hp-dark-all']);
    expect(firstFinds(FOUND.map((s) => s.id))).toEqual(['hp-dark', 'hp-dark-all', 'hp-spells-all']);
  });
});
