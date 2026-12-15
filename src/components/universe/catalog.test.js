import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '../Achievements';
import { SIDES as WAR_SIDES } from '../galaxy/sides';
import { RANKS } from '../galaxy/ranks';
import { SIDES } from './sides';
import { AXES, LEVELS } from './standing';
import { STOCK } from './outfit';
import { PAINTS } from './paint';
import { CATALOG, SKILL_NODES, itemFor, keyOf, needText, priceOf } from './catalog';

const ITEMS = Object.values(CATALOG);

describe('the catalogue', () => {
  it('every paint has an entry, and nothing else does', () => {
    for (const p of PAINTS) expect(itemFor('paint', 'paint', p.id), p.id).toMatchObject({ id: p.id, kind: 'paint', slot: 'paint' });
    expect(ITEMS).toHaveLength(PAINTS.length);
    for (const item of ITEMS) expect(CATALOG[item.key]).toBe(item);
    expect(itemFor('part', 'booster', 'srb')).toBeNull(); // (the hangar's parts went with the mods)
    expect(itemFor('module', 'hull', 'hauler')).toBeNull();
    expect(itemFor('paint', 'paint', '__proto__')).toBeNull();
  });

  it('keys a paint by its kind, slot and id, as the saves keep it', () => {
    expect(keyOf('paint', 'paint', 'portal')).toBe('paint:paint:portal');
    expect(itemFor('paint', 'paint', 'portal').kind).toBe('paint');
  });

  it('stock is free and needs nothing', () => {
    expect(itemFor('paint', 'paint', STOCK)).toMatchObject({ price: 0, needs: {}, stock: true });
    expect(itemFor('paint', 'paint', 'aws').stock).toBe(false);
  });

  it('an achievement lock on a paint becomes a need', () => {
    for (const p of PAINTS.filter((q) => q.achievement)) expect(itemFor('paint', 'paint', p.id).needs.achievement, p.id).toBe(p.achievement);
  });

  it('every need names an id that exists', () => {
    for (const { key, needs, from } of ITEMS) {
      if (needs.achievement) expect(ACHIEVEMENTS[needs.achievement], key).toBeTruthy();
      if (needs.level) expect(Number.isInteger(needs.level) && needs.level >= 2 && needs.level <= 11, key).toBe(true);
      if (needs.standing) {
        expect(SIDES[needs.standing.side], key).toBeTruthy();
        expect(AXES, key).toContain(needs.standing.axis);
        expect(LEVELS[needs.standing.axis].map(([, name]) => name), key).toContain(needs.standing.level);
      }
      if (needs.rank) {
        expect(WAR_SIDES[needs.rank.side], key).toBeTruthy();
        expect(RANKS[needs.rank.side].map((r) => r.id), key).toContain(needs.rank.id);
      }
      if (needs.skill) expect(SKILL_NODES[needs.skill], key).toBeTruthy();
      expect([null, 'starwars', 'rickmorty', 'breakingbad', 'galaxy', 'universe'], key).toContain(from);
    }
  });

  it('says a skill’s lock in words', () => {
    expect(needText({ skill: 'u-seismic' })).toBe('Take “Seismic charge” in the skill tree');
    expect(needText({ level: 3, skill: 'u-energon' })).toBe('Reach level 3 and take “Energon arc” in the skill tree');
  });

  it('gives each universe something of its own to earn there', () => {
    expect(itemFor('paint', 'paint', 'rebel')).toMatchObject({ from: 'galaxy', needs: { rank: { side: 'rebel', id: 'flight-cadet' } } });
    expect(itemFor('paint', 'paint', 'imperial')).toMatchObject({ from: 'galaxy', needs: { rank: { side: 'empire', id: 'ensign' } } });
    expect(itemFor('paint', 'paint', 'redsquadron').needs).toEqual({ rank: { side: 'rebel', id: 'flight-leader' } });
    expect(itemFor('paint', 'paint', 'citadel')).toMatchObject({ from: 'rickmorty', needs: { standing: { side: 'rickmorty', axis: 'law', level: 'trusted' } } });
    expect(itemFor('paint', 'paint', 'pollos')).toMatchObject({ from: 'breakingbad', needs: { standing: { side: 'breakingbad', axis: 'civil', level: 'hero' } } });
    expect(itemFor('paint', 'paint', 'huttgold')).toMatchObject({ from: 'galaxy', needs: { level: 8 } });
  });

  it('prices are in band', () => {
    for (const item of ITEMS) {
      expect(Number.isInteger(item.price), item.key).toBe(true);
      if (item.stock) expect(item.price, item.key).toBe(0);
      else {
        expect(item.price, item.key).toBeGreaterThanOrEqual(100);
        expect(item.price, item.key).toBeLessThanOrEqual(1500);
      }
    }
    expect(itemFor('paint', 'paint', 'aws').price).toBe(150);
    expect(itemFor('paint', 'paint', 'huttgold').price).toBe(1200);
  });

  it('prices by key, or by an id only one item has', () => {
    expect(priceOf(keyOf('paint', 'paint', 'portal'))).toBe(150);
    expect(priceOf('huttgold')).toBe(1200);
    expect(priceOf('nonsense')).toBeNull();
  });
});

describe('what the hangar says a lock needs', () => {
  it('needText reads as a sentence', () => {
    expect(needText({ level: 5 })).toBe('Reach level 5');
    expect(needText({ standing: { side: 'rickmorty', axis: 'law', level: 'trusted' } })).toBe('Be trusted by the Federation');
    expect(needText({ standing: { side: 'breakingbad', axis: 'civil', level: 'hero' } })).toBe('Be a hero to the people of Albuquerque');
    expect(needText({ rank: { side: 'rebel', id: 'flight-leader' } })).toBe('Fly as a Flight Leader for the Rebellion');
    expect(needText({ rank: { side: 'empire', id: 'admiral' } })).toBe('Fly as an Admiral for the Empire');
    expect(needText({ rank: { side: 'rebel', id: 'flight-cadet' } })).toBe('Swear to the Rebellion in the galaxy');
    expect(needText({ achievement: 'rebels' })).toBe('Earn “Medal of Yavin”');
    expect(needText({ level: 3, standing: { side: 'starwars', axis: 'law', level: 'trusted' } })).toBe('Reach level 3 and be trusted by the Empire');
    expect(needText({})).toBe('');
    expect(needText(undefined)).toBe('');
  });

  it('has a sentence for every lock in the catalogue, naming no id', () => {
    for (const { key, needs } of ITEMS) {
      if (!Object.keys(needs).length) continue;
      const s = needText(needs);
      expect(s, key).toMatch(/^[A-Z]/);
      expect(s, key).not.toMatch(/undefined|null|[a-z]+-[a-z]+|'/);
    }
  });
});

describe('what a tier’s lock says', () => {
  it('names the tier before it, and the rares with where they’re found', () => {
    expect(needText({ owns: 'tier:falcon:engines:2' })).toBe('Fit the tier before it');
    expect(needText({ goods: { exotic: 2 } })).toBe('Bring 2 exotic matter (found 10 or more sectors out)');
    expect(needText({ goods: { 'voidcrystal-pure': 4 } })).toBe('Bring 4 pure void crystals (found 25 or more sectors out)');
    expect(needText({ goods: { coils: 1 } })).toBe('Bring 1 drive coil (made at a station’s works)');
    expect(needText({ owns: 'tier:rv:hold:3', goods: { silk: 2 } })).toBe('Fit the tier before it and bring 2 nebula silk (found 10 or more sectors out)');
  });
});
