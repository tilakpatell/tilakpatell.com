// A day's work at the Tiffin House: who comes in and what they order, how
// each guest rates what they got, and what the day adds up to. The rules
// only: ./run.js runs the day, the HUD shows it, the tests play it.
//
// The save, kept as SAVE_KEY: { v: 1, day (the next day to work), points,
//   tips (₹, all told), best (the best day's average stars), served,
//   learnt (the stations whose steps you've been walked through once: there
//   after, only the step's marker) }.
//   load(raw) reads one (a string or an object; anything else, a fresh one).
// planDay(save, seed) → { day, rank, guests, close }: the same for a seed.
//   A guest is { id, name, look (a seed for their face and clothes), vip,
//   arrive (s from the day's start), patience (s they'll wait to be served),
//   order: { items: [{ dish, sides, note? }], drink (a dish id or null),
//   vip } }.
//   More guests each day (four on the first, ten at most), coming sooner;
//   orders only from what is unlocked, more items as the rank rises.
//   close: the time the last guest will have gone, served or not.
// rate({ order, results, waited, patience, walked }) → { stars (0–5, in
//   halves), tip (₹), points, bill (₹), walked, notes }. results: each
//   station's score for the ticket (0–100, or a station's score() whole),
//   one an item cooked, its plating and the drink.
// asOwner(save) → the save with the Owner's points (at least), so the next
//   day is worked as the Owner, every dish and every piece of decor open.
// endDay(save, rated) → { save (the next day's), rankUp, rank, unlocked:
//   { dishes, decor } (what the day's rank-up opened), grade ('S'–'D'),
//   summary: { guests, served, walked, stars, tips, points } }.

import { DISHES, LAST_RANK, RANKS, SIDES, billOf, dishesFor, rankOf } from './menu';
import { rng, shuffle } from './stations/kit';
import { STATION_KINDS } from './stations';
import { nameOf } from '../names';

export const SAVE_KEY = 'tp-dickansh-tiffin';

const fresh = () => ({ v: 1, day: 1, points: 0, tips: 0, best: 0, served: 0, learnt: [] });
const whole = (x, lo, hi) => (Number.isFinite(Number(x)) ? Math.max(lo, Math.min(hi, Math.floor(Number(x)))) : lo);

export function load(raw) {
  let s = raw;
  if (typeof raw === 'string') {
    try {
      s = JSON.parse(raw);
    } catch {
      return fresh();
    }
  }
  if (!s || typeof s !== 'object' || Array.isArray(s)) return fresh();
  const best = Number(s.best);
  return {
    v: 1,
    day: whole(s.day ?? 1, 1, 99999),
    points: whole(s.points, 0, 1e9),
    tips: whole(s.tips, 0, 1e9),
    best: Number.isFinite(best) ? Math.max(0, Math.min(5, Math.round(best * 10) / 10)) : 0,
    served: whole(s.served, 0, 1e9),
    learnt: Array.isArray(s.learnt) ? STATION_KINDS.filter((k) => s.learnt.includes(k)) : [],
  };
}

// ── the guests ──
export const NAMES = [
  'Ravi',
  'Lakshmi',
  'Srinivas',
  'Padma',
  'Venkat',
  'Sujatha',
  'Kiran',
  'Anjali',
  'Suresh',
  'Kavya',
  'Ramesh',
  'Swathi',
  'Prasad',
  'Divya',
  'Naresh',
  'Harika',
  'Mahesh',
  'Sravani',
  'Raju',
  'Bhavani',
  'Satish',
  'Keerthi',
  'Anil',
  'Pooja',
  'Vamsi',
  'Sirisha',
  'Chaitanya',
  'Madhavi',
  'Naveen',
  'Lalitha',
  'Gopi',
  'Usha',
  'Teja',
  'Ramya',
  'Arjun',
  'Meena',
  'Karthik',
  'Jyothi',
  'Bala',
  'Hema',
];
// the party's people, over the road for a tiffin; `temper` scales patience
export const REGULARS = [
  { name: 'Ravi uncle', temper: 1.15 },
  { name: 'DJ Bunny', temper: 0.85 },
  { name: 'The photographer', temper: 0.9 },
  { name: 'Lakshmi aunty', temper: 1.1 },
  { name: 'Chintu, aged nine', temper: 0.75 },
];
export const KING = {
  get name() {
    return nameOf('king'); // (../names.js's, read when he comes in)
  },
  temper: 1.6,
};
export const KING_FROM = 5; // the first day the King may come in

// the sides a guest may ask for more of (an extra katori)
const EXTRA_SIDES = ['gongura', 'avakaya', 'podi_ghee', 'palli_chutney', 'tomato_chutney', 'coconut_chutney'];
const sideName = (id) => SIDES[id].name.toLowerCase();

function itemFor(r, dish, rank) {
  const sides = [...DISHES[dish].sides];
  if (r() < 0.15 + 0.02 * rank) {
    const chutneys = sides.filter((s) => s.endsWith('chutney'));
    if (chutneys.length && r() < 0.5) {
      const drop = chutneys[Math.floor(r() * chutneys.length)];
      return { dish, sides: sides.filter((s) => s !== drop), note: `No ${sideName(drop)}` };
    }
    const more = EXTRA_SIDES.filter((s) => !sides.includes(s));
    const add = more[Math.floor(r() * more.length)];
    if (add) return { dish, sides: [...sides, add], note: `Extra ${sideName(add)}` };
  }
  return { dish, sides };
}

function orderFor(r, open, rank, many = 0) {
  // (the King orders `many` things, a drink too, and tips three times over)
  const food = open.filter((id) => DISHES[id].kind !== 'drink');
  const drinks = open.filter((id) => DISHES[id].kind === 'drink');
  const most = many || (rank < 2 ? 1 : rank < 4 ? 2 : 3);
  let n = 1;
  while (n < most && (many || r() < 0.45)) n++;
  const items = shuffle(r, food)
    .slice(0, n)
    .map((dish) => itemFor(r, dish, rank));
  const drink = drinks.length && (many || r() < 0.35) ? drinks[Math.floor(r() * drinks.length)] : null;
  return { items, drink, vip: many > 0 };
}

export function planDay(save, seed = 1) {
  const s = load(save);
  const r = rng((seed >>> 0) ^ (s.day * 2654435761));
  const rank = rankOf(s.points);
  const open = dishesFor(rank);
  const count = Math.min(10, 3 + s.day);
  const names = shuffle(r, NAMES);
  const regulars = shuffle(r, REGULARS);
  const king = s.day >= KING_FROM && r() < 0.3;
  const gap = Math.max(14, 42 - 3 * (s.day - 1)); // seconds between guests, on average
  const hurry = 1 - Math.min(0.25, (s.day - 1) * 0.025);
  const guests = [];
  let at = 3;
  for (let i = 0; i < count; i++) {
    const vip = king && i === count - 1;
    const who = vip ? KING : regulars.length && r() < 0.15 ? regulars.pop() : { name: names[i % names.length], temper: 0.9 + r() * 0.25 };
    const order = orderFor(r, open, rank, vip ? Math.min(3, open.length) : 0);
    const asks = order.items.length + (order.drink ? 0.5 : 0);
    // (long enough for the final cooks: a dish cooks on its own for half a minute or more)
    const patience = Math.round(Math.max(90, Math.min(420, (110 + 45 * asks) * hurry * who.temper)));
    guests.push({ id: `d${s.day}g${i + 1}`, name: who.name, look: Math.floor(r() * 2 ** 31), vip, arrive: Math.round(at * 10) / 10, patience, order });
    at += gap * (0.75 + r() * 0.5);
  }
  const close = Math.ceil(Math.max(...guests.map((g) => g.arrive + g.patience)) + 15);
  return { day: s.day, rank, guests, close };
}

// ── a guest's verdict ──
const TIP_SHARE = [
  [5, 0.2],
  [4.5, 0.15],
  [4, 0.1],
  [3, 0.05],
];
const totalOf = (x) => (typeof x === 'number' ? x : (x?.total ?? 0));

export function rate({ order, results = [], waited = 0, patience = 90, walked = false } = {}) {
  const bill = billOf(order);
  if (walked) return { stars: 0, tip: 0, points: 0, bill: 0, walked: true, notes: ['Walked out'] };
  const scores = results.map((x) => Math.max(0, Math.min(100, totalOf(x))));
  const quality = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  const w = waited / Math.max(1, patience);
  // a little off from three-quarters of their patience; past it, a lot
  const late = w > 1 ? Math.min(60, 5 + (w - 1) * 100) : w > 0.75 ? (w - 0.75) * 20 : 0;
  const stars = Math.max(0.5, Math.min(5, Math.round((quality - late) / 10) / 2));
  const quick = w <= 0.5;
  const share = TIP_SHARE.find(([least]) => stars >= least)?.[1] ?? 0;
  const vip = order?.vip ? 3 : 1;
  const tip = (Math.round((bill * share) / 5) * 5 + (quick && stars >= 4 ? 10 : 0)) * vip;
  const asks = (order?.items?.length ?? 1) + (order?.drink ? 1 : 0);
  const points = (Math.round(stars * 10 * (1 + 0.25 * (asks - 1))) + (quick ? 5 : 0)) * (order?.vip ? 2 : 1);

  const notes = [];
  if (quick) notes.push('Quick!');
  else if (w > 1) notes.push('Kept waiting');
  else if (w > 0.75) notes.push('A bit slow');
  if (quality >= 95) notes.push('Spot on');
  for (const x of results) if (typeof x === 'object' && totalOf(x) < 80 && x.notes?.[0]) notes.push(x.notes[0]);
  if (quality < 50 && notes.length < 2) notes.push('Not right');
  return { stars, tip, points, bill, walked: false, notes: [...new Set(notes)].slice(0, 3) };
}

// ── the day's end ──
const GRADE_AT = [
  ['S', 4.5],
  ['A', 4],
  ['B', 3],
  ['C', 2],
];

export function asOwner(save) {
  const s = load(save);
  return { ...s, points: Math.max(s.points, RANKS[LAST_RANK].points) };
}

export function endDay(save, rated = []) {
  const s = load(save);
  const served = rated.filter((x) => !x.walked);
  const stars = rated.length ? rated.reduce((a, x) => a + (x.walked ? 0 : x.stars), 0) / rated.length : 0;
  const tips = rated.reduce((a, x) => a + (x.tip || 0), 0);
  const points = rated.reduce((a, x) => a + (x.points || 0), 0);
  const was = rankOf(s.points);
  const next = {
    v: 1,
    day: s.day + 1,
    points: s.points + points,
    tips: s.tips + tips,
    best: Math.max(s.best, Math.round(stars * 10) / 10),
    served: s.served + served.length,
    learnt: s.learnt,
  };
  const rank = rankOf(next.points);
  const opened = RANKS.slice(was + 1, rank + 1);
  return {
    save: next,
    rankUp: rank > was,
    rank,
    unlocked: { dishes: opened.flatMap((x) => x.dishes), decor: opened.flatMap((x) => x.decor) },
    grade: rated.length ? (GRADE_AT.find(([, least]) => stars >= least)?.[0] ?? 'D') : 'D',
    summary: { guests: rated.length, served: served.length, walked: rated.length - served.length, stars: Math.round(stars * 10) / 10, tips, points },
  };
}
