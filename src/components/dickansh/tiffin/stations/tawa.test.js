import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { GOLDEN } from './kit';
import { LIFT, POUR, create, judge } from './tawa';

const DT = 1 / 30;
const ALL = Object.keys(DISHES);

// a hand at the tawa: the frames ticking by while it's done
const wait = (st, secs) => {
  for (let t = 0; t < secs; t += DT) st.tick(DT);
};
const until = (st, test) => {
  for (let i = 0; i < 6000 && !test(); i++) st.tick(DT);
};
function pour(st, mix, to = 0.72) {
  st.act(`batter:${mix}`, 'pour-start');
  until(st, () => st.view().batter >= to);
  st.act(`batter:${mix}`, 'pour-end');
}
// circling at an even turn a second
function spread(st, turns) {
  for (let t = 0; t < turns; t += DT) {
    st.act('spread', 'circle', Math.PI * 2 * DT);
    st.tick(DT);
  }
}
const at = (st, v) => until(st, () => st.view().brown >= v);
const mid = ([a, b]) => (a + b) / 2;

// a dish made as it should be, start to finish
function makeRight(st, id) {
  const d = DISHES[id];
  const mix = { pesarattu: 'pesara', mla_pesarattu: 'pesara', onion_rava_dosa: 'rava' }[id] ?? 'rice';
  pour(st, mix);
  if (d.fold) {
    spread(st, 3.2);
    at(st, mid(LIFT));
    st.act('oil', 'drop');
    for (const t of d.extras) st.act(`top:${t}`, 'drop');
    st.act(`fold:${d.fold}`, 'drop');
  } else {
    spread(st, 1.4);
    for (const t of d.extras) st.act(`top:${t}`, 'drop');
    at(st, mid(LIFT));
    st.act('turn', 'drop');
  }
  at(st, mid(GOLDEN));
  return st.take();
}

describe('the tawa, free', () => {
  it('puts everything out at once: the batters open, the spreader, oil, turner, folds and every topping', () => {
    const st = create({ open: ALL });
    const ids = st.tools().map((t) => t.id);
    expect(ids).toEqual(expect.arrayContaining(['batter:rice', 'batter:pesara', 'batter:rava', 'spread', 'oil', 'turn', 'fold:roll', 'fold:half', 'top:masala', 'top:cheese']));
    // (nothing to take off a bare tawa)
    expect(ids).not.toContain('take');
    // (only the batters of the dishes open)
    expect(create({ open: ['plain_dosa', 'masala_dosa'] }).tools().filter((t) => t.id.startsWith('batter:')).map((t) => t.id)).toEqual(['batter:rice']);
  });

  it('makes each dish right, from nothing, and takes it for that dish, near full marks', () => {
    for (const id of ALL.filter((x) => DISHES[x].station === 'tawa')) {
      const food = makeRight(create({ open: ALL }), id);
      expect(food.as, id).toBe(id);
      expect(judge(food.facts, DISHES[id]).total, id).toBeGreaterThanOrEqual(90);
    }
  });

  it('browns on its own from the pour, whether you are there or not: golden in about half a minute, burnt by three quarters', () => {
    const st = create({ open: ALL });
    pour(st, 'rice');
    expect(st.phase).toBe('cooking');
    wait(st, 26);
    expect(st.phase).toBe('ready');
    expect(st.gauge().inBand).toBe(true);
    wait(st, 20);
    expect(st.phase).toBe('burning');
  });

  it('lets things be done in any order, and judges what was done against the ticket’s dish', () => {
    const st = create({ open: ALL });
    pour(st, 'rice');
    // (toppings first, then the spreading, the oil late, folded the wrong way)
    st.act('top:masala', 'drop');
    spread(st, 3);
    at(st, 0.55);
    st.act('oil', 'drop');
    st.act('fold:roll', 'drop');
    const food = st.take();
    const r = judge(food.facts, DISHES.masala_dosa);
    expect(r.total).toBeLessThan(85);
    expect(r.notes).toEqual(expect.arrayContaining(['Oiled too late', 'Wrong fold']));
    // (against a dish with other toppings, worse still)
    expect(judge(food.facts, DISHES.podi_dosa).total).toBeLessThan(r.total);
  });

  it('says the wrong batter, and won’t pour a second batter onto the first', () => {
    const st = create({ open: ALL });
    pour(st, 'rice');
    expect(st.act('batter:pesara', 'pour-start')).toBe(false);
    spread(st, 3);
    at(st, mid(LIFT));
    st.act('oil', 'drop');
    st.act('top:onion', 'drop');
    st.act('top:chilli', 'drop');
    st.act('fold:half', 'drop');
    at(st, mid(GOLDEN));
    const r = judge(st.take().facts, DISHES.pesarattu);
    expect(r.notes).toContain('Wrong batter');
  });

  it('pours as long as the ladle is held over it, and the batter set is what the judge reads', () => {
    const st = create({ open: ALL });
    pour(st, 'rice', 1.2);
    spread(st, 3);
    const r = judge(st.facts(), DISHES.plain_dosa);
    expect(r.notes).toContain('Too much batter');
    expect(st.facts().batter).toBeGreaterThan(POUR[1]);
  });

  it('is empty again once it’s taken off, and the view and gauge say what’s on it', () => {
    const st = create({ open: ALL });
    expect(st.gauge()).toBe(null);
    pour(st, 'rice');
    spread(st, 3);
    st.act('top:masala', 'drop');
    expect(st.view()).toMatchObject({ mix: 'rice', filling: 'masala', folded: null });
    expect(st.view().radius).toBeGreaterThan(0.15);
    expect(st.take()).toMatchObject({ kind: 'tawa' });
    expect(st.phase).toBe('empty');
    expect(st.take()).toBe(null);
  });
});
