// The fryer’s kadai: medu vada, punugulu, mirchi bajji and poori, fried as
// you like. Out on its worktop: the raw things of each dish open (the vada
// batter, the punugulu batter, the battered chillies, the rolled pooris)
// and the slotted spoon. Drop any number in (up to eight), of any kind;
// each browns its side down at its own pace (its kind’s, a quarter either
// way), so they’re golden one by one, not together. Click one to turn it:
// then its other side fries on slowly, golden about 20–28 s after the turn
// and burnt by about 34 s (the final cook: go and do something else, come
// back for it). One never turned goes on browning its underside till it
// burns. A poori fries fast and puffs up. Lift them all out onto your tray
// whenever you like. Nothing is asked: what it is is judged when it’s
// served, the pieces of the ticket’s kind against its number.
//
// create({ open, seed }) → a station (./free.js’s). `open`: the dish ids
//   open; `seed`: each piece’s pace.
// judge(facts, dish) → { total, parts, notes }.
// facts() → { pieces: [{ kind (a dish id), brown: [side0, side1], turned }] }.
// view() → { pieces: [{ kind (its dish id), brown: [side0, side1] (0–1,
//   golden [0.5, 0.7]), up (the side facing up: 1 while side 0 fries, 0
//   once turned), puff (0–1), out (lifted out) }], inOil, lifted, count
//   (the first piece’s plate number) }.

import { DISHES } from '../menu';
import { GOLDEN, bandScore, mean, rng, tone } from './kit';
import { dishesAt, foodOf, scored } from './free';

// browning a second, by dish: golden after about 4 s a side, a poori’s in 2.5
export const RATE = { medu_vada: 0.13, punugulu: 0.16, mirchi_bajji: 0.14, poori: 0.22 };
// the other side, once turned: golden 20–28 s on, burnt (0.85) by 34 s
export const FINISH = 0.025;
export const MAX = 8;
const NOTE = { raw: 'Raw inside', pale: 'Pale', crisp: 'Too dark', burnt: 'Burnt' };
const RAW_NAME = { medu_vada: 'Vada batter', punugulu: 'Punugulu batter', mirchi_bajji: 'Battered chillies', poori: 'Rolled pooris' };
const inBand = (v) => v >= GOLDEN[0] && v <= GOLDEN[1];

// a side’s score over the pieces, and the note of the worst of them
function sides(list, side) {
  if (!list.length) return { v: 0, note: null };
  const scores = list.map((p) => (side === 1 && !p.turned ? 0 : bandScore(p.brown[side], GOLDEN)));
  if (side === 1 && list.some((p) => !p.turned)) return { v: mean(scores), note: 'Not turned' };
  const worst = list[scores.indexOf(Math.min(...scores))];
  return { v: mean(scores), note: NOTE[tone(worst.brown[side])] ?? null };
}

export function judge(f, dish) {
  const want = dish.count ?? 2;
  const mine = f.pieces.filter((p) => p.kind === dish.id);
  const others = f.pieces.length - mine.length;
  const off = Math.abs(mine.length - want);
  const drop = mine.length ? (1 - Math.min(1, 0.35 * off)) * (mine.length / f.pieces.length) : 0;
  return scored([
    { id: 'drop', weight: 20, v: drop, note: others ? 'Wrong thing fried' : mine.length < want ? 'Too few' : 'Too many' },
    { id: 'side1', weight: 40, ...sides(mine, 0) },
    { id: 'side2', weight: 40, ...sides(mine, 1) },
  ]);
}

export function create({ open, seed = 1 } = {}) {
  const kinds = dishesAt('fryer', open);
  const r = rng(seed);
  let pieces;
  const reset = () => (pieces = []);
  reset();
  // (the side frying: side 0 till it’s turned, then side 1)
  const down = (p) => (p.turned ? 1 : 0);
  const facts = () => ({ pieces: pieces.map((p) => ({ kind: p.kind, brown: [...p.brown], turned: p.turned })) });

  const api = {
    kind: 'fryer',
    get phase() {
      if (!pieces.length) return 'empty';
      if (pieces.some((p) => p.brown[down(p)] > GOLDEN[1])) return 'burning';
      return pieces.every((p) => p.turned && inBand(p.brown[1])) ? 'ready' : 'cooking';
    },
    get look() {
      return pieces[0]?.kind ?? null;
    },
    tools() {
      const list = kinds.map((id) => ({ id: `raw:${id}`, look: `raw:${id}`, how: 'drop', to: 'work', name: RAW_NAME[id] ?? DISHES[id].name }));
      if (pieces.length) list.push({ id: 'take', look: 'take:fryer', how: 'take', to: 'tray', name: 'Lift them out' });
      return list;
    },
    act(id, type, value) {
      if (id.startsWith('raw:')) {
        const kind = id.slice(4);
        if (type !== 'drop' || !kinds.includes(kind) || pieces.length >= MAX) return false;
        pieces.push({ kind, brown: [0, 0], turned: false, puff: 0, rate: (RATE[kind] ?? 0.14) * (0.75 + 0.5 * r()) });
        return true;
      }
      if (id === 'piece') {
        // (the close-up names a piece 'p<i>'; its index will do as well)
        const p = type === 'click' ? pieces[typeof value === 'string' ? Number(value.replace(/^p/, '')) : value] : null;
        if (!p || p.turned) return false;
        p.turned = true;
        return true;
      }
      return false;
    },
    tick(dt) {
      if (!(dt > 0)) return;
      for (const p of pieces) {
        const d = down(p);
        p.brown[d] = Math.min(1, p.brown[d] + (p.turned ? FINISH : p.rate) * dt);
        if (p.kind === 'poori') p.puff = p.turned ? 1 : Math.min(1, Math.max(p.puff, (p.brown[0] - 0.15) * 3));
      }
    },
    view: () => ({
      pieces: pieces.map((p) => ({ kind: p.kind, brown: [...p.brown], up: p.turned ? 0 : 1, puff: p.puff, out: false })),
      inOil: pieces.length > 0,
      lifted: false,
      count: pieces.length ? (DISHES[pieces[0].kind]?.count ?? 2) : 0,
    }),
    gauge() {
      if (!pieces.length) return null;
      const value = mean(pieces.map((p) => p.brown[down(p)]));
      return { kind: 'brown', value, target: GOLDEN, inBand: inBand(value) };
    },
    get canTake() {
      return pieces.length > 0;
    },
    facts,
    take() {
      if (!api.canTake) return null;
      const food = foodOf('fryer', facts(), judge, open);
      reset();
      return food;
    },
  };
  return api;
}
