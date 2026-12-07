// What the Tiffin House's HUD (./TiffinHud.jsx) shows in place of words, as
// Papa's games guide a cook: a step's name in a word, a score as a tier and
// its stars, a guest's wait as a face, a meter drawn as what it measures,
// and where a ticket's dish is waiting. Pure, and tested.
//
// stepWord(stepId) → 'Pour', 'Brown', 'Chutney', …
// tier(score 0–100) → { word, tone: 'top' | 'good' | 'fair' | 'bad', stars 0–5 }
// mood(wait 0–1) → 'happy' | 'fine' | 'cross' | 'leaving'
// gauge(controls, stepId) → null (a tap, a choice, a cut), or { kind: 'level' | 'brown' | 'time',
//   value, target, inBand }: a level fills (a pour, a ladle, a pull), a
//   browning runs pale to burnt, a time runs on (the idlis steaming)
// work(ticketItem) → { at: the station it waits at, or null, done }
// waiting(job) → { window: the line, <station>: dishes waiting there }
// pictured(optionId) → whether ./hud/icons.jsx draws it (a fold, a base)
// onShelf(controls) → whether a step's choices are things to cook with (the
//   stove's ingredients, the tawa's toppings), set out on the worktop in 3D
//   to be clicked (./bins.js) rather than as the HUD's buttons

import { TOPPINGS } from './menu';
import { INGREDIENTS } from './stations/stove';

const WORDS = {
  pour: 'Pour',
  spread: 'Spread',
  cook: 'Brown',
  toppings: 'Top',
  fold: 'Fold',
  fill: 'Fill',
  steam: 'Steam',
  drop: 'Drop',
  side1: 'Fry',
  side2: 'Flip',
  add: 'Add',
  stir: 'Stir',
  seal: 'Seal',
  simmer: 'Simmer',
  temper: 'Temper',
  dum: 'Dum',
  base: 'Plate',
  decoction: 'Brew',
  milk: 'Milk',
  sugar: 'Sugar',
  cut: 'Cut',
  stuff: 'Stuff',
  clean: 'Clean',
};
// (a side's word: the last of its name that says what it is)
const SIDE_WORDS = {
  coconut_chutney: 'Chutney',
  palli_chutney: 'Peanut',
  tomato_chutney: 'Tomato',
  allam_chutney: 'Ginger',
  gongura: 'Gongura',
  avakaya: 'Avakaya',
  sambar: 'Sambar',
  rasam: 'Rasam',
  podi_ghee: 'Podi',
  curd: 'Curd',
  appadam: 'Appadam',
  aloo_curry: 'Potato',
  salan: 'Salan',
  raita: 'Raita',
  pappu: 'Pappu',
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function stepWord(id = '') {
  if (id.startsWith('side:')) {
    const s = id.slice(5);
    return SIDE_WORDS[s] ?? cap(s.split('_')[0]);
  }
  return (
    WORDS[id] ??
    cap(
      id
        .replace(/[_\d]+/g, ' ')
        .trim()
        .split(' ')[0] || 'Step',
    )
  );
}

const TIERS = [
  { at: 95, word: 'Perfect', tone: 'top' },
  { at: 85, word: 'Great', tone: 'good' },
  { at: 70, word: 'Good', tone: 'good' },
  { at: 50, word: 'Okay', tone: 'fair' },
  { at: 0, word: 'Poor', tone: 'bad' },
];
export function tier(score = 0) {
  const s = Math.max(0, Math.min(100, score));
  const t = TIERS.find((x) => s >= x.at);
  return { word: t.word, tone: t.tone, stars: s >= 95 ? 5 : Math.floor(s / 20) };
}

export const mood = (wait = 0) => (wait < 0.35 ? 'happy' : wait < 0.65 ? 'fine' : wait < 0.88 ? 'cross' : 'leaving');

const inBand = (v, t) => Boolean(t) && v >= t[0] && v <= t[1];
const BROWNING = new Set(['cook', 'side1', 'side2']);
export function gauge(c, step = '') {
  if (!c || c.type === 'tap' || c.type === 'choose' || c.type === 'cut') return null;
  const value = Math.max(0, Math.min(1, c.value ?? 0));
  const target = c.target ?? null;
  const kind = c.type === 'wait' ? (BROWNING.has(step) ? 'brown' : 'time') : 'level';
  return { kind, value, target, inBand: inBand(value, target) };
}

export function work(i) {
  if (i.drink) return i.cook == null ? { at: i.station, done: false } : { at: null, done: true };
  if (i.cook == null) return { at: i.station, done: false };
  if (i.plate == null) return { at: 'plating', done: false };
  return { at: null, done: true };
}

// how much waits at each place: the line at the window, each station's dishes
export function waiting(j) {
  const n = { window: j.line.length };
  for (const t of j.tickets) {
    for (const i of t.items) {
      const w = work(i);
      if (w.at) n[w.at] = (n[w.at] ?? 0) + 1;
    }
  }
  return n;
}

const PICTURED = new Set(['roll', 'triangle', 'half', 'plate', 'leaf', 'tumbler']);
export const pictured = (id) => PICTURED.has(id);

export const onShelf = (c) => Boolean((c?.type === 'tap' || c?.type === 'choose') && c.options?.length > 1 && c.options.every((o) => INGREDIENTS[o.id] || TOPPINGS[o.id]));
