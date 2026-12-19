import { describe, expect, it } from 'vitest';
import { COMMON, EVENTS, missing, shape } from './events';

// The table is only ever added to: every name here stays in it for good. A new type is added to this
// list in the pull request that gives it; none is ever taken out.
const NAMES = ['hit', 'kill', 'spent', 'part', 'struck', 'fighter-hit', 'section-break', 'phase', 'system-out', 'system-back', 'ship-lost', 'fight-end', 'attack-begin', 'attack-end', 'launch'];

describe('the events table', () => {
  it('holds every type it ever held', () => {
    for (const n of NAMES) expect(Object.hasOwn(EVENTS, n), n).toBe(true);
  });

  it('fills the common fields once, from each type’s own rule, and keeps what an event already says', () => {
    const e = shape({ type: 'struck', at: [1, 2, 3], system: 'engines', local: [0, 0, 0], kind: 'heavy', shield: false, normal: [0, 1, 0], part: 'engines' }, 4);
    expect(e).toMatchObject({ t: 4, by: 'foe', to: 'flown', weight: 1 });
    expect(missing(e)).toEqual([]);
    expect(shape({ type: 'hit', at: [0, 0, 0], kind: 'defence', foe: { id: 'x', small: true }, shield: false, by: 'friend' }, 0).by).toBe('friend');
    const phase = shape({ type: 'phase', t: 2, from: 'quiet', to: 'approach' }, 9);
    expect(phase).toMatchObject({ t: 2, to: 'approach', by: 'engagement', at: null });
  });

  it('gives every weight between 0 and 1', () => {
    const samples = [
      { type: 'hit', kind: 'heavy', foe: { id: 'a' }, shield: false },
      { type: 'kill', kind: 'heavy', foe: { id: 'a', metres: 1600 } },
      { type: 'kill', kind: 'defence', foe: { id: 'f', small: true } },
      { type: 'fighter-hit', kind: 'heavy', damage: 40, from: [0, 0, 0] },
      { type: 'ship-lost', ship: 'flown', side: 'ours', kind: 'destroyer', metres: 1600, mass: 1, sections: [], velocity: [0, 0, 0] },
      { type: 'attack-begin', attack: 'broadside', target: 'a', ends: 3 },
    ];
    for (const e of samples) {
      const w = shape({ ...e }, 0).weight;
      expect(w, e.type).toBeGreaterThanOrEqual(0);
      expect(w, e.type).toBeLessThanOrEqual(1);
    }
  });

  it('says what an event lacks', () => {
    expect(missing({ type: 'nope' })).toEqual(['type']);
    expect(missing({ type: 'fight-end', t: 0, at: null, by: 'x', to: 'flown', weight: 1, how: 'won' })).toEqual(['why', 'ship', 'seed']);
    expect(COMMON).toEqual(['type', 't', 'at', 'by', 'to', 'weight']);
  });
});

describe('the events’ second step: what the destruction lane draws a break from (#3001, 7800149028)', () => {
  it('holds hit and struck to a normal and a part, and every other type to a seed', () => {
    for (const t of ['hit', 'struck']) {
      expect(EVENTS[t].fields).toEqual(expect.arrayContaining(['normal', 'part']));
      expect(EVENTS[t].fields).not.toContain('seed');
    }
    for (const t of Object.keys(EVENTS).filter((x) => x !== 'hit' && x !== 'struck')) expect(EVENTS[t].fields, t).toContain('seed');
    expect(EVENTS.kill.fields).toEqual(expect.arrayContaining(['velocity', 'q', 'spin', 'from']));
    expect(EVENTS['section-break'].fields).toEqual(expect.arrayContaining(['ship', 'velocity', 'q', 'spin', 'from', 'guns']));
    expect(EVENTS['ship-lost'].fields).toEqual(expect.arrayContaining(['q', 'spin', 'gone', 'how']));
  });

  it('fills a seed from the engagement’s own, never on a hit or a strike', () => {
    expect(shape({ type: 'phase', from: 'quiet', to: 'approach' }, 0, { seed: 42 }).seed).toBe(42);
    expect('seed' in shape({ type: 'hit', at: [0, 0, 0], kind: 'heavy', foe: { id: 'a' }, shield: false, normal: [0, 1, 0], part: null }, 0, { seed: 42 })).toBe(false);
  });

  it('gives an attitude as a unit quaternion, level and bow −z at yaw 0 and pitch 0', async () => {
    const { attitude } = await import('./events');
    expect(attitude({ yaw: 0, pitch: 0 })).toEqual([0, 0, 0, 1]);
    const q = attitude({ yaw: Math.PI / 2, pitch: 0.3 });
    expect(Math.hypot(...q)).toBeCloseTo(1, 9);
  });
});
