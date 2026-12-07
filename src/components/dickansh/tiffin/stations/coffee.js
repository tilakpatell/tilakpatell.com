// The coffee counter: filter coffee and Irani chai. Pour the decoction (or
// the tea) and then the hot milk, each a hold to its mark; the spoons of
// sugar asked for; then the long pour, tumbler to davara and back, each
// pull on the beat (a pull on it raises the froth, one off it hardly does
// and splashes), until the froth stands up, and serve it before it spills.
//
// create(dish, { sugar }) → a station (./kit.js's), its steps 'decoction',
//   'milk', 'sugar' and 'pour'. `sugar`: the spoons the guest asked for
//   (a coffee takes one, a chai two).
// view() → { drink (the dish's id), decoction (0–1 of its measure), milk
//   (0–1 of its measure), sugar (spoons), froth (0–1, right [0.6, 0.8]),
//   poured (pulls made) }.

import { station } from './kit';
import { beatStep, countStep, holdStep } from './steps';

const MARK = [0.65, 0.8];
const FROTH = [0.6, 0.8];
const FROTH_A_PULL = 0.25; // (a pull on the beat; one off it, a third of that)
const BEAT = 0.9; // seconds between pulls

export function create(dish, { sugar } = {}) {
  const chai = dish.id === 'irani_chai';
  const spoons = sugar ?? (chai ? 2 : 1);
  const state = { decoction: 0, milk: 0, sugar: 0, froth: 0, poured: 0 };

  const decoction = holdStep({
    id: 'decoction',
    label: chai ? 'Hold to pour the tea' : 'Hold to pour the decoction',
    hint: 'Let go at the mark',
    rate: 0.35,
    target: MARK,
    get: (s) => s.decoction,
    set: (s, k, v) => (s.decoction = v),
    weight: 30,
    low: 'Weak',
    high: 'Too strong',
  });
  const milk = holdStep({
    id: 'milk',
    label: 'Hold to pour the hot milk',
    hint: 'Let go at the mark',
    rate: 0.4,
    target: MARK,
    get: (s) => s.milk,
    set: (s, k, v) => (s.milk = v),
    weight: 25,
    low: 'Too little milk',
    high: 'Too milky',
  });
  const sweet = countStep({
    id: 'sugar',
    label: 'Tap for sugar',
    hint: `${spoons} ${spoons === 1 ? 'spoon' : 'spoons'}`,
    option: { id: 'spoon', label: 'A spoon of sugar' },
    want: spoons,
    max: 6,
    per: 0.5,
    get: (s) => s.sugar,
    set: (s, n) => (s.sugar = n),
    weight: 15,
    low: 'Not sweet enough',
    high: 'Too sweet',
  });
  const pour = beatStep({
    id: 'pour',
    label: 'Pull it on the beat, tumbler to davara',
    hint: 'Serve when the froth stands up',
    every: BEAT,
    on: FROTH_A_PULL,
    off: FROTH_A_PULL / 3,
    get: (s) => s.froth,
    set: (s, v) => (s.froth = v),
    onBeat: (s) => (s.poured += 1),
    target: FROTH,
    next: 'Serve',
    weight: 30,
    low: 'Flat',
    high: 'Spilt',
  });
  const view = (s) => ({ drink: dish.id, decoction: s.decoction, milk: s.milk, sugar: s.sugar, froth: s.froth, poured: s.poured });
  return station({ kind: 'coffee', dish, steps: [decoction, milk, sweet, pour], state, view });
}
