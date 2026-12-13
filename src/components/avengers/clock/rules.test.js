import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FRONTS, FURTHEST, NEAREST, handAngle, minutes, reading, separation, spoken, stoneDeeds } from './rules';
import { STONE_IDS } from '../hq/stones';

// a small seeded generator, so a failing run can be run again
const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

describe('the Doomsday clock’s rules', () => {
  it('lists fronts with an id, a wing and a name, none twice', () => {
    expect(FRONTS.length).toBeGreaterThan(0);
    for (const f of FRONTS) expect(Object.keys(f)).toEqual(['id', 'wing', 'name']);
    expect(new Set(FRONTS.map((f) => f.id)).size).toBe(FRONTS.length);
    expect(Object.isFrozen(FRONTS)).toBe(true);
  });
  it('holds a front for each stone the compound’s games give up', () => {
    expect(stoneDeeds(STONE_IDS)).toEqual(FRONTS.filter((f) => f.wing === 'compound').map((f) => f.id));
    expect(reading(stoneDeeds(STONE_IDS)).held).toBe(STONE_IDS.length);
    expect(stoneDeeds(null)).toEqual([]);
  });
  it('stands one minute from midnight with nothing held and twelve with everything', () => {
    expect(minutes(reading([]))).toBe(NEAREST);
    expect(minutes(reading(FRONTS.map((f) => f.id)))).toBe(FURTHEST);
    expect(minutes({ held: 3, total: 6 })).toBe(1 + 11 * (3 / 6));
    expect(separation(reading([]))).toBe(0);
    expect(separation(reading(FRONTS.map((f) => f.id)))).toBe(1);
  });
  it('counts a deed once, and only a deed that names a front', () => {
    const [a] = FRONTS;
    expect(reading([a.id, a.id, 'stone-nothing', 'elsewhere'])).toEqual({ held: 1, total: FRONTS.length });
    expect(reading(undefined)).toEqual({ held: 0, total: FRONTS.length });
  });
  it('survives a clock with no fronts, and one told nonsense', () => {
    expect(minutes(reading([], []))).toBe(NEAREST);
    expect(minutes({ held: 9, total: 3 })).toBe(FURTHEST);
    expect(minutes({ held: -2, total: 3 })).toBe(NEAREST);
    expect(minutes()).toBe(NEAREST);
  });
  it('moves the hand toward midnight only when a front is added, over any run of deeds', () => {
    const rand = seeded(20261213);
    for (let run = 0; run < 200; run += 1) {
      let fronts = Array.from({ length: 1 + Math.floor(rand() * 5) }, (_, i) => ({ id: `f${i}`, wing: 'w', name: `F${i}` }));
      const deeds = [];
      let was = minutes(reading(deeds, fronts));
      for (let step = 0; step < 40; step += 1) {
        const opens = rand() < 0.2;
        if (opens) fronts = [...fronts, { id: `f${fronts.length}`, wing: 'w', name: `F${fronts.length}` }];
        // (a deed: any front, held or not, or something that is no front)
        else deeds.push(rand() < 0.1 ? 'no-such-front' : fronts[Math.floor(rand() * fronts.length)].id);
        const now = minutes(reading(deeds, fronts));
        if (opens) expect(now).toBeLessThanOrEqual(was);
        else expect(now).toBeGreaterThanOrEqual(was);
        expect(now).toBeGreaterThanOrEqual(NEAREST);
        expect(now).toBeLessThanOrEqual(FURTHEST);
        expect(separation(reading(deeds, fronts))).toBeCloseTo((now - NEAREST) / (FURTHEST - NEAREST), 10);
        was = now;
      }
    }
  });
  it('turns the hand six degrees a minute, back from twelve', () => {
    expect(handAngle({ held: 0, total: 6 })).toBe(-6);
    expect(handAngle({ held: 6, total: 6 })).toBe(-72);
  });
  it('says the time in whole minutes, rounded toward midnight', () => {
    expect(spoken({ held: 0, total: 6 })).toBe('One minute to midnight');
    expect(spoken({ held: 3, total: 6 })).toBe('Six minutes to midnight');
    expect(spoken({ held: 6, total: 6 })).toBe('Twelve minutes to midnight');
  });
  it('never reads the time of day', () => {
    const src = readFileSync(new URL('./rules.js', import.meta.url), 'utf8');
    expect(src).not.toMatch(/Date\b|performance\.now|setTimeout|setInterval/);
  });
});
