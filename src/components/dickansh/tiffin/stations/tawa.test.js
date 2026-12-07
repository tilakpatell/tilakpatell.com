import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { create } from './tawa';

const DT = 1 / 60;
const make = (id) => create(DISHES[id]);

// a hand at the tawa, a step at a time
function holdTo(st, v) {
  const at = st.step;
  st.act('hold-start');
  while (st.step === at && st.controls().value < v) st.tick(DT);
  if (st.step === at) st.act('hold-end');
}
const circle = (st, turns) => {
  for (let i = 0; i < Math.ceil(turns * 20) + 1; i++) st.act('circle', Math.PI / 10);
};
// the moment (oil the edge, turn it) at `when` on its meter: its window's middle, or never
function momentAt(st, when = 'mid') {
  const at = st.step;
  while (st.step === at) {
    const m = st.controls().moment;
    const w = when === 'mid' ? (m.window[0] + m.window[1]) / 2 : when;
    if (w != null && st.controls().value >= w) {
      st.act('tap', m.id);
      break;
    }
    st.tick(DT);
  }
}
// the final cook, on its own: taken off at `v` on its meter
function cookTo(st, v) {
  const at = st.step;
  while (st.step === at && st.controls().value < v) st.tick(DT);
  if (st.step === at) st.act('next');
}
// circling at `rate` turns a second, the frames ticking by
function circleAt(st, rate, secs) {
  const at = st.step;
  for (let t = 0; t < secs && st.step === at; t += DT) {
    st.act('circle', rate * Math.PI * 2 * DT);
    st.tick(DT);
  }
}
const tapAll = (st, ids) => ids.forEach((id) => st.act('tap', id));

describe('the tawa', () => {
  it('pours, spreads, oils, tops and folds a dosa, then it crisps on its own', () => {
    expect(make('plain_dosa').steps).toEqual(['pour', 'spread', 'oil', 'toppings', 'fold', 'cook']);
    expect(make('ghee_karam_dosa').steps).toEqual(['pour', 'spread', 'oil', 'toppings', 'fold', 'cook']);
    // an uttapam's toppings go on the wet batter, it's turned, and it isn't folded
    expect(make('onion_uttapam').steps).toEqual(['pour', 'spread', 'toppings', 'flip', 'cook']);
  });

  it('scores a careful masala dosa 90 or more, step by step', () => {
    const st = make('masala_dosa');
    expect(st.controls()).toMatchObject({ type: 'hold', label: 'Hold to pour the batter', target: [0.65, 0.8] });
    holdTo(st, 0.72);
    expect(st.step).toBe('spread');
    expect(st.controls().type).toBe('circle');
    circle(st, 3);
    expect(st.step).toBe('oil');
    expect(st.controls()).toMatchObject({ type: 'wait', moment: { id: 'oil', done: false } });
    momentAt(st);
    expect(st.step).toBe('toppings');
    expect(st.controls().type).toBe('tap');
    tapAll(st, ['masala', 'ghee']);
    expect(st.controls().picked).toEqual(['masala', 'ghee']);
    st.act('next');
    expect(st.controls()).toMatchObject({ type: 'choose' });
    st.act('tap', 'half');
    expect(st.step).toBe('cook');
    expect(st.controls()).toMatchObject({ type: 'wait', finish: true, next: 'To the tray' });
    cookTo(st, 0.6);
    expect(st.done).toBe(true);
    const s = st.score();
    expect(s.total).toBeGreaterThanOrEqual(90);
    expect(s.notes).toEqual(['Perfect']);
  });

  it('scores an overpoured, unoiled, wrongly topped and folded, burnt dosa 50 or less', () => {
    const st = make('podi_dosa');
    holdTo(st, 1);
    circle(st, 3);
    momentAt(st, null);
    tapAll(st, ['cheese', 'karam']);
    st.act('next');
    st.act('tap', 'roll');
    cookTo(st, 1);
    const s = st.score();
    expect(st.done).toBe(true);
    expect(s.total).toBeLessThanOrEqual(50);
    expect(s.notes).toEqual(expect.arrayContaining(['Too much batter', 'Edge not oiled', 'Burnt', 'Wrong topping', 'Wrong fold']));
  });

  it('spreads evenly at a steady pace; too fast tears it, too slow leaves it thick', () => {
    const run = (rate) => {
      const st = make('plain_dosa');
      holdTo(st, 0.72);
      circleAt(st, rate, 30);
      expect(st.step).toBe('oil');
      return st.score();
    };
    expect(run(1).parts.spread).toBe(100);
    expect(run(4).parts.spread).toBeLessThanOrEqual(60);
    expect(run(4).notes).toContain('Torn: spread it slower');
    expect(run(0.25).notes).toContain('Thick: spread it quicker');
  });

  it('oils a dosa’s edge as it lifts: in time is worth the most, too soon or never costs', () => {
    const at = (moment) => {
      const st = make('plain_dosa');
      holdTo(st, 0.72);
      circle(st, 3);
      expect(st.controls().moment).toMatchObject({ id: 'oil', done: false });
      momentAt(st, moment);
      expect(st.step).toBe('toppings');
      return { oil: st.score().parts.oil, notes: st.score().notes, oiled: st.view().oiled };
    };
    expect(at('mid')).toMatchObject({ oil: 100, oiled: true });
    expect(at(0.05)).toMatchObject({ oil: 40, oiled: true, notes: expect.arrayContaining(['Oiled too soon']) });
    expect(at(null)).toMatchObject({ oil: 0, oiled: false, notes: expect.arrayContaining(['Edge not oiled']) });
  });

  it('crisps on its own once folded, golden in about half a minute, and burns if it’s left', () => {
    const fold = () => {
      const st = make('plain_dosa');
      holdTo(st, 0.72);
      circle(st, 3);
      momentAt(st);
      st.act('next');
      st.act('tap', 'roll');
      expect(st.step).toBe('cook');
      return st;
    };
    const t = (st, secs) => {
      for (let i = 0; i < secs * 60; i++) st.tick(DT);
    };
    const golden = fold();
    const b0 = golden.view().brown;
    t(golden, 15);
    expect(golden.view().brown).toBeGreaterThan(b0);
    expect(golden.controls().ready).toBe(false);
    t(golden, 15);
    expect(golden.controls()).toMatchObject({ ready: true, burning: false });
    expect(golden.view().brown).toBeGreaterThanOrEqual(0.5);
    expect(golden.view().brown).toBeLessThanOrEqual(0.7);
    golden.act('next');
    expect(golden.score().parts.cook).toBe(100);

    const pale = fold();
    t(pale, 10);
    pale.act('next');
    expect(pale.score().parts.cook).toBeLessThan(60);
    expect(pale.score().notes).toContain('Pale');

    // left alone it goes black, and waits to be taken off
    const left = fold();
    t(left, 80);
    expect(left.view().brown).toBe(1);
    expect(left.step).toBe('cook');
    expect(left.controls().burning).toBe(true);
    left.act('next');
    expect(left.score().parts.cook).toBe(0);
    expect(left.score().notes).toContain('Burnt');
  });

  it('marks missing toppings down, and lets a plain dosa take ghee or not', () => {
    const missing = make('mla_pesarattu');
    holdTo(missing, 0.72);
    circle(missing, 3);
    momentAt(missing);
    missing.act('tap', 'onion');
    missing.act('next');
    expect(missing.score().parts.toppings).toBe(33);
    expect(missing.score().notes).toContain('Missed a topping');

    for (const extra of [[], ['ghee']]) {
      const plain = make('plain_dosa');
      holdTo(plain, 0.72);
      circle(plain, 3);
      momentAt(plain);
      tapAll(plain, extra);
      plain.act('next');
      expect(plain.score().parts.toppings).toBe(100);
    }
  });

  it('takes a topping back off when tapped again', () => {
    const st = make('ghee_karam_dosa');
    holdTo(st, 0.72);
    circle(st, 3);
    momentAt(st);
    tapAll(st, ['ghee', 'cheese', 'karam', 'cheese']);
    expect(st.controls().picked).toEqual(['ghee', 'karam']);
    expect(st.ideal()).toEqual({ taps: [] });
  });

  it('draws the batter, its spread, the browning, the fillings and the fold', () => {
    const st = make('mla_pesarattu');
    expect(st.view()).toMatchObject({ mix: 'pesara', batter: 0, radius: 0, brown: 0, flipped: false, toppings: [], filling: null, folded: null });
    st.act('hold-start');
    st.tick(1);
    expect(st.view().batter).toBeCloseTo(0.35);
    expect(st.holding).toBe(true);
    st.tick(1);
    st.act('hold-end');
    const r0 = st.view().radius;
    expect(r0).toBeGreaterThan(0);
    circle(st, 3);
    expect(st.view().spread).toBe(1);
    expect(st.view().radius).toBeGreaterThan(r0 * 2);
    expect(st.view().radius).toBeLessThan(0.2);
    momentAt(st);
    expect(st.view().brown).toBeGreaterThan(0.3);
    tapAll(st, ['upma', 'onion', 'chilli']);
    expect(st.view().filling).toBe('upma');
    expect(st.view().toppings).toEqual(['onion', 'chilli']);
    st.act('next');
    st.act('tap', 'half');
    expect(st.view().folded).toBe('half');
    expect(make('onion_rava_dosa').view().mix).toBe('rava');
    expect(make('plain_dosa').view().mix).toBe('rice');
  });

  it('turns an uttapam as its bubbles set, small and thick and unfolded', () => {
    const st = make('onion_uttapam');
    holdTo(st, 0.72);
    circle(st, 1.5);
    expect(st.step).toBe('toppings');
    tapAll(st, ['onion', 'chilli', 'coriander']);
    st.act('next');
    expect(st.step).toBe('flip');
    expect(st.view().flipped).toBe(false);
    expect(st.controls().moment).toMatchObject({ id: 'flip', label: 'Turn it' });
    // (its bubbles rise as it browns, set by the moment to turn it)
    st.tick(1);
    expect(st.view().bubbles).toBeGreaterThan(0);
    momentAt(st);
    expect(st.step).toBe('cook');
    cookTo(st, 0.6);
    expect(st.done).toBe(true);
    expect(st.view()).toMatchObject({ flipped: true, folded: null, toppings: ['onion', 'chilli', 'coriander'] });
    expect(st.view().radius).toBeLessThan(0.12);
    expect(st.score().total).toBeGreaterThanOrEqual(90);
  });

  it('ignores what a step doesn’t take, and a hold too short to pour', () => {
    const st = make('plain_dosa');
    expect(st.act('tap', 'ghee')).toBe(false);
    expect(st.act('circle', 3)).toBe(false);
    st.act('hold-start');
    st.act('hold-end');
    expect(st.step).toBe('pour');
    st.tick(-1);
    st.tick(NaN);
    expect(st.view().batter).toBe(0);
  });

  it('counts an unfinished dosa as unfinished', () => {
    const st = make('plain_dosa');
    holdTo(st, 0.72);
    const s = st.score();
    expect(s.notes).toContain('Not finished');
    expect(s.total).toBeLessThan(20);
  });
});
