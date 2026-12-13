import { describe, expect, it } from 'vitest';
import { NO_PERKS, PERK_BOUNDS, perksOf, perkKey } from '../../adventure/perks';
import { newPower, stepPower } from './power';
import { newFind, stepFind } from './find';
import { newSequence, stepSequence } from './sequence';
import { newDeal, stepDeal } from './deal';
import { newFreeze, stepFreeze } from './freeze';
import { TUNING as CLIMB, newClimb, stepClimb } from './climb';
import { TUNING as RHYTHM, newRhythm, stepRhythm } from './rhythm';

// every perk owned, and none (../../adventure/perks.js)
const ALL = perksOf((k) => k.startsWith('rm:perk:'));
const NONE = perksOf(() => false);
const ITEMS = ['a', 'b', 'c'];
const ledges = [{ id: 't1', kind: 'box', x: 0, z: 0, w: 2, d: 2, turn: 0, top: 1 }];
const make = {
  power: (perks) => newPower({ need: 2, charge: 10, perks }),
  find: (perks) => newFind({ items: ITEMS, ours: 'b', s: 30, cost: 5, perks }),
  sequence: (perks) => newSequence({ items: ITEMS, order: ITEMS, s: 30, perks }),
  deal: (perks) => newDeal({ items: ITEMS, bad: ['a'], need: 1, looks: 0, perks }),
  freeze: (perks) => newFreeze({ perks }),
  climb: (perks) => newClimb({ ledges, stairs: [{ id: 's', steps: ['t1'] }], top: null, picks: ['p'], perks }),
  rhythm: (perks) => newRhythm({ perks }),
};

describe('the place games with no perks', () => {
  it('start exactly as they always have, with none given, none owned or NO_PERKS', () => {
    expect(NONE).toEqual(NO_PERKS);
    for (const [k, f] of Object.entries(make)) {
      expect(f(undefined), k).toEqual(f(null));
      expect(f(NONE), k).toEqual(f(null));
      expect(f(NO_PERKS), k).toEqual(f(null));
    }
    // (and their numbers are the old ones)
    expect(make.power(null)).toMatchObject({ charge: 10, max: 10 });
    expect(make.find(null)).toMatchObject({ left: 30, len: 30 });
    expect(make.sequence(null)).toMatchObject({ left: 30, len: 30 });
    for (const k of ['deal', 'freeze', 'climb']) expect(make[k](null).spare, k).toBeUndefined();
    expect(make.rhythm(null).good).toBeUndefined();
  });

  it('lose as they always have: a cursed take, a move while they look, a bite', () => {
    let d = stepDeal(make.deal(NONE), { use: 'a' });
    d = stepDeal(d, { use: 'a' });
    expect(d.phase).toBe('lost');
    let f = stepFreeze(make.freeze(NONE), { moving: true }, 0.01);
    while (f.eyes !== 'look') f = stepFreeze(f, { moving: false }, 0.1);
    expect(stepFreeze(f, { moving: true }, 0.01).phase).toBe('lost');
    let c = stepClimb(make.climb(NONE), { morty: { x: 0, z: 0, y: 1, air: false } }, 0.05);
    for (let i = 0; i < 200 && c.phase === 'run'; i++) c = stepClimb(c, { morty: { x: 0, z: 0, y: 1, air: false } }, 0.05);
    expect(c.phase).toBe('lost');
  });
});

describe('the place games with every perk owned', () => {
  it('run a clock longer by the syrup, held to its bound', () => {
    expect(make.power(ALL)).toMatchObject({ charge: 10 * PERK_BOUNDS.clock, max: 10 * PERK_BOUNDS.clock });
    expect(make.find(ALL).len).toBeCloseTo(30 * PERK_BOUNDS.clock);
    expect(make.sequence(ALL).len).toBeCloseTo(30 * PERK_BOUNDS.clock);
    // (and the charge drains as it always did, only from more)
    const p = stepPower(stepPower(make.power(ALL), { take: true }), {}, 0.1);
    expect(p.charge).toBeCloseTo(10 * PERK_BOUNDS.clock - 0.1);
    const s = stepSequence(make.sequence(ALL), { use: 'a' }, 0);
    expect(s.phase).toBe('run');
    expect(stepFind(make.find(ALL), { use: 'a' }, 0).phase).toBe('run');
  });

  it('forgive a cursed take a heart, put back and known cursed, then lose as ever', () => {
    let d = make.deal(ALL);
    expect(d.spare).toBe(PERK_BOUNDS.hearts);
    for (let i = 0; i < PERK_BOUNDS.hearts; i++) {
      d = stepDeal(d, { use: 'a' }); // (a look: blind, no looks)
      d = stepDeal(d, { use: 'a' });
      if (i === 0) expect(d.events).toEqual([{ type: 'spared', id: 'a' }]);
      expect(d.phase).not.toBe('lost');
      d = { ...d, seen: {} }; // (chanced again blind)
    }
    expect(d.spare).toBe(0);
    d = stepDeal(stepDeal(d, { use: 'a' }), { use: 'a' });
    expect(d.phase).toBe('lost');
  });

  it('forgive a move while they look a heart: they turn their backs again', () => {
    let f = stepFreeze(make.freeze(ALL), { moving: true }, 0.01);
    while (f.eyes !== 'look') f = stepFreeze(f, { moving: false }, 0.1);
    f = stepFreeze(f, { moving: true }, 0.01);
    expect(f).toMatchObject({ phase: 'run', eyes: 'away', spare: PERK_BOUNDS.hearts - 1 });
    expect(f.events).toEqual([{ type: 'spared' }]);
  });

  it('forgive a bite a heart, and the whole of that bite, not a frame of it', () => {
    const on = { morty: { x: 0, z: 0, y: 1, air: false } };
    let c = stepClimb(make.climb(ALL), on, 0.05);
    let spared = 0;
    // (three whole beats on the tread: three bites, each spared once)
    const beat = CLIMB.still + CLIMB.shiver + CLIMB.bite;
    for (let t = 0; t < 3 * beat - 0.1; t += 0.05) {
      c = stepClimb(c, on, 0.05);
      spared += c.events.filter((e) => e.type === 'spared').length;
    }
    expect(c.phase).toBe('run');
    expect(spared).toBe(3);
    expect(c.spare).toBe(0);
  });

  it('widen every beat’s window by the fork, great and good alike', () => {
    const r = make.rhythm(ALL);
    expect(r.good).toBeCloseTo(RHYTHM.good * PERK_BOUNDS.window);
    expect(r.great).toBeCloseTo(RHYTHM.great * PERK_BOUNDS.window);
    // (a press just past the old window lands with the fork, and misses without)
    const n = r.notes[0];
    const late = (g) => stepRhythm({ ...g, t: n.t + RHYTHM.good + 0.01 }, { hit: n.lane }, 0);
    expect(['great', 'good']).toContain(late(r).notes[0].hit);
    expect(['great', 'good']).not.toContain(late(make.rhythm(NONE)).notes[0].hit);
  });

  it('reads only the wallet’s own perk keys', () => {
    expect(perksOf((k) => k === perkKey('syrup')).clock).toBe(PERK_BOUNDS.clock);
  });
});
