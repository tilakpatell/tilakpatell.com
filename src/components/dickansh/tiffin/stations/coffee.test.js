import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { create } from './coffee';

const DT = 1 / 60;
const make = (id, opts) => create(DISHES[id], opts);

function holdTo(st, v) {
  const at = st.step;
  st.act('hold-start');
  while (st.step === at && st.controls().value < v) st.tick(DT);
  if (st.step === at) st.act('hold-end');
}
// `n` pulls, each on the beat (or `off` it by that much of a beat)
function pull(st, n, off = 0) {
  for (let k = 0; k < n && st.step === 'pour'; k++) {
    // (on to the next beat, then that far past it)
    const { phase } = st.controls().beat;
    st.tick(((1 - phase) % 1) * st.controls().beat.every + off * st.controls().beat.every + 1e-6);
    st.act('tap', 'pull');
    st.tick(0.05);
  }
}

describe('the coffee counter', () => {
  it('pours the decoction and the milk, sweetens it and pulls it', () => {
    const st = make('filter_coffee');
    expect(st.steps).toEqual(['decoction', 'milk', 'sugar', 'pour']);
    expect(st.controls()).toMatchObject({ type: 'hold', label: 'Hold to pour the decoction', target: [0.65, 0.8] });
    expect(make('irani_chai').controls().label).toBe('Hold to pour the tea');
  });

  it('scores a careful coffee 90 or more', () => {
    const st = make('filter_coffee');
    holdTo(st, 0.72);
    expect(st.controls().label).toBe('Hold to pour the hot milk');
    holdTo(st, 0.72);
    expect(st.controls()).toMatchObject({ type: 'tap', hint: '1 spoon', options: [{ id: 'spoon', label: 'A spoon of sugar' }] });
    st.act('tap', 'spoon');
    st.act('next');
    expect(st.controls()).toMatchObject({ type: 'beat', target: [0.6, 0.8], next: 'Serve', beat: { every: 0.9 } });
    pull(st, 3);
    st.act('next');
    expect(st.done).toBe(true);
    expect(st.score().total).toBeGreaterThanOrEqual(90);
  });

  it('scores a strong, milky, oversweet, spilt chai 50 or less', () => {
    const st = make('irani_chai');
    holdTo(st, 1);
    holdTo(st, 1);
    for (let i = 0; i < 5; i++) st.act('tap', 'spoon');
    st.act('next');
    pull(st, 6);
    expect(st.done).toBe(true);
    const s = st.score();
    expect(s.total).toBeLessThanOrEqual(50);
    expect(s.notes).toEqual(['Too strong', 'Too milky', 'Too sweet', 'Spilt']);
  });

  it('takes two spoons for a chai, one for a coffee, or what the guest asks', () => {
    expect(make('irani_chai').ideal().at).toBeCloseTo(0.725);
    const sugar = (id, opts) => {
      const st = make(id, opts);
      holdTo(st, 0.72);
      holdTo(st, 0.72);
      return st.ideal().taps.length;
    };
    expect(sugar('filter_coffee')).toBe(1);
    expect(sugar('irani_chai')).toBe(2);
    expect(sugar('filter_coffee', { sugar: 0 })).toBe(0);
    expect(sugar('filter_coffee', { sugar: 3 })).toBe(3);
  });

  it('draws the tumbler filling, the sugar and the froth rising with each pull', () => {
    const st = make('filter_coffee');
    expect(st.view()).toEqual({ drink: 'filter_coffee', decoction: 0, milk: 0, sugar: 0, froth: 0, poured: 0 });
    holdTo(st, 0.72);
    expect(st.view().decoction).toBeGreaterThan(0.7);
    holdTo(st, 0.72);
    expect(st.view().milk).toBeGreaterThan(0.7);
    st.act('tap', 'spoon');
    st.act('tap', 'spoon');
    expect(st.view().sugar).toBe(2);
    st.act('next');
    pull(st, 1);
    expect(st.view().poured).toBe(1);
    expect(st.view().froth).toBeCloseTo(0.25);
    pull(st, 1);
    expect(st.view().froth).toBeCloseTo(0.5);
  });

  it('pulls on the beat: one off it hardly froths, and splashes', () => {
    const at = (off) => {
      const st = make('filter_coffee');
      holdTo(st, 0.72);
      holdTo(st, 0.72);
      st.act('tap', 'spoon');
      st.act('next');
      pull(st, 1, off);
      return { froth: st.view().froth, misses: st.controls().beat.misses, hits: st.controls().beat.hits };
    };
    expect(at(0)).toEqual({ froth: 0.25, misses: 0, hits: 1 });
    expect(at(0.08)).toMatchObject({ hits: 1 });
    expect(at(0.4).froth).toBeCloseTo(0.25 / 3);
    expect(at(0.4).misses).toBe(1);
    const sloppy = make('filter_coffee');
    holdTo(sloppy, 0.72);
    holdTo(sloppy, 0.72);
    sloppy.act('tap', 'spoon');
    sloppy.act('next');
    pull(sloppy, 9, 0.4);
    sloppy.act('next');
    expect(sloppy.score().notes).toContain('Off the beat');
    expect(sloppy.score().parts.pour).toBeLessThan(70);
  });

  it('serves a flat one if it isn’t pulled', () => {
    const st = make('filter_coffee');
    holdTo(st, 0.72);
    holdTo(st, 0.72);
    st.act('tap', 'spoon');
    st.act('next');
    st.act('next');
    expect(st.done).toBe(true);
    expect(st.score().notes).toEqual(['Flat']);
    expect(st.score().parts.pour).toBe(0);
  });
});
