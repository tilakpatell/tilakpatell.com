import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { GOLDEN, autoplay, bandNote, bandScore, rng, shuffle, station, tone } from './kit';
import { chooseStep, holdStep } from './steps';

const DT = 1 / 60;

describe('the kit', () => {
  it('gives full marks in the band and falls off harder past it than short of it', () => {
    expect(bandScore(0.7, [0.6, 0.8])).toBe(1);
    expect(bandScore(0.6, [0.6, 0.8])).toBe(1);
    expect(bandScore(0.5, [0.6, 0.8])).toBeCloseTo(0.75);
    expect(bandScore(0.9, [0.6, 0.8])).toBeCloseTo(0.6);
    expect(bandScore(0, [0.6, 0.8])).toBe(0);
    expect(bandScore(5, [0.6, 0.8])).toBe(0);
    expect(bandNote(0.5, [0.6, 0.8], 'short', 'long')).toBe('short');
    expect(bandNote(0.95, [0.6, 0.8], 'short', 'long')).toBe('long');
    expect(bandNote(0.7, [0.6, 0.8], 'short', 'long')).toBeNull();
  });

  it('names the browning from raw to burnt, golden in [0.5, 0.7]', () => {
    expect([0, 0.3, 0.5, 0.6, 0.7, 0.8, 0.9].map(tone)).toEqual(['raw', 'pale', 'golden', 'golden', 'golden', 'crisp', 'burnt']);
    expect(GOLDEN).toEqual([0.5, 0.7]);
  });

  it('draws the same numbers for a seed, and shuffles without losing any', () => {
    const a = rng(9);
    const b = rng(9);
    const xs = Array.from({ length: 50 }, () => a());
    expect(Array.from({ length: 50 }, () => b())).toEqual(xs);
    for (const x of xs) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
    expect(rng(0)()).toBe(rng(0)());
    const list = [1, 2, 3, 4, 5, 6, 7, 8];
    const mixed = shuffle(rng(3), list);
    expect([...mixed].sort()).toEqual(list);
    expect(mixed).not.toEqual(list);
    expect(list).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe('the runner', () => {
  const two = () => {
    const state = { amount: 0, picked: null };
    const steps = [
      holdStep({ id: 'fill', label: 'Hold to fill', rate: 0.5, target: [0.6, 0.8], get: (s) => s.amount, set: (s, k, v) => (s.amount = v), weight: 3 }),
      chooseStep({
        id: 'pick',
        label: 'Pick one',
        options: [
          { id: 'a', label: 'A' },
          { id: 'b', label: 'B' },
        ],
        want: 'a',
        set: (s, v) => (s.picked = v),
        weight: 1,
      }),
    ];
    return station({ kind: 'test', dish: DISHES.idli, steps, state, view: (s) => ({ ...s }) });
  };

  it('runs its steps in order and weighs their parts', () => {
    const st = two();
    expect(st).toMatchObject({ kind: 'test', dish: 'idli', steps: ['fill', 'pick'], step: 'fill', done: false });
    st.act('hold-start');
    st.tick(1.4);
    st.act('hold-end');
    expect(st.step).toBe('pick');
    st.act('tap', 'b');
    expect(st.done).toBe(true);
    expect(st.step).toBe('done');
    expect(st.score()).toEqual({ total: 75, parts: { fill: 100, pick: 0 }, notes: ['Wrong choice'] });
  });

  it('takes nothing once done, and a fresh view each time', () => {
    const st = two();
    const v = st.view();
    v.amount = 9;
    expect(st.view().amount).toBe(0);
    st.act('next');
    st.act('next');
    expect(st.act('tap', 'a')).toBe(false);
    st.tick(5);
    expect(st.controls()).toEqual({ type: 'wait', label: 'Ready', value: 1, done: true });
    expect(st.ideal()).toEqual({});
  });

  it('plays itself through for a cook, slower with a gap between taps', () => {
    const play = (tapGap) => {
      const st = two();
      const cook = autoplay(st, { tapGap });
      let t = 0;
      while (!st.done && t < 20) {
        cook.tick(DT);
        t += DT;
      }
      return { t, total: st.score().total };
    };
    expect(play(0).total).toBe(100);
    expect(play(1).total).toBe(100);
    expect(play(1).t).toBeGreaterThan(play(0).t);
  });
});
