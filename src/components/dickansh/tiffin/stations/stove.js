// The stove: upma, pongal, the meals' pappu, curd rice, the Hyderabadi
// biryani and the Andhra and Telangana curries. Some want work on the board
// first (PREP): the brinjals slit and stuffed for gutti vankaya, the mutton,
// the chicken and the fish cut into pieces, the okra into rounds, the
// tomatoes and the chillies chopped, the prawns cleaned. Then take what the
// recipe wants off the shelf in its order (the shelf has a few things it
// doesn't want), stir (circle, scraping off what catches), then it simmers
// on its own under the lid for half a minute or more (the final cook: come back and take it off
// when it's done, or it catches).
// The curd rice and the pulihora are stirred, then their tempering poured
// in when the mustard pops; the fish isn't stirred, or it breaks; the
// brinjals aren't, or they fall apart; the biryani isn't stirred but sealed
// with dough round the lid (circle) and left on dum.
//
// RECIPES: dish id → the ingredient ids in order. INGREDIENTS: id → { name,
//   colour, level (how far it fills the pot) }. PREP: dish id → its board
//   work, [{ kind: 'cut' | 'count', what (the board's: 'brinjal', 'mutton',
//   'chicken', 'fish', 'okra', 'tomato', 'chilli', 'prawn'), … }].
// create(dish, { seed }) → a station (./kit.js's), its steps the prep
//   ('cut', 'stuff', 'clean'), 'add', then 'stir' and 'simmer' ('stir' and
//   'temper' for curd rice and pulihora; 'simmer' alone for the fish and
//   the brinjals; 'seal' and 'dum' for the biryani).
// view() → { pot ('kadai' | 'handi'), added ([ids] in the order they went
//   in), level (0–1), stir (radians turned), spots ([angle, heat 0–1] of
//   each bit caught on the bottom while it's stirred), cooked (0–1, done [0.6, 0.8]),
//   lid, seal (0–1, the biryani's dough), board (while there's board work:
//   { what, knife (0–1 along it), cuts, marks, done (how many stuffed or
//   cleaned), of }, else null) }.

import { TURN, mid, rng, shuffle, station } from './kit';
import { circleStep, countStep, cutStep, finishStep, orderStep } from './steps';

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
  brinjal: { name: 'Stuffed brinjals', colour: 0x4a2050, level: 0.3 },
  peanuts: { name: 'Peanuts', colour: 0xc08a50, level: 0.03 },
  turmeric: { name: 'Turmeric', colour: 0xe8a81a, level: 0.01 },
  ginger_garlic: { name: 'Ginger-garlic paste', colour: 0xd8c08a, level: 0.02 },
  green_chilli: { name: 'Green chillies', colour: 0x3a7a1a, level: 0.02 },
  mutton: { name: 'Mutton', colour: 0x8a2a1e, level: 0.3 },
  gongura: { name: 'Gongura leaves', colour: 0x2f4a1e, level: 0.08 },
  kodi: { name: 'Chicken', colour: 0xe8b8a0, level: 0.3 },
  fish: { name: 'Fish', colour: 0xd8d8d0, level: 0.25 },
  prawns: { name: 'Prawns', colour: 0xe88a5a, level: 0.22 },
  okra: { name: 'Okra', colour: 0x5a8a2a, level: 0.25 },
};
for (const [id, it] of Object.entries(INGREDIENTS)) it.id = id;

export const RECIPES = {
  upma: ['oil', 'mustard', 'curry_leaves', 'onion', 'rava', 'water'],
  pongal: ['ghee', 'pepper', 'cumin', 'rice_dal', 'water'],
  andhra_meals: ['toor_dal', 'tomato', 'tamarind', 'tempering'],
  curd_rice: ['rice', 'curd', 'tempering'],
  biryani: ['rice', 'chicken', 'fried_onion', 'saffron_milk'],
  tomato_pappu: ['toor_dal', 'tomato', 'turmeric', 'water', 'tempering'],
  pulihora: ['oil', 'mustard', 'peanuts', 'green_chilli', 'tamarind', 'rice'],
  bendakaya_fry: ['oil', 'mustard', 'okra', 'chilli_powder', 'peanuts'],
  gutti_vankaya: ['oil', 'mustard', 'onion', 'brinjal', 'tamarind'],
  kodi_kura: ['oil', 'onion', 'ginger_garlic', 'kodi', 'chilli_powder', 'water'],
  chepala_pulusu: ['oil', 'mustard', 'onion', 'tamarind', 'chilli_powder', 'fish'],
  gongura_mutton: ['oil', 'onion', 'ginger_garlic', 'mutton', 'chilli_powder', 'gongura'],
  royyala_iguru: ['oil', 'onion', 'prawns', 'chilli_powder', 'curry_leaves'],
};

// the board's work before the pot
export const PREP = {
  tomato_pappu: [{ kind: 'cut', id: 'cut', what: 'tomato', label: 'Chop the tomatoes', marks: 4 }],
  pulihora: [{ kind: 'cut', id: 'cut', what: 'chilli', label: 'Slit the green chillies', marks: 3 }],
  bendakaya_fry: [{ kind: 'cut', id: 'cut', what: 'okra', label: 'Cut the okra into rounds', marks: 6, speed: 0.45 }],
  gutti_vankaya: [
    { kind: 'cut', id: 'cut', what: 'brinjal', label: 'Slit each brinjal', marks: 4 },
    { kind: 'count', id: 'stuff', what: 'brinjal', label: 'Stuff each brinjal with the peanut masala', option: 'Stuff', want: 4 },
  ],
  kodi_kura: [{ kind: 'cut', id: 'cut', what: 'chicken', label: 'Cut the chicken into pieces', marks: 5 }],
  chepala_pulusu: [{ kind: 'cut', id: 'cut', what: 'fish', label: 'Cut the fish into steaks', marks: 4 }],
  gongura_mutton: [{ kind: 'cut', id: 'cut', what: 'mutton', label: 'Cut the mutton', marks: 5, speed: 0.65 }],
  royyala_iguru: [{ kind: 'count', id: 'clean', what: 'prawn', label: 'Clean each prawn', option: 'Clean', want: 6 }],
};
// how a dish goes in the pot, past the defaults (stirred, then simmered)
const COOK = {
  curd_rice: { then: 'temper' },
  pulihora: { then: 'temper' },
  gutti_vankaya: { stir: false, label: 'Let the brinjals cook through; don’t stir them' },
  chepala_pulusu: { stir: false, label: 'Let the fish cook in the pulusu; don’t stir it', high: 'The fish broke up' },
  gongura_mutton: { rate: 0.1, label: 'Simmer till the mutton is tender', low: 'Tough mutton' },
  kodi_kura: { rate: 0.12, low: 'Chicken undercooked' },
  royyala_iguru: { rate: 0.2, label: 'Fry till the masala clings; prawns cook fast', high: 'Rubbery prawns' },
  bendakaya_fry: { rate: 0.16, label: 'Fry till crisp', low: 'Slimy okra', high: 'Burnt okra' },
};

const DISTRACTORS = ['sugar', 'jaggery', 'coconut', 'chilli_powder', 'milk', 'tamarind', 'rava', 'curd', 'water', 'peanuts', 'turmeric', 'gongura'];
const SHELF = 7;
const DONE = [0.6, 0.8];
const COOK_RATE = 0.14; // the simmer's pace: done after 4.5 / rate seconds (32 s), slower for meat

// the stirring as a game: bits catch on the pot's bottom one after another
// (somewhere ahead of the ladle), darkening as they heat; the ladle coming
// round over one scrapes it off, and one left too long burns on. Stop
// stirring, or go too slowly, and they catch. The step's turns done, it
// ends once the last is scraped (or has burnt).
export const STICK = { every: 0.9, burn: 2.6, reach: 0.3 };
function sticking(step, r) {
  let next = 0;
  const turned = (s) => step.controls(s).value >= 1;
  return {
    ...step,
    start(s) {
      step.start?.(s);
      s.spots = [];
      s.caught = 0;
      s.scraped = 0;
      next = STICK.every * 0.6;
    },
    end(s) {
      step.end?.(s);
      s.spots = [];
    },
    controls: (s) => ({ ...step.controls(s), spots: s.spots.length, caught: s.caught }),
    act(s, type, value) {
      if (type !== 'circle') return step.act(s, type, value);
      const from = s.stir;
      const out = step.act(s, type, value);
      const swept = s.stir - from;
      s.spots = s.spots.filter((p) => {
        const d = (((p.a - from) % TURN) + TURN) % TURN;
        const hit = d <= swept + STICK.reach || d >= TURN - STICK.reach;
        if (hit) s.scraped += 1;
        return !hit;
      });
      return out === true ? s.spots.length === 0 : out;
    },
    tick(s, dt) {
      step.tick?.(s, dt);
      if (!turned(s) && (next -= dt) <= 0) {
        next = STICK.every * (0.75 + r() * 0.5);
        // (ahead of the ladle, never right under it)
        s.spots.push({ a: s.stir + Math.PI * (0.5 + r()), heat: 0 });
      }
      s.spots = s.spots.filter((p) => {
        p.heat += dt / STICK.burn;
        if (p.heat < 1) return true;
        s.caught += 1;
        return false;
      });
      return turned(s) && s.spots.length === 0;
    },
    score(s) {
      const b = step.score(s);
      const all = s.caught + s.scraped;
      const k = all ? s.caught / all : 0;
      return { v: b.v * (1 - 0.6 * k), note: s.caught ? 'Caught at the bottom' : b.note };
    },
  };
}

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
  const state = { added: [], level: 0, stir: 0, cooked: 0, lid: false, seal: 0, knife: 0, cuts: [], marks: [], board: null, done: 0 };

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
    pace: { band: [0.5, 1.8], fast: 'Splashed it: stir slower', slow: 'Caught: stir quicker' },
    onTurn: (s, n, d) => (s.stir += d * TURN),
    weight: 20,
    low: 'Lumpy',
  });
  // (bits catch on the pot's bottom as it's stirred, scraped off by the ladle coming round)
  const stirring = sticking(stir, r);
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
  // (the pot's last cooking, on its own under the lid: slower for meat, quick
  // for prawns; about half a minute, then catching at the bottom)
  const cookStep = (id, label, rate, [low, high], weight) => {
    const secs = Math.max(24, Math.round(4.5 / rate));
    return finishStep({
      id,
      label,
      hint: 'Go and cook something else; come back when it’s done',
      secs,
      band: Math.round(secs * 0.3),
      burn: Math.round(secs * 0.5),
      start: (s) => {
        s.lid = id !== 'temper';
        s.full = s.level;
      },
      end: (s) => (s.lid = false),
      set: (s, t, k) => {
        s.cooked = k(0, mid(DONE));
        // (a simmer cooks down a little)
        if (id === 'simmer') s.level = Math.max(0, s.full - 0.15 * s.cooked);
      },
      weight,
      low,
      high,
    });
  };

  // the board's work: each step shows its board, and puts it away after
  const prep = (PREP[dish.id] ?? []).map((p, i, all) => {
    const st =
      p.kind === 'cut'
        ? cutStep({ id: p.id, label: p.label, marks: p.marks, speed: p.speed, what: p.what, weight: 20 })
        : countStep({
            id: p.id,
            label: p.label,
            option: { id: p.id, label: p.option },
            want: p.want,
            max: p.want,
            per: 0.5,
            get: (s) => s.done,
            set: (s, v) => (s.done = v),
            weight: 15,
            low: p.id === 'clean' ? 'Prawns not cleaned' : 'Brinjals not stuffed',
          });
    const begin = st.start;
    return {
      ...st,
      start: (s) => {
        begin?.(s);
        s.board = p.what;
        s.done = 0;
        s.of = p.kind === 'count' ? p.want : 0;
        // (the cuts stay on the board for the stuffing that follows)
        if (p.kind === 'count') s.marks = s.marks.length ? s.marks : Array.from({ length: p.want }, (_, k) => 0.15 + (0.7 * (k + 0.5)) / p.want);
      },
      end: (s) => {
        if (i === all.length - 1) s.board = null;
      },
    };
  });

  const how = COOK[dish.id] ?? {};
  let steps;
  if (biryani) steps = [add, seal, cookStep('dum', 'On dum under the seal', 0.12, ['Rice undercooked', 'Caught at the bottom'], 50)];
  else if (how.then === 'temper') steps = [add, stirring, cookStep('temper', 'The mustard popping in the tempering', 0.18, ['Raw tempering', 'Burnt tempering'], 45)];
  else {
    const simmer = cookStep('simmer', how.label ?? 'Simmering under the lid', how.rate ?? COOK_RATE, [how.low ?? 'Undercooked', how.high ?? 'Stuck to the pot'], 45);
    steps = how.stir === false ? [add, simmer] : [add, stirring, simmer];
  }
  steps = [...prep, ...steps];

  const view = (s) => ({
    pot: biryani ? 'handi' : 'kadai',
    added: [...s.added],
    level: s.level,
    stir: s.stir,
    spots: (s.spots ?? []).map((p) => [p.a, p.heat]),
    cooked: s.cooked,
    lid: s.lid,
    seal: s.seal,
    board: s.board ? { what: s.board, knife: s.knife, cuts: [...s.cuts], marks: [...s.marks], done: s.done, of: s.of ?? 0 } : null,
  });
  return station({ kind: 'stove', dish, steps, state, view });
}
