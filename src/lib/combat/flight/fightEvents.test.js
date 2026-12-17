import { describe, expect, it } from 'vitest';
import { EVENTS as CAPITAL } from '../../capital/events';
import { COMMON, EVENTS, event, missing } from './fightEvents';

const SEVEN = ['struck', 'system-hurt', 'system-out', 'system-back', 'part-lost', 'ship-lost', 'hit', 'kill', 'blast'];

describe('the fight’s events for the screen', () => {
  it('has the seven the combat UX lane asked for (a system’s three states as three types), with the fields agreed', () => {
    expect(Object.keys(EVENTS).sort()).toEqual([...SEVEN].sort());
    expect(EVENTS.struck.fields).toEqual(['from', 'shield', 'system', 'part', 'kind']);
    expect(EVENTS['system-hurt'].fields).toEqual(['system', 'left']);
    expect(EVENTS['part-lost'].fields).toEqual(['part', 'system']);
    expect(EVENTS['ship-lost'].fields).toEqual(['ship', 'how', 'velocity', 'q', 'spin', 'metres', 'again']);
    expect(EVENTS.hit.fields).toEqual(['foe', 'part', 'shield', 'weak']);
    expect(EVENTS.kill.fields).toEqual(['foe', 'kind', 'metres', 'mass']);
    expect(EVENTS.blast.fields).toEqual(['metres']);
    expect(COMMON).toEqual(['type', 't', 'at', 'by', 'to', 'weight']);
  });

  it('keeps every name the capital fight already gives (#3330), so one table reads both', () => {
    for (const type of SEVEN) if (CAPITAL[type]) expect(Object.hasOwn(EVENTS, type), type).toBe(true);
    expect(SEVEN.filter((t) => CAPITAL[t]).sort()).toEqual(['hit', 'kill', 'ship-lost', 'struck', 'system-back', 'system-out']);
  });

  it('makes every event whole, its weight from 0 to 1, and refuses a type it does not know', () => {
    const all = [
      event('struck', { from: [0, 0, 1], shield: false, system: 'engines', part: 'engine-port', kind: 'laser', damage: 3, hull: 12 }, 4),
      event('system-hurt', { system: 'engines', left: 0.4 }, 4),
      event('system-out', { system: 'shields', left: 0 }, 4),
      event('system-back', { system: 'shields', left: 0.3 }, 4),
      event('part-lost', { part: 'wing-port', system: 'wings', mass: 0.2 }, 4),
      event('ship-lost', { how: 'split', velocity: [0, 0, 10], q: [0, 0, 0, 1], spin: [0, 1, 0], metres: 13.4, again: 3 }, 4),
      event('hit', { foe: 7, part: 'wing-port', shield: false, weak: true, damage: 2, hull: 8 }, 4),
      event('kill', { foe: 7, kind: 'tie', metres: 7.24, mass: 3145 }, 4),
      event('blast', { at: [10, 0, 0], metres: 12, near: [0, 0, 0] }, 4),
    ];
    for (const e of all) {
      expect(missing(e), e.type).toEqual([]);
      expect(e.t).toBe(4);
      expect(e.weight, e.type).toBeGreaterThanOrEqual(0);
      expect(e.weight, e.type).toBeLessThanOrEqual(1);
    }
    expect(() => event('nonsense', {})).toThrow();
    expect(missing({ type: 'hit' })).toEqual(expect.arrayContaining(['foe', 'part', 'shield', 'weak']));
    expect(missing({})).toEqual(['type']);
  });

  it('says who did it and to whom: a hit on you is to the flown ship, yours on a foe is to that foe', () => {
    expect(event('struck', { from: [1, 0, 0], damage: 1, hull: 10 })).toMatchObject({ by: 'foe', to: 'flown' });
    expect(event('struck', { from: [1, 0, 0], by: 12, damage: 1, hull: 10 }).by).toBe(12);
    expect(event('hit', { foe: 9, damage: 1, hull: 4 })).toMatchObject({ by: 'flown', to: 9 });
    expect(event('kill', { foe: 9, kind: 'tie', metres: 7.24 })).toMatchObject({ by: 'flown', to: 9 });
    expect(event('ship-lost', { how: 'burn' })).toMatchObject({ ship: 'flown', to: 'flown' });
  });

  it('weighs a blow by its share of the hull, halved on a shield; a lost ship is all of it', () => {
    const w = (f) => event('struck', { from: [0, 0, 1], damage: 1, hull: 10, ...f }).weight;
    expect(w({ damage: 10 })).toBe(1);
    expect(w({ damage: 5 })).toBeGreaterThan(w({ damage: 1 }));
    expect(w({ damage: 5, shield: true })).toBeCloseTo(w({ damage: 5 }) / 2, 9);
    expect(event('ship-lost', { how: 'burn' }).weight).toBe(1);
    expect(event('hit', { foe: 1, damage: 1, hull: 4, weak: true }).weight).toBeGreaterThan(event('hit', { foe: 1, damage: 1, hull: 4 }).weight);
  });

  it('weighs a system by how much it has left, a kill by its size, a blast by how near it is', () => {
    expect(event('system-hurt', { system: 'engines', left: 0.2 }).weight).toBeGreaterThan(event('system-hurt', { system: 'engines', left: 0.8 }).weight);
    expect(event('kill', { foe: 1, kind: 'transport', metres: 90 }).weight).toBeGreaterThan(event('kill', { foe: 1, kind: 'tie', metres: 7.24 }).weight);
    const blast = (d) => event('blast', { at: [d, 0, 0], metres: 10, near: [0, 0, 0] }).weight;
    expect(blast(5)).toBeGreaterThan(blast(200));
    expect(blast(0)).toBe(1);
    expect(event('blast', { at: [5, 0, 0], metres: 10 }).weight).toBeGreaterThan(0);
  });
});
