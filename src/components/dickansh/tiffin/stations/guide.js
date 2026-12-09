// What to do next at a station, in broad steps: “Pour the batter”, “Spread
// it”, “Fold it”, never which batter or which fold (that's the ticket's to
// say, and the cook's to know). Each station's steps, in their order, and
// the first not yet done as the one to do now; a step done out of order
// counts. The dish (the one the tickets want there, or what the work is
// most like) shapes the list: an uttapam is turned, not folded; a curry
// whose meat is worked on the board starts there; the biryani is sealed,
// not stirred; toppings only when the dish has any.
//
// guideOf(kind, view, dish, extra) → { steps: [words], done ([bool] each),
//   at (the step to do now: an index into steps) } or null (nothing to guide). view: the
//   station's view(); dish: a dish id or null; extra: { slot } at the
//   plating table (a ticket in its slot).

import { DISHES } from '../menu';
import { GOLDEN } from './kit';
import { LIFT, TURNS, ROUND } from './tawa';
import { BOARD, COOK, PREP, RECIPES, STIR_TURNS } from './stove';
import { FILL } from './steamer';
import { FROTH } from './coffee';

const TAU = Math.PI * 2;
const ON = 0.04; // (a measure poured that's more than a drip)

const STEPS = {
  tawa(v, dish) {
    const d = DISHES[dish];
    const uttapam = Boolean(d && !d.fold);
    const poured = v.batter > ON;
    const extras = d?.extras ?? [];
    const on = [...(v.toppings ?? []), v.filling].filter(Boolean);
    const list = [
      ['Pour the batter', poured],
      uttapam ? ['Round it off', v.spread >= ROUND[0] / TURNS] : ['Spread it thin', v.spread >= 0.9],
    ];
    if (extras.length) list.push(['Add the toppings', extras.every((t) => on.includes(t)) || Boolean(v.folded)]);
    list.push(uttapam ? [v.brown < LIFT[0] && !v.flipped ? 'Turn it when the bubbles set' : 'Turn it over', v.flipped] : [v.brown < LIFT[0] && !v.oiled ? 'Oil it when the edge lifts' : 'Oil the edge', v.oiled]);
    list.push(['Cook it golden', v.brown >= GOLDEN[0]]);
    if (!uttapam) list.push(['Fold it', Boolean(v.folded)]);
    list.push(['Take it off', false]);
    return list;
  },
  steamer(v) {
    const filled = v.moulds.filter((m) => m > ON);
    const cooking = v.cooked > 0;
    return [
      ['Fill the moulds', cooking || v.lid || (filled.length > 0 && filled.every((m) => m >= FILL[0] - 0.05))],
      ['Put the lid on', v.lid || cooking],
      ['Let them steam', v.cooked >= 0.6],
      ['Lift them out', false],
    ];
  },
  fryer(v) {
    const ps = (v.pieces ?? []).filter((p) => !p.out);
    return [
      ['Drop them in', ps.length > 0],
      ['Turn each one', ps.length > 0 && ps.every((p) => p.up === 0)],
      ['Fry them golden', ps.length > 0 && ps.every((p) => p.brown[1] >= GOLDEN[0])],
      ['Lift them out', false],
    ];
  },
  coffee(v) {
    return [
      ['Pour the brew', v.decoction > ON],
      ['Add the milk', v.milk > ON],
      ['Add sugar', v.sugar > 0],
      ['Pull it frothy', v.froth >= FROTH[0]],
      ['Take it off', false],
    ];
  },
  stove(v, dish) {
    const how = COOK[dish] ?? {};
    const want = RECIPES[dish] ?? [];
    const added = v.added ?? [];
    const list = [];
    // (the board's work done: what it was worked on gone into the pot)
    if (PREP[dish]) list.push([v.board ? 'Work it on the board, then tip it in' : 'Start on the board', !v.board && PREP[dish].every((p) => added.some((id) => BOARD[id] === p.what))]);
    list.push(['Add what goes in', want.length ? want.every((id) => added.includes(id)) : added.length > 0]);
    if (how.seal) list.push(['Put the lid on', v.lid || v.cooked > 0], ['Seal the lid', v.seal >= 0.9]);
    else {
      if (how.stir !== false) list.push(['Stir it', v.stir >= STIR_TURNS * TAU * 0.9]);
      list.push(['Put the lid on', v.lid || v.cooked > 0]);
    }
    list.push(['Let it simmer', v.cooked >= 0.6], ['Take it off', false]);
    return list;
  },
  plating(v, _dish, extra) {
    const plates = v.plates ?? [];
    return [
      ['Drag a ticket in', extra?.slot != null],
      ['Lay a plate', plates.length > 0],
      ['Put the food on', plates.some((p) => p.food)],
      ['Ladle the sides', plates.some((p) => Object.keys(p.sides ?? {}).length > 0)],
      ['Ring the bell', false],
    ];
  },
};

export function guideOf(kind, view, dish = null, extra = {}) {
  const make = STEPS[kind];
  if (!make || !view) return null;
  const list = make(view, dish, extra);
  const at = list.findIndex(([, done]) => !done);
  return { steps: list.map(([w]) => w), done: list.map(([, d]) => Boolean(d)), at: at < 0 ? list.length - 1 : at };
}
