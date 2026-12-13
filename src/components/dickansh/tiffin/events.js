// Something that happens in a day: from day three, one day in two or so,
// a rush (three in together), the party from over the road (one big order,
// a patient table, a double tip) or the health inspector (one guest who pays
// points for four stars). Chosen by the day's number, so the manager can say
// before the day starts what it holds. The rules only: ./job.js applies
// them, the HUD announces them.
//
// eventOf(day) → an EVENTS id, or null.
// withEvent(plan, id, seed) → the plan (./regulars.js dressDay's) with the
//   event in it, and its `event`; null leaves it as it was.
// eventBonus({ r, order }) → { tip, points, marks } on top of a guest's
//   verdict r: the party's tip again ('party'), the inspector's
//   INSPECTOR_POINTS at four stars or more ('inspector').

import { DISHES } from './menu';
import { rng, shuffle } from './stations/kit';

export const EVENTS_FROM = 3;
export const INSPECTOR_POINTS = 50;
const ODDS = 0.55; // (of a day from EVENTS_FROM having one)
const PARTY_ITEMS = 3; // (and a drink: four asks, what one serving tray holds, ./stations/plating.js MAX_PLATES)
const PARTY_PATIENCE = 1.6;

export const EVENTS = {
  rush: { id: 'rush', name: 'A rush', say: 'Three come in at once' },
  party: { id: 'party', name: 'The party’s order', say: 'A big order from over the road' },
  inspector: { id: 'inspector', name: 'The inspector', say: 'The health inspector is coming' },
};
const IDS = Object.keys(EVENTS);

export function eventOf(day) {
  const d = Math.floor(day) || 0;
  if (d < EVENTS_FROM) return null;
  const r = rng(((d * 2246822519) ^ 0x3c6ef372) >>> 0);
  r();
  if (r() >= ODDS) return null;
  return IDS[Math.floor(r() * IDS.length)];
}

// (a guest an event can be: not the King, not a regular, not the first in)
const plain = (guests) => guests.map((g, i) => (i > 0 && !g.vip && !g.who ? i : -1)).filter((i) => i >= 0);

export function withEvent(plan, id, seed = 1) {
  if (!id || !EVENTS[id]) return plan;
  const r = rng(((seed >>> 0) ^ 0x1b873593 ^ (plan.day * 7187)) >>> 0);
  const guests = plan.guests.map((g) => ({ ...g }));
  if (id === 'rush' && guests.length >= 4) {
    // (three in together from somewhere after the first)
    const i = 1 + Math.floor(r() * (guests.length - 3));
    for (let k = 1; k < 3; k++) guests[i + k] = { ...guests[i + k], arrive: Math.round((guests[i].arrive + k) * 10) / 10 };
  }
  const can = plain(guests);
  if ((id === 'party' || id === 'inspector') && can.length) {
    const i = can[Math.floor(r() * can.length)];
    const g = guests[i];
    if (id === 'party') {
      const open = Object.keys(DISHES).filter((d) => DISHES[d].rank <= plan.rank);
      const foods = shuffle(r, open.filter((d) => DISHES[d].kind !== 'drink')).slice(0, PARTY_ITEMS);
      const drinks = open.filter((d) => DISHES[d].kind === 'drink');
      const items = foods.map((dish) => ({ dish, sides: [...DISHES[dish].sides] }));
      const order = { ...g.order, items, drink: drinks[0] ?? null, big: true, special: Boolean(plan.special && foods.includes(plan.special)) };
      guests[i] = { ...g, name: 'The party over the road', patience: Math.round(Math.min(600, g.patience * PARTY_PATIENCE)), order };
    } else guests[i] = { ...g, name: 'The health inspector', order: { ...g.order, inspector: true } };
  }
  return { ...plan, event: id, guests };
}

export function eventBonus({ r = null, order = null } = {}) {
  const none = { tip: 0, points: 0, marks: [] };
  if (!r || r.walked || !order) return none;
  if (order.big) return { tip: Math.max(0, r.tip || 0), points: 0, marks: ['party'] };
  if (order.inspector && r.stars >= 4) return { tip: 0, points: INSPECTOR_POINTS, marks: ['inspector'] };
  return none;
}
