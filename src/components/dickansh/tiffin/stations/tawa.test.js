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
// (and the moment while it browns, at `moment` on the meter: its window's middle, or never)
function waitTo(st, v, moment = 'mid') {
  const at = st.step;
  while (st.step === at && st.controls().value < v) {
    const m = st.controls().moment;
    const when = moment === 'mid' ? m && (m.window[0] + m.window[1]) / 2 : moment;
    if (m && !m.done && when != null && st.controls().value >= when) st.act('tap', m.id);
    st.tick(DT);
  }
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
  it('pours, spreads, cooks, tops and folds a dosa, in that order', () => {
    expect(make('plain_dosa').steps).toEqual(['pour', 'spread', 'cook', 'toppings', 'fold']);
    expect(make('ghee_karam_dosa').steps).toEqual(['pour', 'spread', 'cook', 'toppings', 'fold']);
    // an uttapam's toppings go on the wet batter, and it isn't folded
    expect(make('onion_uttapam').steps).toEqual(['pour', 'spread', 'toppings', 'cook']);
  });

  it('scores a careful masala dosa 90 or more, step by step', () => {
    const st = make('masala_dosa');
    expect(st.controls()).toMatchObject({ type: 'hold', label: 'Hold to pour the batter', target: [0.65, 0.8] });
    holdTo(st, 0.72);
    expect(st.step).toBe('spread');
    expect(st.controls().type).toBe('circle');
    circle(st, 3);
    expect(st.step).toBe('cook');
    expect(st.controls()).toMatchObject({ type: 'wait', target: [0.5, 0.7] });
    waitTo(st, 0.6);
    expect(st.step).toBe('toppings');
    expect(st.controls().type).toBe('tap');
    tapAll(st, ['masala', 'ghee']);
    expect(st.controls().picked).toEqual(['masala', 'ghee']);
    st.act('next');
    expect(st.controls()).toMatchObject({ type: 'choose' });
    st.act('tap', 'half');
    expect(st.done).toBe(true);
    const s = st.score();
    expect(s.total).toBeGreaterThanOrEqual(90);
    expect(s.notes).toEqual(['Perfect']);
  });

  it('scores an overpoured, burnt, wrongly topped and folded dosa 50 or less', () => {
    const st = make('podi_dosa');
    holdTo(st, 1);
    circle(st, 3);
    waitTo(st, 1, null);
    tapAll(st, ['cheese', 'karam']);
    st.act('next');
    st.act('tap', 'roll');
    const s = st.score();
    expect(st.done).toBe(true);
    expect(s.total).toBeLessThanOrEqual(50);
    expect(s.notes).toEqual(expect.arrayContaining(['Too much batter', 'Burnt', 'Wrong topping', 'Wrong fold']));
  });

  it('spreads evenly at a steady pace; too fast tears it, too slow leaves it thick', () => {
    const run = (rate) => {
      const st = make('plain_dosa');
      holdTo(st, 0.72);
      circleAt(st, rate, 30);
      expect(st.step).toBe('cook');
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
      waitTo(st, 0.6, moment);
      return { cook: st.score().parts.cook, notes: st.score().notes, oiled: st.view().oiled };
    };
    expect(at('mid')).toMatchObject({ cook: 100, oiled: true });
    expect(at(0.05)).toMatchObject({ oiled: true, notes: expect.arrayContaining(['Oiled too soon']) });
    expect(at(0.05).cook).toBeLessThan(85);
    expect(at(null)).toMatchObject({ oiled: false, notes: expect.arrayContaining(['Edge not oiled']) });
  });

  it('keeps browning until it comes off, and pale or dark costs', () => {
    const pale = make('plain_dosa');
    holdTo(pale, 0.72);
    circle(pale, 3);
    waitTo(pale, 0.3);
    expect(pale.view().brown).toBeLessThan(0.32);
    pale.tick(3);
    expect(pale.view().brown).toBeLessThan(0.32);
    pale.act('next');
    pale.act('tap', 'roll');
    expect(pale.score().parts.cook).toBeLessThan(60);
    expect(pale.score().notes).toContain('Pale');

    const left = make('plain_dosa');
    holdTo(left, 0.72);
    circle(left, 3);
    const b = left.view().brown;
    for (let i = 0; i < 60; i++) left.tick(DT);
    expect(left.view().brown).toBeGreaterThan(b);
    // left alone it goes black and comes off by itself
    for (let i = 0; i < 20 * 60 && left.step === 'cook'; i++) left.tick(DT);
    expect(left.view().brown).toBe(1);
    expect(left.step).toBe('toppings');
  });

  it('marks missing toppings down, and lets a plain dosa take ghee or not', () => {
    const missing = make('mla_pesarattu');
    holdTo(missing, 0.72);
    circle(missing, 3);
    waitTo(missing, 0.6);
    missing.act('tap', 'onion');
    missing.act('next');
    expect(missing.score().parts.toppings).toBe(33);
    expect(missing.score().notes).toContain('Missed a topping');

    for (const extra of [[], ['ghee']]) {
      const plain = make('plain_dosa');
      holdTo(plain, 0.72);
      circle(plain, 3);
      waitTo(plain, 0.6);
      tapAll(plain, extra);
      plain.act('next');
      expect(plain.score().parts.toppings).toBe(100);
    }
  });

  it('takes a topping back off when tapped again', () => {
    const st = make('ghee_karam_dosa');
    holdTo(st, 0.72);
    circle(st, 3);
    waitTo(st, 0.6);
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
    waitTo(st, 0.6);
    tapAll(st, ['upma', 'onion', 'chilli']);
    expect(st.view().filling).toBe('upma');
    expect(st.view().toppings).toEqual(['onion', 'chilli']);
    st.act('next');
    st.act('tap', 'half');
    expect(st.view().folded).toBe('half');
    expect(make('onion_rava_dosa').view().mix).toBe('rava');
    expect(make('plain_dosa').view().mix).toBe('rice');
  });

  it('turns an uttapam as it comes off, small and thick and unfolded', () => {
    const st = make('onion_uttapam');
    holdTo(st, 0.72);
    circle(st, 1.5);
    expect(st.step).toBe('toppings');
    tapAll(st, ['onion', 'chilli', 'coriander']);
    st.act('next');
    expect(st.view().flipped).toBe(false);
    expect(st.controls().moment).toMatchObject({ id: 'flip', label: 'Turn it' });
    // (its bubbles rise as it browns, set by the moment to turn it)
    st.tick(1);
    expect(st.view().bubbles).toBeGreaterThan(0);
    waitTo(st, 0.6);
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
