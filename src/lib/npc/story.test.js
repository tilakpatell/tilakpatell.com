import { describe, expect, it } from 'vitest';
import { peopleOf } from './peoples';
import { COUNTERS, KINDS, counterOf, epithetOf, kindOf, markOf, mayReturn, salient, weightOf } from './story';

const ev = (type, t, data = null) => ({ type, t, data, weight: weightOf({ type, data }) });
const rec = (events, more = {}) => ({ id: 'rime:x', people: 'rime', status: 'alive', tally: { met: 1 }, marks: [], events, ...more });

describe('what matters most of what happened', () => {
  it('orders the kinds as the design’s table does', () => {
    expect(KINDS).toEqual(['maimed', 'downedYou', 'humiliated', 'fled', 'youFled', 'met']);
    const order = [ev('maimed', 1), ev('downedYou', 1), ev('downed', 1, { clean: true }), ev('fled', 1), ev('youFled', 1), ev('met', 1)];
    for (let i = 0; i < order.length - 1; i++) expect(weightOf(order[i])).toBeGreaterThan(weightOf(order[i + 1]));
    // every pair: the weightier one is salient whichever came first
    for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) {
      expect(salient(rec([order[i], { ...order[j], t: 2 }])).kind).toBe(KINDS[i]);
      expect(salient(rec([{ ...order[j], t: 0 }, order[i]])).kind).toBe(KINDS[i]);
    }
  });

  it('opens on the latest of equals, and on nothing for the world’s own dealings', () => {
    expect(salient(rec([ev('fled', 1, { n: 1 }), ev('fled', 5, { n: 2 })])).event.data.n).toBe(2);
    expect(salient(rec([{ type: 'duel', t: 1, by: 'world' }]))).toBe(null);
    expect(salient(rec([]))).toBe(null);
    expect(salient(null)).toBe(null);
    expect(kindOf({ type: 'downed' })).toBe('maimed');
    expect(kindOf({ type: 'shot' })).toBe('met');
    expect(weightOf({ type: 'raid' })).toBe(0);
  });

  it('earns an epithet from its people’s own words, the same each time, and keeps it', () => {
    const r = rec([ev('met', 1), ev('downedYou', 3)]);
    const e = epithetOf(r);
    expect(peopleOf('rime').words.downedYou.map((w) => `the ${w}`)).toContain(e);
    expect(epithetOf(structuredClone(r))).toBe(e);
    expect(epithetOf(rec([ev('met', 1)]))).toBe(null);
    expect(epithetOf({ ...r, epithet: 'the Kept' })).toBe('the Kept');
    expect(epithetOf({ ...r, people: null })).toBe(null);
  });

  it('brings a counter to what beat it, never one it has', () => {
    expect(counterOf(rec([ev('fled', 1, { how: 'outrun' })]))).toBe(COUNTERS.outrun);
    expect(counterOf(rec([ev('downed', 1, { how: 'tail' }), ev('fled', 2, { how: 'range' })]))).toBe(COUNTERS.range);
    expect(counterOf(rec([ev('fled', 1, { how: 'tail' })]), { strengths: ['holdoff'], weakness: 'breaksLeft' })).toBe(null);
    expect(counterOf(rec([ev('met', 1)]))).toBe(null);
    // its weakness is not a trait, so no counter can take it away
    for (const t of Object.values(COUNTERS)) expect(['breaksLeft', 'breaksRight', 'flinches', 'noNebula', 'chasesBait', 'runsFrom']).not.toContain(t);
  });

  it('marks the look by how it was hurt', () => {
    expect(markOf({ type: 'maimed', data: { by: 'blast' } })).toBe('burn');
    expect(markOf({ type: 'downed', data: { by: 'ram' } })).toBe('plate');
    expect(markOf({ type: 'downed' })).toBe('scar');
    expect(markOf({ type: 'met' })).toBe(null);
    expect(markOf(null)).toBe(null);
  });

  it('brings one shot down back once at most, likelier the more you have met', () => {
    const dead = (met, marks = []) => rec([ev('downed', 1, { by: 'blast' })], { status: 'dead', tally: { met }, marks });
    const rate = (met) => {
      let back = 0;
      let s = 1;
      const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 2000; i++) if (mayReturn(dead(met), rand).back) back++;
      return back / 2000;
    };
    expect(rate(5)).toBeGreaterThan(rate(0) + 0.2);
    expect(mayReturn(dead(9), () => 0)).toEqual({ back: true, mark: 'burn' });
    expect(mayReturn(dead(9, ['returned']), () => 0).back).toBe(false);
    expect(mayReturn({ ...dead(9), authored: true }, () => 0).back).toBe(false);
    expect(mayReturn(rec([]), () => 0).back).toBe(false);
  });
});
