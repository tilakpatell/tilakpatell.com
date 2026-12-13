import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { judgeFood } from './index';
import { madeRight } from './fixtures/cook';
import { LADLE, MAX_PLATES, create, judgePlate, matchOrder } from './plating';

const DT = 1 / 30;
const open = Object.keys(DISHES);
const ids = (st) => st.tools().map((t) => t.id);
// a side ladled onto plate i, for as long as it takes to get to v ladles
function ladle(st, side, i, v = (LADLE[0] + LADLE[1]) / 2) {
  st.act(`side:${side}`, 'pour-start', i);
  for (let k = 0; k < 600 && st.view().plates[i].sides[side] < v; k++) st.tick(DT);
  st.act(`side:${side}`, 'pour-end', i);
}
// a dish plated right: its base, the food off the counter, every side
function plate(st, food) {
  const d = DISHES[food.as];
  st.act(`base:${d.serve}`, 'drop');
  const i = st.plates.length - 1;
  st.act(`food:${st.counter.indexOf(food)}`, 'drop', i);
  for (const s of d.sides ?? []) (s === 'appadam' ? st.act('side:appadam', 'drop', i) : ladle(st, s, i));
  return i;
}

describe('the plating table, free', () => {
  it('sets out the bases, a pot for every side the day’s dishes take, and the bell; the counter’s food once it’s carried over', () => {
    const st = create({ open });
    const t = ids(st);
    expect(t).toEqual(expect.arrayContaining(['base:plate', 'base:leaf', 'base:tumbler', 'bell', 'side:sambar', 'side:coconut_chutney']));
    expect(t.some((x) => x.startsWith('food:'))).toBe(false);
    st.put([madeRight('idli')]);
    expect(ids(st)).toContain('food:0');
    expect(st.view().counter).toEqual([{ as: 'idli', kind: 'steamer', name: expect.any(String) }]);
  });

  it('only puts out the sides the open dishes take', () => {
    const st = create({ open: ['idli'] });
    const sides = ids(st).filter((x) => x.startsWith('side:'));
    expect(sides.sort()).toEqual(DISHES.idli.sides.map((s) => `side:${s}`).sort());
  });

  it('lays up to four plates, puts a food on one plate only, and ladles as long as it is held', () => {
    const st = create({ open });
    for (let i = 0; i < MAX_PLATES; i++) expect(st.act('base:plate', 'drop')).toBe(true);
    expect(st.act('base:plate', 'drop')).toBe(false);
    st.put([madeRight('idli'), madeRight('medu_vada')]);
    expect(st.act('food:0', 'drop', 0)).toBe(true);
    expect(st.act('food:0', 'drop', 0)).toBe(false);
    expect(st.view().plates[0].food.as).toBe('idli');
    expect(st.counter.length).toBe(1);
    st.act('side:sambar', 'pour-start', 1);
    for (let k = 0; k < 30; k++) st.tick(DT);
    st.act('side:sambar', 'pour-end', 1);
    const a = st.view().plates[1].sides.sambar;
    expect(a).toBeGreaterThan(0.5);
    for (let k = 0; k < 30; k++) st.tick(DT);
    expect(st.view().plates[1].sides.sambar).toBe(a);
  });

  it('judges a plate on its base and each side, a ladle’s worth being right', () => {
    const d = DISHES.idli;
    const full = { base: d.serve, sides: Object.fromEntries(d.sides.map((s) => [s, 1])) };
    expect(judgePlate(full, d).total).toBeGreaterThanOrEqual(95);
    const short = { ...full, sides: { ...full.sides, [d.sides[0]]: 0.3 } };
    expect(judgePlate(short, d).notes[0]).toMatch(/^Short on/);
    expect(judgePlate({ ...full, base: 'tumbler' }, d).notes).toContain('Wrong plate');
    expect(judgePlate({ base: d.serve, sides: {} }, d).notes[0]).toMatch(/^No /);
  });

  it('matches each of a ticket’s asks to the plate that suits it best, whatever the order they were laid', () => {
    const st = create({ open });
    const idli = madeRight('idli');
    const vada = madeRight('medu_vada');
    st.put([vada, idli]);
    plate(st, idli);
    plate(st, vada);
    const items = [{ dish: 'medu_vada' }, { dish: 'idli' }];
    const out = matchOrder(items, st.takeAll(), judgeFood);
    expect(out.map((o) => o.plate)).toEqual([1, 0]);
    for (const o of out) {
      expect(o.cook.total).toBeGreaterThanOrEqual(90);
      expect(o.plated.total).toBeGreaterThanOrEqual(90);
    }
    expect(st.plates).toEqual([]);
  });

  it('marks an ask nothing was plated for as missing', () => {
    const out = matchOrder([{ dish: 'idli' }], [], judgeFood);
    expect(out[0].plate).toBeNull();
    expect(out[0].cook.total).toBe(0);
  });

  it('gives back what was left on it as the day ends', () => {
    const st = create({ open });
    st.put([madeRight('idli')]);
    st.act('base:leaf', 'drop');
    expect(st.clear().length).toBe(1);
    expect(st.empty).toBe(true);
  });
});
