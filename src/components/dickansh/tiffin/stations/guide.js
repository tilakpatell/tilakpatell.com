// What to do next at a station, in broad steps, each with what to look for
// to know when: “Oil the edge, once it starts to colour”, “Fold it, when
// it's golden brown”. Never which batter or which fold (that's the
// ticket's to say, and the cook's to know), and never a wait: no step is
// “cook it” or “let it simmer”, the next thing to do says what it waits
// for instead, by what's to be seen (the colour, the bubbles, the froth;
// under a lid, where the food can't be seen, the station's meter). Each station's steps, in their order, and the first not yet
// done as the one to do now; a step done out of order counts. The dish
// (the one the tickets want there, or what the work is most like) shapes
// the list: an uttapam is turned, not folded; a curry whose meat is worked
// on the board starts there; the biryani is sealed, not stirred; toppings
// only when the dish has any.
//
// guideOf(kind, view, dish, extra) → { steps: [words], cues: [what to look
//   for, or ''], done ([bool] each), at (the step to do now: an index into
//   steps), wants ([what each step wants the hand on: a tool's id, a kind of
//   them ending ':' ('batter:', 'top:', 'add:': where they are, never which one,
//   that's the ticket's), 'work' (the work itself) or 'slot' (the plating table's
//   ticket slot, in the HUD)], for the first day's pointer, ../pointer.js) } or null
//   (nothing to guide). view: the station's view(); dish:
//   a dish id or null; extra: { slot } at the plating table (a ticket in
//   its slot).

import { DISHES } from '../menu';
import { TURNS, ROUND } from './tawa';
import { BOARD, COOK, PREP, RECIPES, STIR_TURNS } from './stove';
import { FILL } from './steamer';
import { FROTH } from './coffee';

const TAU = Math.PI * 2;
const ON = 0.04; // (a measure poured that's more than a drip)

// each step: [what to do, done, what to look for, what it wants the hand on]
const STEPS = {
  tawa(v, dish) {
    const d = DISHES[dish];
    const uttapam = Boolean(d && !d.fold);
    const extras = d?.extras ?? [];
    const on = [...(v.toppings ?? []), v.filling].filter(Boolean);
    const list = [['Pour the batter', v.batter > ON, 'a ladle’s worth, in the middle', 'batter:']];
    if (uttapam) list.push(['Round it off', v.spread >= ROUND[0] / TURNS, 'a little: an uttapam stays thick', 'spread']);
    else list.push(['Spread it', v.spread >= 0.9, 'till it’s thin right to the edge', 'spread']);
    if (extras.length) list.push(['Add the toppings', extras.every((t) => on.includes(t)) || Boolean(v.folded) || Boolean(v.flipped), uttapam ? 'onto the wet batter, before turning' : 'while it’s soft, before you fold it', 'top:']);
    if (uttapam) {
      list.push(['Turn it over', v.flipped, 'when the bubbles stop rising', 'turn']);
      list.push(['Take it off', false, 'when it’s golden underneath', 'take']);
    } else {
      list.push(['Oil the edge', v.oiled, 'once it starts to colour', 'oil']);
      list.push(['Fold it', Boolean(v.folded), 'when it’s golden, before it darkens', 'work']);
      list.push(['Take it off', false, 'straight away, while it’s crisp', 'take']);
    }
    return list;
  },
  steamer(v) {
    const filled = v.moulds.filter((m) => m > ON);
    const cooking = v.cooked > 0;
    return [
      ['Fill the moulds', cooking || v.lid || (filled.length > 0 && filled.every((m) => m >= FILL[0] - 0.05)), 'three-quarters full: an idli rises', 'batter'],
      ['Put the lid on', v.lid || cooking, '', 'lid'],
      ['Lift them out', false, 'when the meter reaches the green', 'take'],
    ];
  },
  fryer(v) {
    const ps = (v.pieces ?? []).filter((p) => !p.out);
    return [
      ['Drop them in', ps.length > 0, '', 'raw:'],
      ['Turn each one', ps.length > 0 && ps.every((p) => p.up === 0), 'when it’s golden', 'work'],
      ['Lift them out', false, 'when the other side is golden too', 'take'],
    ];
  },
  coffee(v) {
    return [
      ['Pour the brew', v.decoction > ON, 'up to the mark', 'pour:'],
      ['Add the milk', v.milk > ON, 'up to the mark', 'pour:milk'],
      ['Add sugar', v.sugar > 0, '', 'sugar'],
      ['Pull it', v.froth >= FROTH[0], 'on the beat, till the froth stands up', 'pull'],
      ['Take it off', false, 'once the froth’s up, before it spills', 'take'],
    ];
  },
  stove(v, dish) {
    const how = COOK[dish] ?? {};
    const want = RECIPES[dish] ?? [];
    const added = v.added ?? [];
    const list = [];
    // (the board's work done: what it was worked on gone into the pot)
    if (PREP[dish]) list.push([v.board ? 'Work it on the board, then tip it in' : 'Start on the board', !v.board && PREP[dish].every((p) => added.some((id) => BOARD[id] === p.what)), 'cut where it’s marked', v.board ? 'board' : 'add:']);
    list.push(['Add what goes in', want.length ? want.every((id) => added.includes(id)) : added.length > 0, 'in the order the ticket shows', 'add:']);
    if (how.seal) list.push(['Put the lid on', v.lid || v.cooked > 0, '', 'lid'], ['Seal the lid', v.seal >= 0.9, 'all the way round', 'seal']);
    else {
      if (how.stir !== false) list.push(['Stir it', v.stir >= STIR_TURNS * TAU * 0.9, 'over anything catching on the bottom', 'stir']);
      list.push(['Put the lid on', v.lid || v.cooked > 0, '', 'lid']);
    }
    list.push(['Take it off', false, how.seal || v.lid ? 'when the meter reaches the green' : 'when it’s dark and no longer wet', 'take']);
    return list;
  },
  plating(v, _dish, extra) {
    const plates = v.plates ?? [];
    return [
      ['Drag a ticket in', extra?.slot != null, '', 'slot'],
      ['Lay a plate', plates.length > 0, 'one for each dish', 'base:'],
      ['Put the food on', plates.some((p) => p.food), '', 'food:'],
      ['Ladle the sides', plates.some((p) => Object.keys(p.sides ?? {}).length > 0), 'a ladle of each', 'side:'],
      ['Ring the bell', false, 'when it’s all on', 'bell'],
    ];
  },
};

export function guideOf(kind, view, dish = null, extra = {}) {
  const make = STEPS[kind];
  if (!make || !view) return null;
  const list = make(view, dish, extra);
  const at = list.findIndex(([, done]) => !done);
  return { steps: list.map(([w]) => w), cues: list.map(([, , c]) => c ?? ''), done: list.map(([, d]) => Boolean(d)), wants: list.map(([, , , w]) => w ?? null), at: at < 0 ? list.length - 1 : at };
}
