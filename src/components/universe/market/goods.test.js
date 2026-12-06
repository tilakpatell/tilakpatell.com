import { describe, expect, it } from 'vitest';
import { GOOD_NAME } from '../catalog';
import { RARE_OF } from '../ships/tiers';
import { FAMILIES, GOODS, goodById, goodName, isGood } from './goods';

describe('the goods', () => {
  it('gives every good a family, a name and a whole price', () => {
    for (const g of Object.values(GOODS)) {
      expect(FAMILIES).toContain(g.family);
      expect(g.name).toBeTruthy();
      expect(Number.isInteger(g.base) && g.base > 0).toBe(true);
    }
  });

  it('has every rare a ship’s tier takes, and its pure grade, named as the lock names it', () => {
    for (const rare of new Set(Object.values(RARE_OF))) {
      expect(goodById(rare)).toMatchObject({ rare: true });
      expect(goodById(`${rare}-pure`)).toMatchObject({ rare: true, pure: true });
      expect(GOOD_NAME[rare].toLowerCase()).toContain(goodById(rare).name.toLowerCase());
      expect(GOOD_NAME[`${rare}-pure`].toLowerCase()).toContain(goodById(`${rare}-pure`).name.toLowerCase());
    }
  });

  it('knows a good by its id only', () => {
    expect(isGood('spice')).toBe(true);
    expect(isGood('toString')).toBe(false);
    expect(goodById('nothing')).toBe(null);
    expect(goodById('contraband').contraband).toBe(true);
  });
});

describe('a good’s name for a count', () => {
  it('says one of a count noun in the singular and more in its plural', () => {
    expect(goodName('alloys', 1)).toBe('Alloy');
    expect(goodName('alloys', 3)).toBe('Alloys');
    expect(goodName('components', 1)).toBe('Component');
    expect(goodName('coils', 2)).toBe('Drive coils');
  });

  it('keeps a mass noun the same for any count', () => {
    for (const n of [1, 2, 9]) {
      expect(goodName('titanium', n)).toBe('Titanium');
      expect(goodName('scrap', n)).toBe('Scrap');
      expect(goodName('spice', n)).toBe('Spice');
    }
  });

  it('counts a rare and its pure grade, each its own way', () => {
    expect(goodName('voidcrystal', 1)).toBe('Void crystal');
    expect(goodName('voidcrystal', 2)).toBe('Void crystals');
    expect(goodName('voidcrystal-pure', 1)).toBe('Pure void crystal');
    expect(goodName('voidcrystal-pure', 4)).toBe('Pure void crystals');
    expect(goodName('relics-pure', 1)).toBe('Pure relic');
    expect(goodName('relics-pure', 4)).toBe('Pure relics');
    expect(goodName('exotic-pure', 1)).toBe('Pure exotic matter');
  });

  it('gives every count noun’s one and many a name of its own kind, and an unknown id back as it is', () => {
    for (const g of Object.values(GOODS)) {
      if (g.one) expect(g.one, g.id).not.toBe(g.name);
      if (g.many) expect(g.many, g.id).not.toBe(g.name);
    }
    expect(goodName('nothing', 1)).toBe('nothing');
  });
});
