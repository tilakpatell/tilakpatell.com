import { describe, expect, it } from 'vitest';
import { CLASS_IDS, CLASSES, classOf, classRow, kindsOf, prefersOver } from './classes';
import { HULLS } from '../../../data/hulls';
import { HUNTER_KINDS } from '../../../components/universe/hunterRules';
import { KINDS as GALAXY_KINDS } from '../../../components/galaxy/hunted';
import { FIGHTERS } from '../../../components/universe/wars';

// the fields every row must carry, and what each is
const FIELDS = {
  job: 'string',
  guns: 'string',
  helpK: 'number',
  punchK: 'number',
  corner: 'object',
  slide: 'number',
  lasts: 'number',
  acquire: 'number',
  prefers: 'object',
  parts: 'boolean',
};
const GUNS = ['fixed', 'gimbal', 'turret', 'battery'];

const unclassed = (kinds) => Object.keys(kinds).filter((kind) => classOf(kind) === null);

describe('the classes a ship fights as', () => {
  it('has one frozen row per class id, every field of the right type', () => {
    expect(Object.keys(CLASSES)).toEqual(CLASS_IDS);
    for (const id of CLASS_IDS) {
      const row = CLASSES[id];
      expect(Object.isFrozen(row), id).toBe(true);
      expect(Object.keys(row).sort()).toEqual(Object.keys(FIELDS).sort());
      for (const [field, type] of Object.entries(FIELDS)) {
        expect(typeof row[field], `${id}.${field}`).toBe(type);
      }
      expect(GUNS, id).toContain(row.guns);
      expect(row.job.length, id).toBeGreaterThan(0);
      expect(row.corner).toHaveLength(2);
      const [low, high] = row.corner;
      expect(low, id).toBeLessThanOrEqual(high);
      expect(low, id).toBeGreaterThanOrEqual(0);
      expect(high, id).toBeLessThanOrEqual(1);
      expect(Number.isFinite(row.slide), id).toBe(true);
      expect(row.slide, id).toBeGreaterThanOrEqual(0);
      for (const field of ['helpK', 'punchK', 'acquire']) {
        expect(Number.isFinite(row[field]), `${id}.${field}`).toBe(true);
        expect(row[field], `${id}.${field}`).toBeGreaterThanOrEqual(0);
      }
      for (const want of row.prefers) expect(CLASS_IDS, `${id}.prefers`).toContain(want);
    }
  });

  it('has a class for every hull', () => {
    expect(unclassed(HULLS)).toEqual([]);
  });

  it('has a class for every kind the universe map’s hunters fly', () => {
    expect(unclassed(HUNTER_KINDS)).toEqual([]);
  });

  it('has a class for every kind the galaxy map’s hunters fly', () => {
    expect(unclassed(GALAXY_KINDS)).toEqual([]);
  });

  it('has a class for every fighter of the wars', () => {
    expect(unclassed(FIGHTERS)).toEqual([]);
  });

  it('puts every kind in one class only, and gives nothing to a kind it doesn’t know', () => {
    const all = CLASS_IDS.flatMap((id) => kindsOf(id));
    expect(all.length).toBeGreaterThan(0);
    expect(new Set(all).size).toBe(all.length);
    for (const id of CLASS_IDS) expect(kindsOf(id)).toEqual([...kindsOf(id)].sort());
    expect(classOf('constructor')).toBe(null);
    expect(classOf('toString')).toBe(null);
    expect(classOf('nope')).toBe(null);
    expect(classOf(null)).toBe(null);
    expect(classRow('xwing')).toBe(CLASSES.fighter);
    expect(classRow('nope')).toBe(null);
    expect(kindsOf('nope')).toEqual([]);
  });

  it('fights corvettes and capitals by their parts, and never kills a capital', () => {
    expect(CLASS_IDS.filter((id) => CLASSES[id].parts)).toEqual(['corvette', 'capital']);
    expect(CLASS_IDS.filter((id) => CLASSES[id].lasts === Infinity)).toEqual(['capital']);
    expect(CLASSES.bomber.acquire).toBeLessThan(CLASSES.fighter.acquire);
  });

  it('leans the way each class’s job says', () => {
    expect(prefersOver('interceptor', 'bomber', 'capital')).toBeLessThan(0);
    expect(prefersOver('bomber', 'fighter', 'capital')).toBeGreaterThan(0);
    expect(prefersOver('support', 'fighter', 'bomber')).toBe(0);
    // a class not in the list ranks after every class in it
    expect(prefersOver('fighter', 'interceptor', 'capital')).toBeLessThan(0);
    expect(prefersOver('fighter', 'capital', 'gunship')).toBe(0);
    expect(prefersOver('capital', 'corvette', 'capital')).toBeGreaterThan(0);
  });
});
