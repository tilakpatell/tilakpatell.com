import { describe, expect, it } from 'vitest';
import { HEADS, NONE, TRAITS, castCost, findChance, glintAt, hintFor, noticesFor, opens, overheard, recoverTime, traitOf, wordFor } from './houses';
import { HOUSE_IDS } from './sorting';
import { RIDDLES } from './riddles';
import { spellById } from './spells';

describe('what a house changes in how you play', () => {
  it('gives each of the four one trait, each a different kind of thing', () => {
    expect(Object.keys(TRAITS).sort()).toEqual([...HOUSE_IDS].sort());
    // (which of the neutral record’s fields each house moves: no two the same)
    const moves = HOUSE_IDS.map((h) => Object.keys(NONE).filter((k) => !['id', 'name', 'line'].includes(k) && traitOf(h)[k] !== NONE[k]).join());
    expect(new Set(moves).size).toBe(4);
    for (const h of HOUSE_IDS) {
      expect(traitOf(h).name).toMatch(/^[A-Z]/);
      expect(traitOf(h).line).toMatch(/\.$/);
    }
  });

  it('changes nothing for a visitor with no house', () => {
    expect(traitOf(null)).toEqual(NONE);
    expect(traitOf('durmstrang')).toEqual(NONE);
    expect(recoverTime(null, 2)).toBe(2);
    expect(castCost(null, spellById('stupefy'), 15)).toBe(15);
    expect(findChance(null, 0.3)).toBe(0.3);
  });

  it('puts a Gryffindor back on their feet in about half the time', () => {
    expect(recoverTime('gryffindor', 2)).toBeCloseTo(1.1);
    expect(recoverTime('slytherin', 2)).toBe(2);
  });

  it('halves what an unkind spell costs a Slytherin, and only an unkind one', () => {
    expect(castCost('slytherin', spellById('stupefy'), 15)).toBe(8);
    expect(castCost('slytherin', spellById('expelliarmus'), 10)).toBe(5);
    expect(castCost('slytherin', spellById('leviosa'), 5)).toBe(5);
    expect(castCost('gryffindor', spellById('stupefy'), 15)).toBe(15);
  });

  it('gives a Ravenclaw a hint after a wrong answer, never before, and a glint further off', () => {
    const r = RIDDLES[0];
    expect(hintFor('ravenclaw', r, 0)).toBeNull();
    expect(hintFor('ravenclaw', r, 1)).toMatch(/begins with “C”/);
    expect(hintFor('hufflepuff', r, 2)).toBeNull();
    expect(glintAt('ravenclaw')).toBeGreaterThan(glintAt('gryffindor'));
  });

  it('finds a Hufflepuff more, never past certain, and the kitchens know them', () => {
    expect(findChance('hufflepuff', 0.4)).toBeCloseTo(0.6);
    expect(findChance('hufflepuff', 0.9)).toBe(1);
    expect(traitOf('hufflepuff').kitchens).toBe(true);
    expect(traitOf('ravenclaw').kitchens).toBe(false);
  });

  it('has a word from every head of house for points won and lost', () => {
    for (const h of HOUSE_IDS) {
      expect(HEADS[h].name).toMatch(/^Professor /);
      expect(HEADS[h].won).toMatch(/[.]$/);
      expect(HEADS[h].lost).toMatch(/[.]$/);
    }
  });
});

describe('belonging to a house', () => {
  it('opens your own door to your own word, and any house’s door to that week’s word', () => {
    const me = { house: 'gryffindor', password: 'Toffee comet', week: 3 };
    expect(opens('gryffindor', me, 'toffee comet ')).toBe(true);
    expect(opens('slytherin', me, 'Toffee comet')).toBe(false);
    expect(opens('slytherin', me, wordFor('slytherin', 3))).toBe(true);
    expect(opens('slytherin', me, '')).toBe(false);
    expect(wordFor('slytherin', 3)).not.toBe(wordFor('slytherin', 4));
  });

  it('pins another house’s overheard word on your board, never your own', () => {
    for (const h of ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff']) {
      for (let w = 1; w < 6; w++) {
        const o = overheard(h, w);
        expect(o.house).not.toBe(h);
        const n = noticesFor(h, w);
        expect(n).toHaveLength(2);
        expect(n[1].text).toContain(o.word);
        for (const x of n) expect(x.text).not.toMatch(/['"]/);
      }
    }
    expect(noticesFor(null, 1)).toEqual([]);
  });
});
