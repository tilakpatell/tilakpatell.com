import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { BEAT, FROTH, FROTH_A_PULL, MARK, create, judge } from './coffee';

const DT = 1 / 30;
const ALL = Object.keys(DISHES);

// a hand at the counter: the frames ticking by while it's done
const until = (st, test) => {
  for (let i = 0; i < 6000 && !test(); i++) st.tick(DT);
};
function pour(st, id, to = 0.72) {
  const into = id === 'pour:milk' ? 'milk' : 'decoction';
  st.act(id, 'pour-start');
  until(st, () => st.view()[into] >= to);
  st.act(id, 'pour-end');
}
const spoons = (st, n) => {
  for (let i = 0; i < n; i++) st.act('sugar', 'drop');
};
// `n` pulls, each just past the beat (or, `off`, nearly half a beat from it)
function pull(st, n, off = false) {
  for (let i = 0; i < n; i++) {
    st.tick(DT);
    until(st, () => {
      const b = st.gauge().beat;
      return off ? b >= 0.4 && b < 0.5 : b < DT / BEAT;
    });
    st.act('pull', 'click');
  }
}
const ids = (st) => st.tools().map((t) => t.id);

// a drink made as it should be, start to finish
function makeRight(st, id) {
  pour(st, id === 'irani_chai' ? 'pour:tea' : 'pour:decoction');
  pour(st, 'pour:milk');
  spoons(st, id === 'irani_chai' ? 2 : 1);
  pull(st, 3);
  return st.take();
}

describe('the coffee counter, free', () => {
  it('puts everything out at once: the decoction, the tea (when the chai’s open), the milk, the sugar and the davara', () => {
    expect(ids(create({ open: ALL }))).toEqual(['pour:decoction', 'pour:tea', 'pour:milk', 'sugar', 'pull']);
    // (no tea till the chai's open)
    expect(ids(create({ open: ['filter_coffee', 'plain_dosa'] }))).toEqual(['pour:decoction', 'pour:milk', 'sugar', 'pull']);
    expect(create({ open: ['filter_coffee'] }).act('pour:tea', 'pour-start')).toBe(false);
    // (something to take once anything's in, and not while it's pouring)
    const st = create({ open: ALL });
    st.act('pour:decoction', 'pour-start');
    st.tick(0.5);
    expect(ids(st)).not.toContain('take');
    st.act('pour:decoction', 'pour-end');
    expect(st.tools().at(-1)).toMatchObject({ id: 'take', look: 'take:coffee', how: 'take', to: 'tray' });
  });

  it('makes each drink right, from nothing, and takes it for that drink, near full marks', () => {
    for (const id of ['filter_coffee', 'irani_chai']) {
      const food = makeRight(create({ open: ALL }), id);
      expect(food).toMatchObject({ kind: 'coffee', as: id, name: DISHES[id].name });
      expect(judge(food.facts, DISHES[id]).total, id).toBeGreaterThanOrEqual(90);
    }
  });

  it('lets the first of the decoction or the tea poured be the drink, and says the wrong one', () => {
    const st = create({ open: ALL });
    pour(st, 'pour:decoction');
    expect(st.act('pour:tea', 'pour-start')).toBe(false);
    // (more of the same goes in)
    expect(st.act('pour:decoction', 'pour-start')).toBe(true);
    st.act('pour:decoction', 'pour-end');
    pour(st, 'pour:milk');
    spoons(st, 2);
    pull(st, 3);
    expect(st.view().drink).toBe('filter_coffee');
    const f = st.take().facts;
    expect(f).toMatchObject({ drink: 'coffee', sugar: 2, pulls: 3 });
    const r = judge(f, DISHES.irani_chai);
    expect(r.notes).toContain('Wrong drink');
    expect(r.total).toBeLessThan(80);
  });

  it('sweetens a spoon a drop, up to five, and says too sweet', () => {
    const st = create({ open: ALL });
    pour(st, 'pour:decoction');
    pour(st, 'pour:milk');
    spoons(st, 5);
    expect(st.act('sugar', 'drop')).toBe(false);
    pull(st, 3);
    const r = judge(st.take().facts, DISHES.filter_coffee);
    expect(r.notes).toEqual(['Too sweet']);
    expect(r.total).toBeLessThan(90);
    expect(r.parts.sugar).toBe(0);
  });

  it('serves a flat one if it isn’t pulled, and a spilt one if it’s pulled on too long', () => {
    const flat = create({ open: ALL });
    pour(flat, 'pour:decoction');
    pour(flat, 'pour:milk');
    spoons(flat, 1);
    expect(flat.phase).toBe('cooking');
    const r = judge(flat.take().facts, DISHES.filter_coffee);
    expect(r.notes).toEqual(['Flat']);
    expect(r.parts.froth).toBe(0);
    expect(r.total).toBeLessThan(90);
    const spilt = create({ open: ALL });
    pour(spilt, 'pour:decoction');
    pour(spilt, 'pour:milk');
    spoons(spilt, 1);
    pull(spilt, 3);
    expect(spilt.phase).toBe('ready');
    pull(spilt, 2);
    expect(spilt.phase).toBe('burning');
    expect(spilt.gauge().inBand).toBe(false);
    const s = judge(spilt.take().facts, DISHES.filter_coffee);
    expect(s.notes).toEqual(['Spilt']);
    expect(s.total).toBeLessThan(90);
  });

  it('froths on the beat: a pull on it raises the froth more than one off it, and none till the milk’s in', () => {
    const at = (off) => {
      const st = create({ open: ALL });
      pour(st, 'pour:decoction');
      expect(st.act('pull', 'click')).toBe(false);
      expect(st.gauge().beat).toBe(null);
      pour(st, 'pour:milk');
      pull(st, 1, off);
      return st.view();
    };
    expect(at(false)).toMatchObject({ froth: FROTH_A_PULL, poured: 1 });
    expect(at(true).froth).toBeCloseTo(FROTH_A_PULL / 3);
    expect(at(true).poured).toBe(1);
  });

  it('pours as long as the jug is held over it, and judges the level it was let go at', () => {
    const st = create({ open: ALL });
    st.act('pour:decoction', 'pour-start');
    st.tick(1);
    expect(st.view().decoction).toBeCloseTo(0.35);
    // (one pour at a time)
    expect(st.act('pour:milk', 'pour-start')).toBe(false);
    st.act('pour:decoction', 'pour-end');
    st.tick(1);
    expect(st.view().decoction).toBeCloseTo(0.35);
    pour(st, 'pour:decoction', 1.2);
    pour(st, 'pour:milk', 1.2);
    const r = judge(st.facts(), DISHES.filter_coffee);
    expect(r.notes).toEqual(expect.arrayContaining(['Too strong', 'Too milky']));
  });

  it('is empty again once it’s taken off, and the view and gauge say what’s in it', () => {
    const st = create({ open: ALL });
    expect(st.phase).toBe('empty');
    expect(st.gauge()).toBe(null);
    expect(st.view()).toEqual({ drink: 'filter_coffee', decoction: 0, milk: 0, sugar: 0, froth: 0, poured: 0 });
    pour(st, 'pour:tea');
    expect(st.look).toBe('irani_chai');
    expect(st.gauge()).toMatchObject({ kind: 'level', target: MARK, inBand: true });
    pour(st, 'pour:milk');
    expect(st.gauge()).toMatchObject({ kind: 'level', value: 0, target: FROTH, inBand: false });
    spoons(st, 2);
    expect(st.view()).toMatchObject({ drink: 'irani_chai', sugar: 2 });
    expect(st.take()).toMatchObject({ kind: 'coffee' });
    expect(st.phase).toBe('empty');
    expect(st.take()).toBe(null);
    expect(st.facts()).toEqual({ drink: null, decoction: 0, milk: 0, sugar: 0, froth: 0, pulls: 0 });
  });
});
