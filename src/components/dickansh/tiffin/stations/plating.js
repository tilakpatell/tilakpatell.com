// The plating table: every plate, leaf and tumbler goes out from here. Lay
// the right base (a steel plate, a banana leaf for the meals, the tumbler
// and davara for a drink), put the dish on it from the pass (dragged off the
// ready tray), then ladle each side the ticket asks for into its katori:
// hold, and let go at a ladle's worth.
//
// create(dish, { sides }) → a station (./kit.js's), its steps 'base', 'dish'
//   (tap 'food') then 'side:<id>' for each side (`sides`, the ticket's, else
//   the dish's own).
// view() → { base (null, 'plate', 'leaf' or 'tumbler'), food (the dish's id
//   once it's on, else null), sides ({ id: amount,
//   0–1.5, a ladle's worth is 1 }), active (the side being ladled, or null),
//   pouring (the ladle held over it, pouring) }.

import { SIDES } from '../menu';
import { station } from './kit';
import { chooseStep, holdStep } from './steps';

export const BASES = [
  { id: 'plate', label: 'Steel plate' },
  { id: 'leaf', label: 'Banana leaf' },
  { id: 'tumbler', label: 'Tumbler and davara' },
];

const MAX = 1.5; // the most a katori holds, in ladles
const LADLE = [0.85 / MAX, 1.15 / MAX];
const RATE = 0.6; // ladles a second

export function create(dish, { sides } = {}) {
  const list = (sides ?? dish.sides ?? []).filter((id) => SIDES[id]);
  const state = { base: null, food: false, sides: Object.fromEntries(list.map((id) => [id, 0])), active: null };
  const base = chooseStep({ id: 'base', label: 'Lay the base', options: BASES, want: dish.serve, set: (s, v) => (s.base = v), weight: list.length ? 30 : 90, wrong: 'Wrong plate' });
  // (the dish itself, off the pass and onto it)
  const food = chooseStep({ id: 'dish', label: `Put the ${dish.name.toLowerCase()} on`, options: [{ id: 'food', label: dish.name }], want: 'food', set: (s) => (s.food = true), weight: 10 });
  const ladles = list.map((id) => {
    const name = SIDES[id].name.toLowerCase();
    const step = holdStep({
      id: `side:${id}`,
      label: `Hold to ladle the ${name}`,
      hint: 'Let go at one ladle',
      rate: RATE,
      max: MAX,
      target: LADLE,
      get: (s) => s.sides[id],
      set: (s, k, v) => (s.sides[id] = v),
      weight: 70 / list.length,
      low: `Short on ${name}`,
      high: `Too much ${name}`,
    });
    return { ...step, start: (s) => (s.active = id), end: (s) => (s.active = null) };
  });
  const view = (s) => ({ base: s.base, food: s.food ? dish.id : null, sides: { ...s.sides }, active: s.active, pouring: Boolean(s.holding && s.active) });
  return station({ kind: 'plating', dish, steps: [base, food, ...ladles], state, view });
}
