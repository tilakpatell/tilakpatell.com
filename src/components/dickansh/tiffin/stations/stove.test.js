import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { autoplay } from './kit';
import { INGREDIENTS, PREP, RECIPES, STICK, create } from './stove';

const DT = 1 / 60;
const make = (id, seed = 1) => create(DISHES[id], { seed });

const circle = (st, turns) => {
  for (let i = 0; i < Math.ceil(turns * 20) + 1; i++) st.act('circle', Math.PI / 10);
};
// (the final cook, on its own: taken off at v on its meter, or 'mid', its band's middle)
function waitTo(st, v) {
  const at = st.step;
  const to = v === 'mid' ? st.ideal().at : v;
  while (st.step === at && st.controls().value < to) st.tick(DT);
  if (st.step === at) st.act('next');
}
const add = (st, ids) => ids.forEach((id) => st.act('tap', id));
// (the board's work done for you, to the shelf)
function toShelf(st) {
  const cook = autoplay(st, { tapGap: 0 });
  for (let t = 0; st.step !== 'add' && t < 30; t += DT) cook.tick(DT);
  return st;
}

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

  it('does the board’s work first: cut, stuffed, cleaned; the fish and the brinjals never stirred', () => {
    expect(make('gutti_vankaya').steps).toEqual(['cut', 'stuff', 'add', 'simmer']);
    expect(make('chepala_pulusu').steps).toEqual(['cut', 'add', 'simmer']);
    expect(make('gongura_mutton').steps).toEqual(['cut', 'add', 'stir', 'simmer']);
    expect(make('royyala_iguru').steps).toEqual(['clean', 'add', 'stir', 'simmer']);
    expect(make('pulihora').steps).toEqual(['cut', 'add', 'stir', 'temper']);
    for (const id of Object.keys(PREP)) expect(DISHES[id].station).toBe('stove');
  });

  it('cuts where the knife is: on the marks for full marks, off them for less', () => {
    const st = make('kodi_kura');
    const c = st.controls();
    expect(c).toMatchObject({ type: 'cut', want: 5, got: 0, value: 0 });
    expect(st.view().board).toMatchObject({ what: 'chicken', knife: 0, cuts: [] });
    // the knife sweeps on its own, there and back
    st.tick(1);
    expect(st.controls().value).toBeCloseTo(0.55);
    st.tick(1);
    expect(st.controls().value).toBeCloseTo(0.9);
    // a careful cook: each cut on its mark
    const good = toShelf(make('kodi_kura'));
    expect(good.score().parts.cut).toBeGreaterThanOrEqual(95);
    // a careless one: five cuts in a heap at the start
    const bad = make('kodi_kura');
    for (let i = 0; i < 5; i++) bad.act('cut');
    expect(bad.step).toBe('cut');
    for (let i = 0; i < 3; i++) bad.act('cut');
    expect(bad.step).toBe('add');
    expect(bad.score().parts.cut).toBeLessThan(40);
    expect(bad.score().notes).toContain('Cut it twice');
  });

  it('stuffs each slit brinjal, and puts the board away for the pot', () => {
    const st = make('gutti_vankaya');
    const cook = autoplay(st, { tapGap: 0 });
    for (let t = 0; st.step === 'cut' && t < 10; t += DT) cook.tick(DT);
    expect(st.step).toBe('stuff');
    expect(st.controls()).toMatchObject({ type: 'tap', want: 4, got: 0 });
    expect(st.view().board).toMatchObject({ what: 'brinjal', done: 0, of: 4 });
    expect(st.view().board.cuts).toHaveLength(4);
    for (let i = 0; i < 4; i++) st.act('tap', 'stuff');
    expect(st.view().board.done).toBe(4);
    st.act('next');
    expect(st.step).toBe('add');
    expect(st.view().board).toBe(null);
  });

  it('sets out a shelf of six to eight, the recipe and a few it doesn’t want, the same for a seed', () => {
    for (const id of Object.keys(RECIPES)) {
      for (const seed of [1, 2, 3]) {
        const shelf = toShelf(make(id, seed))
          .controls()
          .options.map((o) => o.id);
        expect(shelf.length).toBeGreaterThanOrEqual(6);
        expect(shelf.length).toBeLessThanOrEqual(8);
        expect(new Set(shelf).size).toBe(shelf.length);
        expect(shelf).toEqual(expect.arrayContaining(RECIPES[id]));
        expect(shelf.filter((x) => !RECIPES[id].includes(x)).length).toBeGreaterThanOrEqual(2);
        expect(toShelf(make(id, seed)).controls().options).toEqual(toShelf(make(id, seed)).controls().options);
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
    expect(st.controls()).toMatchObject({ type: 'wait', finish: true, next: 'To the tray' });
    waitTo(st, 'mid');
    expect(st.done).toBe(true);
    expect(st.score().total).toBeGreaterThanOrEqual(90);
  });

  it('simmers on its own for half a minute or more, longer for meat, and catches if it’s left', () => {
    const secs = (id) => {
      const st = toShelf(make(id));
      const cook = autoplay(st, { tapGap: 0 });
      for (let t = 0; !st.controls().finish && t < 60; t += DT) cook.tick(DT);
      let t = 0;
      while (!st.controls().ready) {
        st.tick(DT);
        t += DT;
      }
      return t;
    };
    expect(secs('upma')).toBeGreaterThan(30);
    expect(secs('gongura_mutton')).toBeGreaterThan(secs('upma'));
    expect(secs('royyala_iguru')).toBeGreaterThanOrEqual(23);
    const left = make('upma');
    add(left, RECIPES.upma);
    circle(left, 3);
    for (let i = 0; i < 120 * 60; i++) left.tick(DT);
    expect(left.step).toBe('simmer');
    expect(left.controls().burning).toBe(true);
    left.act('next');
    expect(left.score().notes).toContain('Stuck to the pot');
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

  it('catches on the bottom while it’s stirred: the ladle coming round scrapes each bit off, one left too long burns', () => {
    // (stirred steadily, a turn a second: every bit is scraped before it burns)
    const good = make('upma');
    add(good, RECIPES.upma);
    expect(good.step).toBe('stir');
    let most = 0;
    for (let i = 0; i < 2000 && good.step === 'stir'; i++) {
      good.act('circle', Math.PI * 2 * DT);
      good.tick(DT);
      most = Math.max(most, good.view().spots.length);
    }
    expect(most).toBeGreaterThan(0);
    expect(good.step).toBe('simmer');
    expect(good.score().parts.stir).toBeGreaterThanOrEqual(90);
    // (stopped half-way: the bits catch and burn on, and it's marked down)
    const bad = make('upma');
    add(bad, RECIPES.upma);
    circle(bad, 1.5);
    for (let t = 0; t < STICK.burn * 3; t += DT) bad.tick(DT);
    expect(bad.controls().caught).toBeGreaterThan(0);
    expect(bad.view().spots.every(([, heat]) => heat < 1)).toBe(true);
    circle(bad, 3);
    for (let i = 0; i < 200 && bad.step === 'stir'; i++) {
      bad.act('circle', Math.PI * 2 * DT);
      bad.tick(DT);
    }
    expect(bad.step).toBe('simmer');
    expect(bad.score().notes).toContain('Caught at the bottom');
    expect(bad.score().parts.stir).toBeLessThan(good.score().parts.stir);
  });

  it('draws what went in, the pot filling, the stirring, the lid and the cooking', () => {
    const st = make('upma');
    expect(st.view()).toEqual({ pot: 'kadai', added: [], level: 0, stir: 0, spots: [], cooked: 0, lid: false, seal: 0, board: null });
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
    st.tick(8);
    expect(st.view().cooked).toBeGreaterThan(0.1);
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
    expect(st.controls()).toMatchObject({ finish: true, next: 'To the tray' });
    waitTo(st, 'mid');
    expect(st.view().lid).toBe(false);
    expect(st.score().total).toBeGreaterThanOrEqual(90);
  });

  it('pours curd rice’s tempering when the mustard pops', () => {
    const st = make('curd_rice');
    add(st, RECIPES.curd_rice);
    circle(st, 3);
    expect(st.controls()).toMatchObject({ finish: true, next: 'To the tray' });
    expect(st.view().lid).toBe(false);
    waitTo(st, 0.3);
    expect(st.score().notes).toEqual(['Raw tempering']);
  });
});
