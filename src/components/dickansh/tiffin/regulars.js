// The house's book: the regulars it knows from day to day, and the day's
// special on the board. A regular (./day.js REGULARS, and the King) always
// asks for the dish they like best first; once they've been served here
// before, the house knows it as their usual, marks it on their ticket, and
// they tip for it got right (./pass.js bonus). From the second day one of
// them comes in every day. The special is one dish open at the rank, the
// same all day, which more of the day's guests ask for and which pays more
// points (./pass.js). The rules only: ./job.js keeps the book, the HUD
// shows it.
//
// The book is kept inside the day's save (./day.js SAVE_KEY), as its
// `book`: { v: 1, regulars: { [id]: { visits, usual (a dish id), stars
//   (the last time's) } }, streak (the best streak at the pass), specials
//   (the day's specials served, all told) }. readBook(raw) reads it from the
//   stored save (a string or an object); an old save has none, a fresh one.
// specialOf(day, open) → a dish id (a food open at the rank), or null.
// usualOf(id, open, book) → the regular's usual: the one on the book if it's
//   open, else the first open of the dishes they like (LIKES).
// dressDay(plan, book, seed) → the plan (./day.js planDay's) with its
//   `special`, a regular in from REGULARS_FROM on, each regular's usual first
//   on their order (order.usual once they've been before, guest.visits),
//   and the special asked for by SPECIAL_ODDS more of the rest
//   (order.special when it's on an order).
// bookAfter(book, { seen: [{ who, dish, stars, walked }], streak, specials })
//   → the book once a day is done.

import { DISHES } from './menu';
import { KING, REGULARS } from './day';
import { rng } from './stations/kit';

export const REGULARS_FROM = 2;
export const SPECIAL_ODDS = 0.4;

// what each likes best, first open first
export const LIKES = {
  ravi: ['pongal', 'idli'],
  bunny: ['mirchi_bajji', 'punugulu', 'medu_vada'],
  photo: ['onion_uttapam', 'masala_dosa'],
  lakshmi: ['pesarattu', 'plain_dosa'],
  chintu: ['plain_dosa'],
  [KING.id]: ['masala_dosa'],
};
const KNOWN = new Set(Object.keys(LIKES));

export const freshBook = () => ({ v: 1, regulars: {}, streak: 0, specials: 0 });
const whole = (x) => (Number.isFinite(Number(x)) ? Math.max(0, Math.floor(Number(x))) : 0);

export function readBook(raw) {
  let s = raw;
  if (typeof raw === 'string') {
    try {
      s = JSON.parse(raw);
    } catch {
      return freshBook();
    }
  }
  const b = s && typeof s === 'object' && !Array.isArray(s) ? s.book : null;
  if (!b || typeof b !== 'object' || Array.isArray(b)) return freshBook();
  const regulars = {};
  for (const [id, x] of Object.entries(b.regulars && typeof b.regulars === 'object' ? b.regulars : {})) {
    if (!KNOWN.has(id) || !x || typeof x !== 'object') continue;
    const visits = whole(x.visits);
    if (visits < 1 || !DISHES[x.usual]) continue;
    const stars = Number(x.stars);
    regulars[id] = { visits, usual: x.usual, stars: Number.isFinite(stars) ? Math.max(0, Math.min(5, Math.round(stars * 2) / 2)) : 0 };
  }
  return { v: 1, regulars, streak: whole(b.streak), specials: whole(b.specials) };
}

const foodsOf = (open) => open.filter((id) => DISHES[id] && DISHES[id].kind !== 'drink');

export function specialOf(day, open) {
  const foods = foodsOf(open);
  if (!foods.length) return null;
  const r = rng(((Math.floor(day) || 1) * 2654435761) ^ 0x51ec1a1);
  r();
  return foods[Math.floor(r() * foods.length)];
}

export function usualOf(id, open, book) {
  const had = book?.regulars?.[id]?.usual;
  if (had && open.includes(had)) return had;
  return (LIKES[id] ?? []).find((d) => open.includes(d)) ?? foodsOf(open)[0] ?? null;
}

const itemOf = (dish) => ({ dish, sides: [...DISHES[dish].sides] });
// (the dish first on the order, and only once)
const first = (order, dish) => ({ ...order, items: [itemOf(dish), ...order.items.filter((i) => i.dish !== dish)].slice(0, Math.max(1, order.items.length)) });

export function dressDay(plan, book = freshBook(), seed = 1) {
  const open = Object.keys(DISHES).filter((id) => DISHES[id].rank <= plan.rank);
  const special = specialOf(plan.day, open);
  const r = rng(((seed >>> 0) ^ 0x7f4a7c15 ^ (plan.day * 40503)) >>> 0);
  let guests = plan.guests.map((g) => ({ ...g, who: g.who ?? null, visits: 0 }));
  // (from the second day, one of the party's people over for their usual, if none came)
  const regular = (g) => g.who && g.who !== KING.id;
  if (plan.day >= REGULARS_FROM && !guests.some(regular)) {
    const can = guests.map((g, i) => (g.vip ? -1 : i)).filter((i) => i >= 0);
    const free = REGULARS.filter((x) => !guests.some((g) => g.name === x.name));
    if (can.length && free.length) {
      const i = can[Math.floor(r() * can.length)];
      const who = free[Math.floor(r() * free.length)];
      guests[i] = { ...guests[i], name: who.name, who: who.id };
    }
  }
  guests = guests.map((g) => {
    let order = g.order;
    if (g.who) {
      const usual = usualOf(g.who, open, book);
      const visits = book?.regulars?.[g.who]?.visits ?? 0;
      if (usual) order = { ...first(order, usual), usual: visits > 0 ? usual : null };
      g = { ...g, visits };
    } else if (special && !order.items.some((i) => i.dish === special) && r() < SPECIAL_ODDS) order = first(order, special);
    return { ...g, order: { ...order, special: Boolean(special && order.items.some((i) => i.dish === special)) } };
  });
  return { ...plan, special, guests };
}

export function bookAfter(book, { seen = [], streak = 0, specials = 0 } = {}) {
  const b = readBook({ book });
  const regulars = { ...b.regulars };
  for (const x of seen) {
    if (!x?.who || x.walked || !KNOWN.has(x.who) || !DISHES[x.dish]) continue;
    const was = regulars[x.who];
    regulars[x.who] = { visits: (was?.visits ?? 0) + 1, usual: was?.usual ?? x.dish, stars: Math.max(0, Math.min(5, Math.round((Number(x.stars) || 0) * 2) / 2)) };
  }
  return { v: 1, regulars, streak: Math.max(b.streak, whole(streak)), specials: b.specials + whole(specials) };
}
