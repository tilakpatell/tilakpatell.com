import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { MOULDS, create } from './steamer';

const DT = 1 / 60;
const make = () => create(DISHES.idli);

function holdTo(st, v) {
  const at = `${st.step}:${st.controls().label}`;
  st.act('hold-start');
  while (`${st.step}:${st.controls().label}` === at && st.controls().value < v) st.tick(DT);
  if (`${st.step}:${st.controls().label}` === at) st.act('hold-end');
}
function waitTo(st, v) {
  const at = st.step;
  while (st.step === at && st.controls().value < v) st.tick(DT);
  if (st.step === at) st.act('next');
}

describe('the idli steamer', () => {
  it('fills four moulds in turn, then they steam on their own', () => {
    const st = make();
    expect(MOULDS).toBe(4);
    expect(st.steps).toEqual(['fill', 'steam']);
    expect(st.controls()).toMatchObject({ type: 'hold', label: 'Hold to fill the mould (1 of 4)' });
    holdTo(st, 0.8);
    expect(st.controls().label).toBe('Hold to fill the mould (2 of 4)');
    expect(st.controls().value).toBe(0);
    expect(st.view().active).toBe(1);
    expect(st.view().moulds[0]).toBeGreaterThan(0.75);
    expect(st.view().moulds[1]).toBe(0);
    for (let i = 0; i < 3; i++) holdTo(st, 0.8);
    expect(st.step).toBe('steam');
    // (then they steam on their own, the final cook: half a minute to fluffy)
    expect(st.controls()).toMatchObject({ type: 'wait', finish: true, next: 'To the tray' });
    expect(st.controls().target[0] * 54).toBeCloseTo(28);
  });

  it('scores a careful tray 90 or more', () => {
    const st = make();
    for (let i = 0; i < 4; i++) holdTo(st, 0.79);
    waitTo(st, 0.61);
    expect(st.done).toBe(true);
    expect(st.score().total).toBeGreaterThanOrEqual(90);
  });

  it('scores overflowing moulds steamed hard 50 or less', () => {
    const st = make();
    for (let i = 0; i < 4; i++) holdTo(st, 1);
    expect(st.step).toBe('steam');
    waitTo(st, 1);
    const s = st.score();
    expect(s.total).toBeLessThanOrEqual(50);
    expect(s.notes).toEqual(['Moulds overflowing', 'Hard']);
  });

  it('calls them sticky when the lid comes off too soon', () => {
    const st = make();
    for (let i = 0; i < 4; i++) holdTo(st, 0.79);
    waitTo(st, 0.3);
    expect(st.score().notes).toContain('Sticky');
    expect(st.score().parts.steam).toBeLessThan(40);
  });

  it('puts the lid on to steam and takes it off after, the steam rising', () => {
    const st = make();
    expect(st.view()).toMatchObject({ moulds: [0, 0, 0, 0], lid: false, cooked: 0, steam: 0 });
    for (let i = 0; i < 4; i++) holdTo(st, 0.79);
    expect(st.view().lid).toBe(true);
    st.tick(2);
    expect(st.view().cooked).toBeGreaterThan(0);
    expect(st.view().steam).toBeGreaterThan(0.5);
    st.act('next');
    expect(st.view().lid).toBe(false);
  });

  it('ignores a tap on the trigger, and next fills what’s left as it is', () => {
    const st = make();
    st.act('hold-start');
    st.act('hold-end');
    expect(st.controls().label).toContain('(1 of 4)');
    holdTo(st, 0.79);
    st.act('next');
    expect(st.step).toBe('steam');
    expect(st.score().parts.fill).toBe(25);
    expect(st.score().notes).toContain('Moulds half empty');
  });
});
