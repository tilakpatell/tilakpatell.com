import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { INGREDIENTS, RECIPES, create } from './stove';

const DT = 1 / 60;
const make = (id, seed = 1) => create(DISHES[id], { seed });

const circle = (st, turns) => {
  for (let i = 0; i < Math.ceil(turns * 20) + 1; i++) st.act('circle', Math.PI / 10);
};
function waitTo(st, v) {
  const at = st.step;
  while (st.step === at && st.controls().value < v) st.tick(DT);
  if (st.step === at) st.act('next');
}
const add = (st, ids) => ids.forEach((id) => st.act('tap', id));

describe('the stove', () => {
  it('has a recipe for every dish it cooks, from what is on the shelf', () => {
    const cooked = Object.values(DISHES)
      .filter((d) => d.station === 'stove')
      .map((d) => d.id);
    expect(Object.keys(RECIPES).sort()).toEqual(cooked.sort());
    for (const recipe of Object.values(RECIPES)) for (const id of recipe) expect(INGREDIENTS[id]).toBeTruthy();
    expect(RECIPES.upma).toEqual(['oil', 'mustard', 'curry_leaves', 'onion', 'rava', 'water']);
    expect(RECIPES.biryani).toEqual(['rice', 'chicken', 'fried_onion', 'saffron_milk']);
    expect(() => create(DISHES.idli)).toThrow();
  });

  it('adds, stirs and simmers; stirs and tempers curd rice; seals the biryani for dum', () => {
    expect(make('upma').steps).toEqual(['add', 'stir', 'simmer']);
    expect(make('pongal').steps).toEqual(['add', 'stir', 'simmer']);
    expect(make('andhra_meals').steps).toEqual(['add', 'stir', 'simmer']);
    expect(make('curd_rice').steps).toEqual(['add', 'stir', 'temper']);
    expect(make('biryani').steps).toEqual(['add', 'seal', 'dum']);
  });

  it('sets out a shelf of six to eight, the recipe and a few it doesn’t want, the same for a seed', () => {
    for (const id of Object.keys(RECIPES)) {
      for (const seed of [1, 2, 3]) {
        const shelf = make(id, seed)
          .controls()
          .options.map((o) => o.id);
        expect(shelf.length).toBeGreaterThanOrEqual(6);
        expect(shelf.length).toBeLessThanOrEqual(8);
        expect(new Set(shelf).size).toBe(shelf.length);
        expect(shelf).toEqual(expect.arrayContaining(RECIPES[id]));
        expect(shelf.filter((x) => !RECIPES[id].includes(x)).length).toBeGreaterThanOrEqual(2);
        expect(make(id, seed).controls().options).toEqual(make(id, seed).controls().options);
      }
    }
  });

  it('scores a careful upma 90 or more', () => {
    const st = make('upma');
    expect(st.controls()).toMatchObject({ type: 'choose', label: 'Add from the shelf, in order (1 of 6)' });
    add(st, RECIPES.upma);
    expect(st.step).toBe('stir');
    expect(st.controls().type).toBe('circle');
    circle(st, 3);
    expect(st.controls()).toMatchObject({ type: 'wait', target: [0.6, 0.8], next: 'Off the heat' });
    waitTo(st, 0.7);
    expect(st.done).toBe(true);
    expect(st.score().total).toBeGreaterThanOrEqual(90);
  });

  it('scores a jumbled pongal, barely stirred and stuck to the pot, 50 or less', () => {
    const st = make('pongal', 4);
    const wrong = st
      .controls()
      .options.map((o) => o.id)
      .filter((x) => !RECIPES.pongal.includes(x));
    add(st, ['water', 'rice_dal', wrong[0], wrong[1], 'ghee']);
    circle(st, 0.5);
    st.act('next');
    waitTo(st, 1);
    const s = st.score();
    expect(s.total).toBeLessThanOrEqual(50);
    expect(s.notes).toEqual(['Wrong ingredient', 'Lumpy', 'Stuck to the pot']);
  });

  it('half-marks the right things in the wrong order', () => {
    const st = make('andhra_meals');
    add(st, ['tomato', 'toor_dal', 'tamarind', 'tempering']);
    expect(st.score().parts.add).toBe(75);
    expect(st.score().notes).toContain('Wrong order');
  });

  it('draws what went in, the pot filling, the stirring, the lid and the cooking', () => {
    const st = make('upma');
    expect(st.view()).toEqual({ pot: 'kadai', added: [], level: 0, stir: 0, cooked: 0, lid: false, seal: 0 });
    add(st, ['oil', 'mustard']);
    expect(st.view().added).toEqual(['oil', 'mustard']);
    const low = st.view().level;
    add(st, ['curry_leaves', 'onion', 'rava', 'water']);
    expect(st.view().level).toBeGreaterThan(low + 0.3);
    st.act('circle', Math.PI);
    expect(st.view().stir).toBeCloseTo(Math.PI);
    circle(st, 3);
    expect(st.view().lid).toBe(true);
    const level = st.view().level;
    st.tick(2);
    expect(st.view().cooked).toBeCloseTo(0.28);
    expect(st.view().level).toBeLessThan(level);
    st.act('next');
    expect(st.view().lid).toBe(false);
  });

  it('seals the biryani’s handi with dough and opens it off the dum', () => {
    const st = make('biryani');
    expect(st.view().pot).toBe('handi');
    add(st, RECIPES.biryani);
    expect(st.view().lid).toBe(true);
    expect(st.controls()).toMatchObject({ type: 'circle', label: 'Circle to seal the lid with dough' });
    circle(st, 0.75);
    expect(st.view().seal).toBeCloseTo(0.5, 1);
    circle(st, 1);
    expect(st.view().seal).toBe(1);
    expect(st.step).toBe('dum');
    expect(st.controls().next).toBe('Break the seal');
    waitTo(st, 0.7);
    expect(st.view().lid).toBe(false);
    expect(st.score().total).toBeGreaterThanOrEqual(90);
  });

  it('pours curd rice’s tempering when the mustard pops', () => {
    const st = make('curd_rice');
    add(st, RECIPES.curd_rice);
    circle(st, 3);
    expect(st.controls()).toMatchObject({ next: 'Pour it in' });
    expect(st.view().lid).toBe(false);
    waitTo(st, 0.3);
    expect(st.score().notes).toEqual(['Raw tempering']);
  });
});
