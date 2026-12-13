import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { GOLDEN } from './kit';
import { LIFT, POUR, create, foldGesture, grabbable, judge } from './tawa';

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
  it('puts everything out at once: the batters open, the spreader, oil, turner and every topping (no folds: a dosa is folded by hand)', () => {
    const st = create({ open: ALL });
    const ids = st.tools().map((t) => t.id);
    expect(ids).toEqual(expect.arrayContaining(['batter:rice', 'batter:pesara', 'batter:rava', 'spread', 'oil', 'turn', 'top:masala', 'top:cheese']));
    expect(ids.filter((id) => id.startsWith('fold'))).toEqual([]);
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

  it('folds by hand: the edge dragged over follows the hand, kept past halfway, else let fall back', () => {
    const st = create({ open: ALL });
    pour(st, 'rice');
    spread(st, 3);
    const g = { centre: [0, 0], r: 0.16, u: [0, 1] };
    // (a side edge dragged a quarter over: a half, under way, let go too soon)
    const short = foldGesture({ ...g, start: [0.15, 0], now: [0.07, 0] });
    expect(short).toMatchObject({ fold: 'half' });
    expect(short.p).toBeCloseTo(0.25, 2);
    expect(st.act('fold', 'fold-move', short)).toBe(true);
    expect(st.view().folding).toMatchObject({ fold: 'half' });
    expect(st.act('fold', 'fold-end', short)).toBe(false);
    expect(st.view()).toMatchObject({ folded: null, folding: null });
    // (dragged right over: kept)
    const over = foldGesture({ ...g, start: [0.15, 0], now: [-0.12, 0] });
    expect(st.act('fold', 'fold-end', over)).toBe(true);
    expect(st.view().folded).toBe('half');
    // (folded again, from wherever on the half: a triangle, on the same turn)
    const again = foldGesture({ ...g, folded: 'half', yaw: over.yaw, start: [0, 0.12], now: [0, -0.06] });
    expect(again).toMatchObject({ fold: 'triangle', yaw: over.yaw });
    expect(again.p).toBeGreaterThan(0.9);
    expect(st.act('fold', 'fold-end', again)).toBe(true);
    expect(st.view().folded).toBe('triangle');
    // (and no more after that)
    expect(grabbable({ ...g, folded: 'triangle', start: [0.15, 0] })).toBe(false);
  });

  it('rolls from the near edge, folds in half from any other, and leaves the middle for taking it off', () => {
    const g = { centre: [0, 0], r: 0.16, u: [0, 1] };
    expect(foldGesture({ ...g, start: [0, 0.15], now: [0, -0.2] })).toMatchObject({ fold: 'roll', p: 1 });
    expect(foldGesture({ ...g, start: [0, -0.15], now: [0, 0.2] })).toMatchObject({ fold: 'half' });
    expect(foldGesture({ ...g, start: [-0.15, 0], now: [0.2, 0] })).toMatchObject({ fold: 'half' });
    // (the sheet turned so its folding edge is the one grabbed: dosasheet folds from its -z edge)
    const { yaw } = foldGesture({ ...g, start: [0.15, 0], now: [0, 0] });
    expect([-Math.sin(yaw), -Math.cos(yaw)].map((x) => Math.round(x * 1e6) / 1e6 + 0)).toEqual([1, 0]);
    // (a press in the middle, or off the dosa, starts none)
    expect(grabbable({ ...g, start: [0.02, 0.01] })).toBe(false);
    expect(grabbable({ ...g, start: [0.4, 0] })).toBe(false);
    // (a roll can't be folded again, nor a half rolled)
    const st = create({ open: ALL });
    pour(st, 'rice');
    spread(st, 3);
    st.act('fold:half', 'drop');
    expect(st.act('fold', 'fold-end', { fold: 'roll', p: 1, yaw: 0 })).toBe(false);
  });
});
