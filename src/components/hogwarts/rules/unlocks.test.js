import { describe, expect, it } from 'vitest';
import { HP_ACHIEVEMENTS, UNLOCKS, afterDuel, finishOf, firstFinds, isOpen, lightOf, titleOf, unlocksOf } from './unlocks';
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

describe('duels between students', () => {
  it('keep a record, a run and the best run', () => {
    let r = afterDuel({}, { won: true, dark: true, unbroken: false });
    expect(r.record).toEqual({ won: 1, lost: 0, streak: 1, best: 1 });
    expect(r.earned).toEqual(['hp-duel']);
    r = afterDuel(r.record, { won: true, dark: false, unbroken: true });
    expect(r.earned).toEqual(['hp-duel', 'hp-duel-clean', 'hp-duel-unbroken']);
    r = afterDuel(r.record, { won: true, dark: true });
    expect(r.record.streak).toBe(3);
    expect(r.earned).toContain('hp-duel-streak');
    r = afterDuel(r.record, { won: false });
    expect(r.record).toEqual({ won: 3, lost: 1, streak: 0, best: 3 });
    expect(r.earned).toEqual([]);
    expect(afterDuel({ won: -4, lost: 'x' }, { won: false }).record).toEqual({ won: 0, lost: 1, streak: 0, best: 0 });
  });
  it('the title over you is the best your achievements have opened', () => {
    expect(titleOf([])).toBeNull();
    expect(titleOf(['hp-duel'])).toBe('Duellist');
    expect(titleOf(['hp-duel', 'hp-duel-streak'])).toBe('Champion');
  });
});
