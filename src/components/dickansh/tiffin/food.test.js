import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createCloseups } from './closeups';
import { DISH_IDS, DRINKS, SIDE_IDS, createFood } from './food';

const size = (o) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
const eatables = (g) => {
  const out = [];
  g.traverse((o) => o.userData.eat && out.push(o));
  return out;
};

describe('the food, served', () => {
  const food = createFood();

  it('draws every dish at its real size, resting on y = 0', () => {
    for (const id of DISH_IDS) {
      const g = food.dish(id);
      const s = size(g);
      const b = new THREE.Box3().setFromObject(g);
      expect(Math.max(s.x, s.z), id).toBeLessThan(0.45);
      expect(Math.max(s.x, s.z), id).toBeGreaterThan(0.08);
      expect(s.y, id).toBeGreaterThan(0.01);
      expect(s.y, id).toBeLessThan(0.1);
      expect(Math.abs(b.min.y), id).toBeLessThan(0.002);
      expect(g.userData.eat).toEqual({ dish: id, left: 1 });
    }
    // a dosa rolls long, a katori-sized idli doesn't
    expect(size(food.dish('plain_dosa')).x).toBeGreaterThan(0.35);
    expect(size(food.dish('idli', { count: 1 })).x).toBeLessThan(0.09);
  });

  it('fills a katori with every side, and leaves the appadam bare', () => {
    for (const id of SIDE_IDS) {
      const s = size(food.side(id));
      expect(Math.max(s.x, s.z), id).toBeLessThan(0.14);
      expect(s.y, id).toBeLessThan(0.06);
    }
    expect(size(food.side('sambar')).y).toBeGreaterThan(0.035);
  });

  it('lays a steel plate, a banana leaf and a tumbler in its davara', () => {
    expect(size(food.serve('plate')).x).toBeCloseTo(0.28, 2);
    expect(size(food.serve('leaf')).x).toBeCloseTo(0.56, 2);
    expect(size(food.serve('tumbler')).y).toBeGreaterThan(0.08);
    expect(() => food.serve('bowl')).toThrow();
  });

  it('lays an order on the table, everything you eat tagged', () => {
    const order = { items: [{ dish: 'masala_dosa', sides: ['coconut_chutney', 'sambar'] }, { dish: 'medu_vada' }], drink: 'filter_coffee' };
    const g = food.served(order);
    const s = size(g);
    expect(s.x).toBeLessThan(0.75);
    expect(s.z).toBeLessThan(0.6);
    const eat = eatables(g).map((o) => o.userData.eat);
    expect(eat.filter((e) => e.dish).map((e) => e.dish)).toEqual(expect.arrayContaining(['masala_dosa', 'medu_vada', 'filter_coffee']));
    expect(eat.filter((e) => e.side).map((e) => e.side)).toEqual(expect.arrayContaining(['coconut_chutney', 'sambar']));
    const meals = food.served({ items: [{ dish: 'andhra_meals' }], drink: null });
    expect(eatables(meals).length).toBeGreaterThan(5);
    expect(size(meals).x).toBeLessThan(0.75);
  });

  it('is eaten a bite at a time, down to nothing', () => {
    const g = food.served({ items: [{ dish: 'idli', sides: ['sambar', 'appadam'] }, { dish: 'plain_dosa' }, { dish: 'biryani' }], drink: 'irani_chai' });
    for (const e of eatables(g)) {
      let left = 1;
      for (let i = 0; i < 10 && left > 0; i++) {
        const next = food.bite(e.children[0] ?? e);
        expect(next).toBeLessThan(left);
        left = next;
      }
      expect(left, JSON.stringify(e.userData.eat)).toBe(0);
    }
    expect(food.bite(new THREE.Object3D())).toBe(0);
  });

  it('lets go of it all', () => {
    expect(() => food.dispose()).not.toThrow();
  });
});

describe('the close-ups', () => {
  const food = createFood();
  const ups = createCloseups(food);
  const run = (made, views) => {
    let t = 0;
    for (const v of views) for (let i = 0; i < 6; i++) made.update(v, 1 / 30, (t += 1 / 30));
    expect(made.group.children.length).toBeGreaterThan(0);
    made.dispose();
  };

  it('pours, spreads, browns, tops and folds a dosa on the tawa', () => {
    const v = { mix: 'rice', batter: 0, spread: 0, radius: 0, brown: 0, flipped: false, toppings: [], filling: null, folded: null };
    for (const id of ['masala_dosa', 'onion_rava_dosa', 'onion_uttapam']) {
      run(ups.tawa(id), [
        v,
        { ...v, batter: 0.5, radius: 0.05 },
        { ...v, batter: 1, spread: 0.5, radius: 0.12 },
        { ...v, mix: id === 'onion_rava_dosa' ? 'rava' : 'rice', batter: 1, spread: 1, radius: 0.18, brown: 0.6, toppings: ['onion', 'chilli'], filling: 'masala' },
        { ...v, batter: 1, spread: 1, radius: 0.18, brown: 0.65, flipped: id === 'onion_uttapam', toppings: ['ghee', 'karam', 'podi'], filling: 'masala', folded: id === 'onion_uttapam' ? null : 'half' },
        { ...v, batter: 1, spread: 1, radius: 0.18, brown: 0.7, folded: 'triangle' },
        { ...v, batter: 1, spread: 1, radius: 0.18, brown: 0.7, folded: 'roll' },
      ]);
    }
  });

  it('steams idlis, fries in the kadai and cooks on the stove', () => {
    run(ups.steamer('idli'), [
      { moulds: [0, 0, 0, 0], active: 0, lid: false, cooked: 0, steam: 0 },
      { moulds: [0.8, 0.7, 0.75, 0.2], active: 3, lid: false, cooked: 0, steam: 0 },
      { moulds: [0.8, 0.7, 0.75, 0.78], active: null, lid: true, cooked: 0.5, steam: 1 },
      { moulds: [0.8, 0.7, 0.75, 0.78], active: null, lid: false, cooked: 0.7, steam: 0.3 },
    ]);
    for (const id of ['medu_vada', 'punugulu', 'mirchi_bajji', 'poori']) {
      run(ups.fryer(id), [
        { pieces: [], inOil: false, lifted: false, count: 2 },
        {
          pieces: [
            { brown: [0.3, 0], up: 1, puff: 0.5 },
            { brown: [0.2, 0], up: 1, puff: 0.2 },
          ],
          inOil: true,
          lifted: false,
          count: 2,
        },
        {
          pieces: [
            { brown: [0.6, 0.4], up: 0, puff: 1 },
            { brown: [0.6, 0.3], up: 0, puff: 1 },
          ],
          inOil: true,
          lifted: false,
          count: 2,
        },
        {
          pieces: [
            { brown: [0.6, 0.6], up: 0, puff: 1 },
            { brown: [0.6, 0.6], up: 0, puff: 1 },
          ],
          inOil: false,
          lifted: true,
          count: 2,
        },
      ]);
    }
    for (const [id, added] of [
      ['upma', ['oil', 'mustard', 'curry_leaves', 'onion', 'rava', 'water']],
      ['biryani', ['rice', 'chicken', 'fried_onion', 'saffron_milk']],
      ['andhra_meals', ['toor_dal', 'tomato', 'tamarind', 'tempering', 'something_new']],
    ]) {
      run(ups.stove(id), [
        { pot: id === 'biryani' ? 'handi' : 'kadai', added: [], level: 0, stir: 0, cooked: 0, lid: false, seal: 0 },
        { pot: 'kadai', added: added.slice(0, 2), level: 0.2, stir: 1, cooked: 0, lid: false, seal: 0 },
        { pot: 'kadai', added, level: 0.7, stir: 4, cooked: 0.3, lid: true, seal: 0.5 },
        { pot: 'kadai', added, level: 0.6, stir: 4, cooked: 0.7, lid: true, seal: 1 },
      ]);
    }
  });

  it('plates the sides and pulls the coffee', () => {
    run(ups.plating(), [
      { plates: [], counter: [], active: null },
      { plates: [{ base: 'plate', food: { as: 'idli', kind: 'steamer' }, sides: { sambar: 0.6, coconut_chutney: 0 } }], counter: [], active: { plate: 0, side: 'sambar' } },
      {
        plates: [
          { base: 'leaf', food: { as: 'andhra_meals', kind: 'stove' }, sides: { pappu: 1, rasam: 1.4, appadam: 1 } },
          { base: 'plate', food: { as: 'masala_dosa', kind: 'tawa' }, sides: {} },
          { base: 'tumbler', food: { as: 'filter_coffee', kind: 'coffee' }, sides: {} },
        ],
        counter: [],
        active: null,
      },
      { plates: [{ base: 'leaf', food: null, sides: {} }], counter: [], active: null },
    ]);
    for (const id of DRINKS) {
      run(ups.coffee(id), [
        { drink: id, decoction: 0, milk: 0, sugar: 0, froth: 0, poured: 0 },
        { drink: id, decoction: 0.8, milk: 0.4, sugar: 1, froth: 0, poured: 0 },
        { drink: id, decoction: 0.8, milk: 0.8, sugar: 1, froth: 0.5, poured: 2 },
      ]);
    }
    expect(() => food.dispose()).not.toThrow();
  });
});
