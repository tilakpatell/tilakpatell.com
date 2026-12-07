import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { BASES, create } from './plating';

const DT = 1 / 60;
const make = (id, opts) => create(DISHES[id], opts);

function holdTo(st, v) {
  if (st.step === 'dish') st.act('tap', 'food'); // (the dish off the tray and on, first)
  const at = st.step;
  st.act('hold-start');
  while (st.step === at && st.controls().value < v) st.tick(DT);
  if (st.step === at) st.act('hold-end');
}

describe('the plating table', () => {
  it('lays the base, then ladles each side in turn', () => {
    expect(make('idli').steps).toEqual(['base', 'dish', 'side:coconut_chutney', 'side:sambar', 'side:podi_ghee']);
    expect(make('filter_coffee').steps).toEqual(['base', 'dish']);
    expect(make('andhra_meals').steps).toHaveLength(9);
    // the ticket's sides, where it changes them
    expect(make('idli', { sides: ['sambar', 'gongura'] }).steps).toEqual(['base', 'dish', 'side:sambar', 'side:gongura']);
    expect(make('idli', { sides: ['nonsense'] }).steps).toEqual(['base', 'dish']);
  });

  it('offers the three bases and wants the dish’s own', () => {
    const st = make('andhra_meals');
    expect(st.controls()).toMatchObject({ type: 'choose', options: BASES });
    expect(st.ideal()).toEqual({ taps: ['leaf'] });
    expect(make('biryani').ideal()).toEqual({ taps: ['plate'] });
    expect(make('irani_chai').ideal()).toEqual({ taps: ['tumbler'] });
  });

  it('scores a careful plate 90 or more', () => {
    const st = make('masala_dosa');
    st.act('tap', 'plate');
    st.act('tap', 'food');
    expect(st.controls()).toMatchObject({ type: 'hold', label: 'Hold to ladle the coconut chutney' });
    const [lo, hi] = st.controls().target;
    holdTo(st, (lo + hi) / 2);
    holdTo(st, (lo + hi) / 2);
    expect(st.done).toBe(true);
    expect(st.score().total).toBeGreaterThanOrEqual(90);
  });

  it('scores the wrong base, sides slopped over, 50 or less', () => {
    const st = make('medu_vada');
    st.act('tap', 'leaf');
    holdTo(st, 1);
    holdTo(st, 1);
    const s = st.score();
    expect(s.total).toBeLessThanOrEqual(50);
    expect(s.notes).toEqual(['Wrong plate', 'Too much coconut chutney', 'Too much sambar']);
  });

  it('puts the dish on from the pass, after the base and before the sides', () => {
    const st = make('masala_dosa');
    st.act('tap', 'plate');
    expect(st.controls()).toMatchObject({ type: 'choose', options: [{ id: 'food' }] });
    expect(st.ideal()).toEqual({ taps: ['food'] });
    st.act('tap', 'food');
    expect(st.step).toBe('side:coconut_chutney');
  });

  it('draws the base and what each katori holds', () => {
    const st = make('poori');
    expect(st.view()).toEqual({ base: null, food: null, sides: { aloo_curry: 0 }, active: null, pouring: false });
    st.act('tap', 'plate');
    expect(st.view()).toMatchObject({ base: 'plate', food: null, active: null });
    st.act('tap', 'food');
    expect(st.view()).toMatchObject({ base: 'plate', food: 'poori', active: 'aloo_curry' });
    st.act('hold-start');
    st.tick(1);
    expect(st.view().sides.aloo_curry).toBeCloseTo(0.6);
    expect(st.view().pouring).toBe(true); // (the ladle tips while it's held)
    st.tick(0.7);
    st.act('hold-end');
    expect(st.view()).toMatchObject({ active: null, pouring: false, sides: { aloo_curry: expect.closeTo(1.02, 1) } });
    expect(st.score().total).toBe(100);
  });
});
