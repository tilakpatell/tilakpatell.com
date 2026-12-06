// The stove: upma, pongal, the meals' pappu, curd rice and the Hyderabadi
// biryani. Take what the recipe wants off the shelf in its order (the shelf
// has a few things it doesn't want), stir (circle), then simmer and take it
// off when it's done. The curd rice is stirred, then its tempering is
// poured in when the mustard pops; the biryani isn't stirred but sealed
// with dough round the lid (circle) and left on dum.
//
// RECIPES: dish id → the ingredient ids in order. INGREDIENTS: id → { name,
//   colour, level (how far it fills the pot) }.
// create(dish, { seed }) → a station (./kit.js's), its steps 'add', then
//   'stir' and 'simmer' ('stir' and 'temper' for curd rice; 'seal' and
//   'dum' for the biryani).
// view() → { pot ('kadai' | 'handi'), added ([ids] in the order they went
//   in), level (0–1), stir (radians turned), cooked (0–1, done [0.6, 0.8]),
//   lid, seal (0–1, the biryani's dough) }.

import { TURN, bandScore, rng, shuffle, station } from './kit';
import { circleStep, orderStep, watchStep } from './steps';

export const INGREDIENTS = {
  oil: { name: 'Oil', colour: 0xe6c35a, level: 0.03 },
  ghee: { name: 'Ghee', colour: 0xffe08a, level: 0.03 },
  mustard: { name: 'Mustard seeds', colour: 0x3a2414, level: 0.01 },
  curry_leaves: { name: 'Curry leaves', colour: 0x2f6b22, level: 0.01 },
  onion: { name: 'Onion', colour: 0xc98ab8, level: 0.06 },
  rava: { name: 'Rava', colour: 0xf1e2b0, level: 0.15 },
  water: { name: 'Water', colour: 0xcfe3ee, level: 0.35 },
  pepper: { name: 'Pepper', colour: 0x2a2018, level: 0.01 },
  cumin: { name: 'Cumin', colour: 0x8a6a3a, level: 0.01 },
  rice_dal: { name: 'Rice and moong dal', colour: 0xf3e8c8, level: 0.3 },
  toor_dal: { name: 'Toor dal', colour: 0xf0c23a, level: 0.4 },
  tomato: { name: 'Tomato', colour: 0xd23a22, level: 0.1 },
  tamarind: { name: 'Tamarind', colour: 0x5a2e14, level: 0.06 },
  tempering: { name: 'Tempering', colour: 0x6a4a1a, level: 0.02 },
  rice: { name: 'Rice', colour: 0xfaf6ea, level: 0.35 },
  curd: { name: 'Curd', colour: 0xfbf8ef, level: 0.3 },
  chicken: { name: 'Marinated chicken', colour: 0xb4482a, level: 0.25 },
  fried_onion: { name: 'Fried onions', colour: 0x8a4a1a, level: 0.04 },
  saffron_milk: { name: 'Saffron milk', colour: 0xf2a33a, level: 0.04 },
  sugar: { name: 'Sugar', colour: 0xffffff, level: 0.02 },
  jaggery: { name: 'Jaggery', colour: 0x9a5a1a, level: 0.04 },
  coconut: { name: 'Grated coconut', colour: 0xf7f3e6, level: 0.05 },
  chilli_powder: { name: 'Chilli powder', colour: 0xb81e12, level: 0.01 },
  milk: { name: 'Milk', colour: 0xfdfbf4, level: 0.25 },
};
for (const [id, it] of Object.entries(INGREDIENTS)) it.id = id;

export const RECIPES = {
  upma: ['oil', 'mustard', 'curry_leaves', 'onion', 'rava', 'water'],
  pongal: ['ghee', 'pepper', 'cumin', 'rice_dal', 'water'],
  andhra_meals: ['toor_dal', 'tomato', 'tamarind', 'tempering'],
  curd_rice: ['rice', 'curd', 'tempering'],
  biryani: ['rice', 'chicken', 'fried_onion', 'saffron_milk'],
};

const DISTRACTORS = ['sugar', 'jaggery', 'coconut', 'chilli_powder', 'milk', 'tamarind', 'rava', 'curd', 'water'];
const SHELF = 7;
const DONE = [0.6, 0.8];
const COOK_RATE = 0.14; // a second: done from 4.3 s to 5.7 s

export function create(dish, { seed = 1 } = {}) {
  const recipe = RECIPES[dish.id];
  if (!recipe) throw new Error(`the stove has no recipe for ${dish.id}`);
  const r = rng(seed);
  const others = shuffle(
    r,
    DISTRACTORS.filter((d) => !recipe.includes(d)),
  ).slice(0, Math.max(2, SHELF - recipe.length));
  const shelf = shuffle(r, [...recipe, ...others]).map((id) => ({ id, label: INGREDIENTS[id].name }));
  const biryani = dish.id === 'biryani';
  const state = { added: [], level: 0, stir: 0, cooked: 0, lid: false, seal: 0 };

  const add = orderStep({
    id: 'add',
    label: 'Add from the shelf, in order',
    hint: 'The recipe’s order matters',
    options: shelf,
    want: recipe,
    get: (s) => s.added,
    set: (s, v) => {
      s.added = v;
      s.level = Math.min(
        1,
        v.reduce((a, id) => a + INGREDIENTS[id].level, 0),
      );
    },
    weight: 35,
  });
  const stir = circleStep({
    id: 'stir',
    label: 'Circle to stir',
    hint: 'Keep it moving, no lumps',
    turns: 3,
    onTurn: (s, n, d) => (s.stir += d * TURN),
    weight: 20,
    low: 'Lumpy',
  });
  const seal = circleStep({
    id: 'seal',
    label: 'Circle to seal the lid with dough',
    hint: 'All the way round the rim',
    turns: 1.5,
    onTurn: (s, n) => (s.seal = Math.min(1, n / 1.5)),
    weight: 15,
    low: 'Steam escaping',
  });
  seal.start = (s) => (s.lid = true);
  const cookStep = (id, label, next, rate, [low, high], weight) => ({
    ...watchStep({
      id,
      label,
      target: DONE,
      get: (s) => s.cooked,
      advance: (s, dt) => {
        s.cooked = Math.min(1, s.cooked + rate * dt);
        if (id === 'simmer') s.level = Math.max(0, s.level - 0.03 * dt);
      },
      start: (s) => (s.lid = id !== 'temper'),
      next,
      weight,
      judge: (s) => ({ v: bandScore(s.cooked, DONE), note: s.cooked < DONE[0] - 0.04 ? low : s.cooked > DONE[1] + 0.03 ? high : null }),
    }),
    end: (s) => (s.lid = false),
  });

  let steps;
  if (biryani) steps = [add, seal, cookStep('dum', 'Leave it on dum; open it when the rice is done', 'Break the seal', 0.12, ['Rice undercooked', 'Caught at the bottom'], 50)];
  else if (dish.id === 'curd_rice') steps = [add, stir, cookStep('temper', 'Let the mustard pop, then pour the tempering', 'Pour it in', 0.18, ['Raw tempering', 'Burnt tempering'], 45)];
  else steps = [add, stir, cookStep('simmer', 'Let it simmer; take it off when done', 'Off the heat', COOK_RATE, ['Undercooked', 'Stuck to the pot'], 45)];

  const view = (s) => ({ pot: biryani ? 'handi' : 'kadai', added: [...s.added], level: s.level, stir: s.stir, cooked: s.cooked, lid: s.lid, seal: s.seal });
  return station({ kind: 'stove', dish, steps, state, view });
}
