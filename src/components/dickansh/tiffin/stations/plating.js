// The plating table, free: the serving tray an order goes out on, built as
// you like. Out on it: a stack of steel plates, the banana leaves and the
// tumblers; whatever you carried over, set down on its counter; a pot of
// every side the dishes open take, a ladle in each (the appadams in a
// basket); and the bell. A base dragged onto the tray lays a plate (four at
// most); a food dragged onto a plate goes on it; a side's ladle held over a
// plate ladles it into its own katori there, as much as you hold it for (a
// ladle's worth is right); an appadam dropped on is laid. The bell sends the
// tray out (../job.js: for the ticket in the slot), and then it's judged,
// each of the ticket's asks against the plate that suits it best.
//
// create({ open }) → { kind, plates, counter, tools(), act(id, type,
//   value), tick(dt), view(), put(foods), takeAll() → the plates (the tray
//   cleared), clear() → the foods left on the counter, empty }.
//   value: the plate's index, for what's dropped or poured onto one.
// view() → { plates: [{ base, food ({ as, kind } or null), sides: { id:
//   amount (0–1.5, a ladle's worth is 1) } }], counter: [{ as, kind, name }],
//   active ({ plate, side } being ladled, or null) }.
// judgePlate(plate, dish, ladle) → { total, parts, notes }: the base and the sides
//   (`ladle`: a side's right amount, LADLE unless a better ladle's bought, ../shop.js).
// matchOrder(items, plates, cookOf) → [{ item, plate, cook, plated }]: each
//   of the ticket's asks with the plate that suits it best (each plate used
//   once). cookOf(food, dishId) → its cook's { total, notes }. matchOrder(…, ladle)
//   judges the sides by that band.

import { DISHES, SIDES } from '../menu';
import { bandScore, clamp01 } from './kit';
import { dishesAt, scored } from './free';

export const BASES = ['plate', 'leaf', 'tumbler'];
export const MAX_PLATES = 4;
const MAX = 1.5; // the most a katori holds, in ladles
export const LADLE = [0.85, 1.15];
const RATE = 0.6; // ladles a second

export function judgePlate(plate, dish, ladle = LADLE) {
  const wants = dish.sides ?? [];
  const parts = [{ id: 'base', weight: wants.length ? 30 : 90, v: plate?.base === dish.serve ? 1 : 0, note: plate?.base ? 'Wrong plate' : 'No plate' }];
  const had = Object.keys(plate?.sides ?? {}).filter((id) => plate.sides[id] > 0.04);
  const extra = had.filter((id) => !wants.includes(id));
  for (const id of wants) {
    const v = plate?.sides?.[id] ?? 0;
    const name = (SIDES[id]?.name ?? id).toLowerCase();
    const k = id === 'appadam' ? (v > 0.5 ? 1 : 0) : v <= 0.04 ? 0 : bandScore(v, ladle);
    parts.push({ id: `side:${id}`, weight: 70 / wants.length, v: k, note: v <= 0.04 ? `No ${name}` : v < ladle[0] ? `Short on ${name}` : `Too much ${name}` });
  }
  if (extra.length) parts.push({ id: 'extra', weight: 10 * extra.length, v: 0, note: `${SIDES[extra[0]]?.name ?? extra[0]} not asked for` });
  if (!wants.length && dish.kind !== 'drink') parts.push({ id: 'sides', weight: 10, v: extra.length ? 0 : 1, note: null });
  return scored(parts);
}

export function matchOrder(items, plates, cookOf, ladle = LADLE) {
  const pairs = [];
  items.forEach((item, i) =>
    plates.forEach((p, j) => {
      if (!p.food) return;
      const cook = cookOf(p.food, item.dish);
      const plated = judgePlate(p, DISHES[item.dish], ladle);
      pairs.push({ i, j, cook, plated, sum: cook.total + (item.drink ? cook.total : plated.total) });
    }),
  );
  pairs.sort((a, b) => b.sum - a.sum);
  const usedI = new Set();
  const usedJ = new Set();
  const out = items.map((item) => ({ item, plate: null, cook: { total: 0, notes: [`No ${DISHES[item.dish]?.name.toLowerCase() ?? item.dish}`] }, plated: { total: 0, notes: [] } }));
  for (const p of pairs) {
    if (usedI.has(p.i) || usedJ.has(p.j)) continue;
    usedI.add(p.i);
    usedJ.add(p.j);
    Object.assign(out[p.i], { plate: p.j, cook: p.cook, plated: p.plated });
  }
  return out;
}

export function create({ open } = {}) {
  const sides = [...new Set(['tawa', 'steamer', 'fryer', 'stove'].flatMap((k) => dishesAt(k, open)).flatMap((id) => DISHES[id].sides ?? []))];
  let plates = [];
  let counter = [];
  let pouring = null; // { plate, side }
  const api = {
    kind: 'plating',
    get plates() {
      return plates;
    },
    get counter() {
      return counter;
    },
    get empty() {
      return !plates.length && !counter.length;
    },
    phase: 'empty',
    look: null,
    tools() {
      const list = BASES.map((b) => ({ id: `base:${b}`, look: `base:${b}`, how: 'drop', to: 'tray', name: { plate: 'Steel plate', leaf: 'Banana leaf', tumbler: 'Tumbler and davara' }[b] }));
      counter.forEach((f, i) => list.push({ id: `food:${i}`, look: `food:${f.as ?? f.kind}`, how: 'drop', to: 'plate', name: f.name }));
      for (const id of sides) list.push({ id: `side:${id}`, look: id === 'appadam' ? 'appadam' : `ladle:${id}`, how: id === 'appadam' ? 'drop' : 'pour', to: 'plate', name: SIDES[id]?.name ?? id });
      list.push({ id: 'bell', look: 'bell', how: 'click', to: 'work', name: 'Ring the bell' });
      return list;
    },
    act(id, type, value) {
      const at = Number(value);
      const plate = Number.isInteger(at) ? plates[at] : null;
      if (id.startsWith('base:')) {
        const b = id.slice(5);
        if (type !== 'drop' || !BASES.includes(b) || plates.length >= MAX_PLATES) return false;
        plates.push({ base: b, food: null, sides: {} });
        return true;
      }
      if (id.startsWith('food:')) {
        const f = counter[Number(id.slice(5))];
        if (type !== 'drop' || !f || !plate || plate.food) return false;
        plate.food = f;
        counter = counter.filter((x) => x !== f);
        return true;
      }
      if (id.startsWith('side:')) {
        const s = id.slice(5);
        if (!SIDES[s]) return false;
        if (type === 'pour-end') return (pouring = null), true;
        if (!plate) return false;
        if (s === 'appadam') {
          if (type !== 'drop') return false;
          plate.sides.appadam = 1;
          return true;
        }
        if (type !== 'pour-start') return false;
        plate.sides[s] = plate.sides[s] ?? 0;
        pouring = { plate: at, side: s };
        return true;
      }
      return false;
    },
    tick(dt) {
      if (!pouring || !(dt > 0)) return;
      const p = plates[pouring.plate];
      if (!p) return void (pouring = null);
      p.sides[pouring.side] = Math.min(MAX, (p.sides[pouring.side] ?? 0) + RATE * dt);
    },
    // what you carried over, set down on the counter
    put(foods) {
      counter = [...counter, ...foods];
    },
    // the tray sent out: its plates, and the tray bare again
    takeAll() {
      const out = plates;
      plates = [];
      pouring = null;
      return out;
    },
    clear() {
      const left = [...counter, ...plates.map((p) => p.food).filter(Boolean)];
      counter = [];
      plates = [];
      pouring = null;
      return left;
    },
    view: () => ({
      plates: plates.map((p) => ({ base: p.base, food: p.food ? { as: p.food.as, kind: p.food.kind } : null, sides: { ...p.sides } })),
      counter: counter.map((f) => ({ as: f.as, kind: f.kind, name: f.name })),
      active: pouring && { ...pouring },
    }),
    gauge: () => null,
    canTake: false,
    take: () => null,
    facts: () => ({ plates: plates.length }),
    // (how full a katori is, 0–1 of what it holds)
    level: (i, side) => clamp01((plates[i]?.sides[side] ?? 0) / MAX),
  };
  return api;
}
