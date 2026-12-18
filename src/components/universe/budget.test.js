import { describe, expect, it } from 'vitest';
import { BUDGET, STEPS, nebulaAtStep, nebulaBudget, nebulaTier, universeBudget } from './budget';

const LEVELS = ['low', 'mid', 'high', 'ultra'];
const numbers = (row) => Object.entries(row).filter(([, v]) => typeof v === 'number');

describe('the budget table', () => {
  it('holds the numbers the lanes read', () => {
    expect(BUDGET.low).toMatchObject({ systemsBuilt: 1, discs: 400, workers: 1, traffic: 2, events: 1, nebula: { volume: 32, nearSteps: 36, lightSteps: 1, scale: 0.3 }, gargantuan: 'low', planetMap: [256, 128] });
    expect(BUDGET.mid).toMatchObject({ systemsBuilt: 1, discs: 1200, thingsNear: 32, workers: 2, expanseMs: 1.5, nebula: { volume: 48, nearSteps: 107, lightSteps: 2, scale: 0.36 } });
    expect(BUDGET.high).toMatchObject({ systemsBuilt: 2, discs: 2500, beyondRings: 2, planetMap: [2048, 1024] });
    expect(BUDGET.ultra.planetMap).toEqual([2048, 1024]);
    expect(BUDGET.mid.planetMap).toEqual([256, 128]);
    expect(BUDGET.ultra).toMatchObject({ systemsBuilt: 3, discs: 4000, thingsNear: 96, traffic: 8, nebula: { volume: 64, nearSteps: 146, lightSteps: 4, starSteps: 24, scale: 0.6 } });
  });

  it('never gives a weaker device more of anything', () => {
    for (let i = 1; i < LEVELS.length; i++) {
      const [lo, hi] = [BUDGET[LEVELS[i - 1]], BUDGET[LEVELS[i]]];
      for (const [k, v] of numbers(lo)) expect(hi[k], `${LEVELS[i]} ${k}`).toBeGreaterThanOrEqual(v);
      for (const [k, v] of numbers(lo.nebula)) expect(hi.nebula[k], `${LEVELS[i]} nebula ${k}`).toBeGreaterThanOrEqual(v);
      expect(hi.planetMap[0]).toBeGreaterThanOrEqual(lo.planetMap[0]);
    }
  });
});

describe('universeBudget', () => {
  it('goes by the detail in force, then the tier, else mid', () => {
    expect(universeBudget({ tier: 'high', detail: 'ultra' })).toEqual(BUDGET.ultra);
    expect(universeBudget({ tier: 'high', detail: 'low' })).toEqual(BUDGET.low); // (a weak chip under Auto, or the visitor's pick)
    expect(universeBudget({ tier: 'low' })).toEqual(BUDGET.low);
    expect(universeBudget({ tier: 'nonsense' })).toEqual(BUDGET.mid);
    expect(universeBudget()).toEqual(BUDGET.mid);
  });

  it('hands back a row of its own, so a lane can’t change the table', () => {
    const r = universeBudget({ detail: 'high' });
    expect(Object.isFrozen(r.nebula)).toBe(true); // (the nebula's row is the renderer's, frozen: read, never written)
    r.planetMap[0] = 1;
    r.thingKinds.rock = 9;
    expect(BUDGET.high.nebula.nearSteps).toBe(146);
    expect(BUDGET.high.planetMap[0]).toBe(2048);
    // (replaces `toEqual({})`: lane 4a fills the row)
    expect(BUDGET.high.thingKinds).toEqual({ rocks: 160, pieces: 56, bodies: 12, panels: 1800 });
  });

  it('takes the counts down by the quality step, and a quarter at the floor', () => {
    expect(universeBudget({ detail: 'high' }, 1).discs).toBe(Math.round(2500 * STEPS[1]));
    expect(universeBudget({ detail: 'high' }, 3)).toMatchObject({ discs: 875, thingsNear: 22, traffic: 2, beyondRings: 1, nebula: { nearSteps: 91, farSteps: 8 } });
    expect(universeBudget({ detail: 'high' }, 2, true)).toMatchObject({ discs: 313, thingsNear: 8, traffic: 1 });
    expect(universeBudget({ detail: 'low' }, 2).beyondRings).toBe(0);
  });

  it('never raises a count, and builds one system at least', () => {
    for (const level of LEVELS) {
      const base = BUDGET[level];
      for (const step of [0, 1, 2, 3, 9, -2, NaN]) {
        for (const floor of [false, true]) {
          const r = universeBudget({ detail: level }, step, floor);
          for (const [k, v] of numbers(r)) expect(v, `${level} ${step} ${floor} ${k}`).toBeLessThanOrEqual(base[k]);
          for (const [k, v] of numbers(r.nebula)) expect(v, `${level} ${step} nebula ${k}`).toBeLessThanOrEqual(base.nebula[k]);
          expect(r.systemsBuilt).toBeGreaterThanOrEqual(1);
          expect(r.discs).toBeGreaterThanOrEqual(1);
        }
      }
    }
  });
});

describe('the generated places’ names shown at once (lane 3)', () => {
  it('names 3 on low and 6 above, lowered with the discs and never below 1', () => {
    expect([BUDGET.low.tags, BUDGET.mid.tags, BUDGET.high.tags, BUDGET.ultra.tags]).toEqual([3, 6, 6, 6]);
    expect(universeBudget({ detail: 'mid' }, 3).tags).toBe(Math.round(6 * STEPS[3]));
    expect(universeBudget({ detail: 'low' }, 3, true).tags).toBe(1);
  });
});

describe('things and gargantuans (lane 4a)', () => {
  const ROWS = { low: [48, 16, 4, 300], mid: [96, 32, 8, 900], high: [160, 56, 12, 1800], ultra: [240, 80, 16, 3000] };
  const ORDER = ['low', 'mid', 'high'];
  it('holds the counts, each rising with the tier', () => {
    for (const [tier, [rocks, pieces, bodies, panels]] of Object.entries(ROWS)) expect(BUDGET[tier].thingKinds).toEqual({ rocks, pieces, bodies, panels });
    const tiers = Object.keys(ROWS);
    for (let i = 1; i < tiers.length; i++) for (const k of Object.keys(BUDGET.low.thingKinds)) expect(BUDGET[tiers[i]].thingKinds[k]).toBeGreaterThanOrEqual(BUDGET[tiers[i - 1]].thingKinds[k]);
  });
  it('steps the counts down, never below one, and the gargantuans’ detail one level from step 2', () => {
    for (const tier of Object.keys(ROWS))
      for (const step of [0, 1, 2, 3])
        for (const floor of [false, true]) {
          const r = universeBudget({ detail: tier }, step, floor);
          for (const [k, v] of Object.entries(r.thingKinds)) {
            expect(v).toBeLessThanOrEqual(BUDGET[tier].thingKinds[k]);
            expect(v).toBeGreaterThanOrEqual(1);
          }
          expect(ORDER.indexOf(r.gargantuan)).toBeLessThanOrEqual(ORDER.indexOf(BUDGET[tier].gargantuan));
        }
    expect(universeBudget({ tier: 'high' }, 2).gargantuan).toBe('mid');
    expect(universeBudget({ tier: 'high' }, 1).gargantuan).toBe('high');
    expect(universeBudget({ tier: 'mid' }, 0, true).gargantuan).toBe('low');
  });
});

describe('events at once, stepped', () => {
  it('lowers the events with the quality steps, rounded, never below one', () => {
    expect(universeBudget({ tier: 'mid' }, 2).events).toBe(1);
    expect(universeBudget({ tier: 'high' }, 1).events).toBe(2);
    expect(universeBudget({ tier: 'high', detail: 'ultra' }, 0).events).toBe(3);
    expect(universeBudget({ tier: 'low' }, 3, true).events).toBe(1);
    for (const level of LEVELS)
      for (const step of [0, 1, 2, 3, 4])
        for (const floor of [false, true]) {
          const { events } = universeBudget({ tier: level }, step, floor);
          expect(Number.isInteger(events), `${level} ${step} ${floor}`).toBe(true);
          expect(events, `${level} ${step} ${floor}`).toBeGreaterThanOrEqual(1);
          expect(events, `${level} ${step} ${floor}`).toBeLessThanOrEqual(BUDGET[level].events);
        }
  });
});

// (the nebula renderer's rows, taken over from nebula/budget.js)

describe('the nebula’s rows', () => {
  const KEYS = ['volume', 'farSteps', 'nearSteps', 'lightSteps', 'starSteps', 'scale', 'scaleOut', 'nearMax', 'stars', 'drawn'];
  const TIERS = ['low', 'mid', 'high', 'ultra'];
  it('has every row whole', () => {
    for (const t of TIERS) for (const k of KEYS) expect((k.startsWith('scale') || Number.isInteger(BUDGET[t].nebula[k])) && BUDGET[t].nebula[k] > 0).toBe(true);
    // (a slot is never bigger than the frame, and bigger from outside the cloud than from in it)
    for (const t of TIERS) expect(BUDGET[t].nebula.scale).toBeLessThanOrEqual(BUDGET[t].nebula.scaleOut);
    for (const t of TIERS) expect(BUDGET[t].nebula.scaleOut).toBeLessThanOrEqual(1);
  });
  it('never asks less of a stronger tier', () => {
    for (const k of KEYS) {
      expect(BUDGET.mid.nebula[k]).toBeGreaterThanOrEqual(BUDGET.low.nebula[k]);
      expect(BUDGET.high.nebula[k]).toBeGreaterThanOrEqual(BUDGET.mid.nebula[k]);
      expect(BUDGET.ultra.nebula[k]).toBeGreaterThanOrEqual(BUDGET.high.nebula[k]);
    }
  });
  it('marches Astra’s steps on High and Ultra, its Auto’s on Mid, and the same lit and shadowed gas on every level', () => {
    // (astra:src/nebula.js:97, floor(mix(51, 146, quality) + 0.5): quality 1, and Auto’s 0.59)
    expect(BUDGET.ultra.nebula.nearSteps).toBe(146);
    expect(BUDGET.high.nebula.nearSteps).toBe(146);
    expect(BUDGET.mid.nebula.nearSteps).toBe(Math.floor(51 + (146 - 51) * 0.59 + 0.5));
    for (const t of TIERS) expect(BUDGET[t].nebula.lightSteps).toBeGreaterThanOrEqual(1);
    // (and a star dimmed over Astra’s 24 steps on every level, nebula.js:152)
    for (const t of TIERS) expect(BUDGET[t].nebula.starSteps).toBe(24);
  });
  it('spends no more of the frame near than the 32 full steps High took before', () => {
    // (steps × the share of the pixels they are marched over: what a near cloud costs the frame)
    const cost = (t) => BUDGET[t].nebula.nearSteps * BUDGET[t].nebula.scale ** 2;
    expect(cost('low')).toBeLessThanOrEqual(12);
    expect(cost('mid')).toBeLessThanOrEqual(20);
    expect(cost('high')).toBeLessThanOrEqual(32);
  });
  it('marches more near than far', () => {
    for (const t of TIERS) expect(BUDGET[t].nebula.nearSteps).toBeGreaterThan(BUDGET[t].nebula.farSteps);
  });
  it('reads each level’s own row, and what it doesn’t know as mid', () => {
    expect(nebulaBudget('ultra')).toBe(BUDGET.ultra.nebula);
    expect(nebulaBudget('high')).toBe(BUDGET.high.nebula);
    expect(nebulaBudget('?')).toBe(BUDGET.mid.nebula);
    expect(nebulaBudget(undefined)).toBe(BUDGET.mid.nebula);
    expect(nebulaBudget('low')).toBe(BUDGET.low.nebula);
  });
  it('gives an Ultra page Ultra’s row, every other page its tier’s as before', () => {
    // (a page's device tier is low, mid or high; Ultra lives in its detail)
    expect(nebulaBudget(nebulaTier({ tier: 'high', detail: 'ultra' }))).toBe(BUDGET.ultra.nebula);
    expect(nebulaBudget(nebulaTier({ tier: 'high', detail: 'high' }))).toBe(BUDGET.high.nebula);
    expect(nebulaBudget(nebulaTier({ tier: 'mid', detail: 'high' }))).toBe(BUDGET.mid.nebula);
    expect(nebulaBudget(nebulaTier({ tier: 'mid', detail: 'mid' }))).toBe(BUDGET.mid.nebula);
    expect(nebulaBudget(nebulaTier({ tier: 'low', detail: 'low' }))).toBe(BUDGET.low.nebula);
    expect(nebulaBudget(nebulaTier({ tier: 'high' }))).toBe(BUDGET.high.nebula);
    expect(BUDGET.ultra.nebula.scale).toBeGreaterThan(BUDGET.high.nebula.scale);
  });
});

describe('at the pace’s steps', () => {
  it('marches an eighth fewer near a step down, half at the softest, never fewer than far', () => {
    const r = BUDGET.high.nebula;
    expect(nebulaAtStep(r, 0)).toBe(r);
    expect(nebulaAtStep(r, NaN)).toBe(r);
    expect(nebulaAtStep(r, 1).nearSteps).toBe(128);
    expect(nebulaAtStep(r, 4).nearSteps).toBe(73);
    expect(nebulaAtStep(BUDGET.low.nebula, 8).nearSteps).toBe(BUDGET.low.nebula.farSteps);
    expect(nebulaAtStep(r, 2)).toMatchObject({ farSteps: r.farSteps, drawn: r.drawn, stars: r.stars });
  });
});
