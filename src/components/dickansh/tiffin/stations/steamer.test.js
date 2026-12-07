import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { FILL, MOULDS, STEAM, create, judge } from './steamer';

const DT = 1 / 30;
const ALL = Object.keys(DISHES);

// a hand at the steamer: the frames ticking by while it’s done
const wait = (st, secs) => {
  for (let t = 0; t < secs; t += DT) st.tick(DT);
};
const until = (st, test) => {
  for (let i = 0; i < 6000 && !test(); i++) st.tick(DT);
};
// the ladle held over mould i till it’s at v
function pour(st, i, v = 0.79) {
  st.act('batter', 'pour-start', i);
  until(st, () => st.facts().moulds[i] >= v);
  st.act('batter', 'pour-end');
}
const fillAll = (st, v) => [0, 1, 2, 3].forEach((i) => pour(st, i, v));
const mid = ([a, b]) => (a + b) / 2;
const FLUFFY = STEAM.secs + STEAM.band / 2;

// a tray made as it should be, start to finish
function makeRight(st) {
  fillAll(st, mid(FILL));
  st.act('lid', 'click');
  wait(st, FLUFFY);
  return st.take();
}

describe('the idli steamer, free', () => {
  it('puts everything out at once: the batter ladle and the lid, and the take once there’s batter in', () => {
    const st = create({ open: ALL });
    expect(MOULDS).toBe(4);
    expect(st.tools()).toEqual([
      expect.objectContaining({ id: 'batter', look: 'batter', how: 'pour', to: 'mould' }),
      expect.objectContaining({ id: 'lid', look: 'lid', how: 'drop', to: 'work' }),
    ]);
    pour(st, 2, 0.3);
    expect(st.tools().map((t) => t.id)).toEqual(['batter', 'lid', 'take']);
    expect(st.tools()[2]).toMatchObject({ look: 'take:steamer', how: 'take', to: 'tray' });
    // (not while the ladle’s still pouring)
    st.act('batter', 'pour-start', 1);
    expect(st.canTake).toBe(false);
    expect(st.tools().map((t) => t.id)).not.toContain('take');
  });

  it('makes idli right, from nothing, and takes it for idli, near full marks', () => {
    const food = makeRight(create({ open: ALL }));
    expect(food).toMatchObject({ kind: 'steamer', as: 'idli', name: 'Idli' });
    expect(judge(food.facts, DISHES.idli).total).toBeGreaterThanOrEqual(90);
  });

  it('fills the moulds in any order, each as long as the ladle is held over it', () => {
    const st = create({ open: ALL });
    pour(st, 3, 0.5);
    expect(st.view()).toMatchObject({ active: 3, moulds: [0, 0, 0, expect.any(Number)] });
    pour(st, 0);
    expect(st.view().active).toBe(0);
    expect(st.view().moulds[3]).toBeCloseTo(0.5, 1);
    expect(st.view().moulds[0]).toBeGreaterThan(0.75);
    expect(st.act('batter', 'pour-start', 4)).toBe(false);
    // (held on, it overflows, and stops of itself)
    st.act('batter', 'pour-start', 1);
    wait(st, 5);
    expect(st.facts().moulds[1]).toBeGreaterThan(1.1);
    expect(st.canTake).toBe(true);
  });

  it('steams on its own under the lid, whether you are there or not: fluffy in about half a minute, hard after', () => {
    const st = create({ open: ALL });
    fillAll(st);
    expect(st.phase).toBe('cooking');
    // (nothing steams with the lid off)
    wait(st, 5);
    expect(st.facts().cookT).toBe(0);
    expect(st.act('lid', 'drop')).toBe(true);
    expect(st.view()).toMatchObject({ lid: true });
    wait(st, 30);
    expect(st.phase).toBe('ready');
    expect(st.gauge()).toMatchObject({ kind: 'time', inBand: true });
    expect(st.view().steam).toBeGreaterThan(0.5);
    wait(st, 10);
    expect(st.phase).toBe('burning');
    expect(st.gauge().inBand).toBe(false);
  });

  it('calls them sticky lifted out too soon, and hard left too long', () => {
    const soon = create({ open: ALL });
    fillAll(soon);
    soon.act('lid', 'click');
    wait(soon, 10);
    const s = judge(soon.take().facts, DISHES.idli);
    expect(s.notes).toEqual(['Sticky']);
    expect(s.parts.steam).toBeLessThan(40);
    const late = create({ open: ALL });
    fillAll(late);
    late.act('lid', 'click');
    wait(late, 52);
    expect(judge(late.take().facts, DISHES.idli).notes).toEqual(['Hard']);
  });

  it('marks half-empty moulds and overflowing ones down', () => {
    const half = create({ open: ALL });
    pour(half, 0);
    pour(half, 1);
    half.act('lid', 'click');
    wait(half, FLUFFY);
    const h = judge(half.take().facts, DISHES.idli);
    expect(h.parts.fill).toBe(50);
    expect(h.notes).toEqual(['Moulds half empty']);
    const over = create({ open: ALL });
    fillAll(over, 1.2);
    over.act('lid', 'click');
    wait(over, FLUFFY);
    const o = judge(over.take().facts, DISHES.idli);
    expect(o.notes).toEqual(['Moulds overflowing']);
    expect(o.total).toBeLessThan(h.total);
  });

  it('says the lid never went on', () => {
    const st = create({ open: ALL });
    fillAll(st);
    wait(st, FLUFFY);
    const r = judge(st.take().facts, DISHES.idli);
    expect(r.parts.steam).toBe(0);
    expect(r.notes).toEqual(['Not steamed']);
    expect(r.total).toBeLessThan(50);
  });

  it('won’t pour with the lid on, and is empty again once it’s taken off', () => {
    const st = create({ open: ALL });
    expect(st.gauge()).toBe(null);
    expect(st.look).toBe(null);
    expect(st.view()).toEqual({ moulds: [0, 0, 0, 0], active: 0, lid: false, cooked: 0, steam: 0 });
    pour(st, 0);
    st.act('lid', 'click');
    expect(st.act('batter', 'pour-start', 1)).toBe(false);
    wait(st, 2);
    expect(st.view().cooked).toBeGreaterThan(0);
    st.act('lid', 'click');
    expect(st.view().lid).toBe(false);
    expect(st.take()).toMatchObject({ kind: 'steamer' });
    expect(st.phase).toBe('empty');
    expect(st.view().moulds).toEqual([0, 0, 0, 0]);
    expect(st.take()).toBe(null);
  });
});
