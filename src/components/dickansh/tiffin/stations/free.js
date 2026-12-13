// What every station shares, now that a station is free: nothing is asked
// of it and nothing runs in order. What it cooks with is all out on its
// worktop (tools()), each thing used in the 3D when you like (act()); its
// food cooks on by itself (tick()); taken off (take()), the food says what
// was done to it (facts) and the dish it is most like (as), and the dish
// it's judged as is the ticket's, at the bell (judge(facts, dish)).
//
// A station (./<kind>.js create(opts)) is { kind, phase ('empty' |
//   'cooking' | 'ready' | 'burning'), look (what the close-up is drawn as:
//   a dish id, or null), tools() → [tool], act(toolId, type, value) →
//   taken?, tick(dt), view() (as ../closeups.js draws it), gauge() (the
//   station's meter, ../stationmeter.js: { kind: 'brown' | 'level' |
//   'time', value, target, inBand } or null), canTake, take() → food or
//   null, facts() }.
// tool: { id, look (what ../worktop.js or ../bins.js draws), how ('pour':
//   held over its spot it pours; 'drop': let go over it; 'circle': moved
//   round over it; 'take': the food, dragged off onto your tray; 'click'),
//   to ('work', 'board', 'mould', 'plate', 'tray'), bin? (one of the bins'
//   pans: an ingredient or a topping), name }.
// act types: 'pour-start' and 'pour-end' (value: which spot, for the
//   moulds and the plates), 'drop' (value: the same), 'circle' (radians),
//   'click' (value: a piece's index, for the fryer).
// food: { kind, facts, as (a dish id or null), name }.
//
// foodOf(kind, facts, judge, open) → a food; bestOf(kind, facts, judge,
//   open) → { as, total }; scored(parts) → { total, parts, notes } from
//   [{ id, v (0–1), weight, note }]; cooked(t, { secs, band, burn }) → the
//   0–1 meter over the whole cook, and its target band; cookScore(t, curve,
//   low, high) → { v, note }; pacer(band) → a circle's pace kept: { turn(d),
//   tick(dt), rate, even() }.

import { DISHES } from '../menu';
import { clamp01 } from './kit';

export const TAU = Math.PI * 2;

// the dishes a station makes, of those open (all, if none are said)
export const dishesAt = (kind, open) => (open ?? Object.keys(DISHES)).filter((id) => DISHES[id]?.station === kind);

export function bestOf(kind, facts, judge, open) {
  let as = null;
  let total = -1;
  for (const id of dishesAt(kind, open)) {
    const t = judge(facts, DISHES[id]).total;
    if (t > total) {
      total = t;
      as = id;
    }
  }
  return { as, total: Math.max(0, total) };
}

export function foodOf(kind, facts, judge, open) {
  const { as } = bestOf(kind, facts, judge, open);
  return { kind, facts, as, name: as ? DISHES[as].name : 'Something' };
}

export function scored(parts) {
  const weight = parts.reduce((a, p) => a + p.weight, 0) || 1;
  const total = Math.round((100 * parts.reduce((a, p) => a + clamp01(p.v) * p.weight, 0)) / weight);
  const notes = [...new Set(parts.filter((p) => p.note && p.v < 0.95).map((p) => p.note))];
  return { total, parts: Object.fromEntries(parts.map((p) => [p.id, Math.round(100 * clamp01(p.v))])), notes: total >= 95 && !notes.length ? ['Perfect'] : notes };
}

// a cook on its own: `secs` till done, `band` seconds done, `burn` seconds more to burnt
export function cooked(t, { secs, band, burn }) {
  const total = secs + band + burn;
  return { value: clamp01(t / total), target: [secs / total, (secs + band) / total], ready: t >= secs, burning: t > secs + band };
}
export function cookScore(t, { secs, band, burn }, low = 'Underdone', high = 'Burnt') {
  if (t < secs) return { v: clamp01(1 - ((secs - t) / secs) * 2), note: low };
  if (t <= secs + band) return { v: 1, note: null };
  return { v: clamp01(1 - (t - secs - band) / burn), note: high };
}

// a circle's pace, as you go: turns a second, smoothed, and how much of
// the turning was at an even pace (in `band` turns a second)
export function pacer(band) {
  let since = 0;
  let rate = 0;
  const done = { in: 0, fast: 0, slow: 0 };
  return {
    turn(d) {
      since += d;
    },
    tick(dt) {
      if (!(dt > 0)) return;
      const now = since / dt;
      rate = rate ? rate + (now - rate) * Math.min(1, dt * 8) : now;
      if (since > 0) done[rate > band[1] ? 'fast' : rate < band[0] ? 'slow' : 'in'] += since;
      else rate *= Math.max(0, 1 - dt * 4);
      since = 0;
    },
    get rate() {
      return rate;
    },
    even() {
      const all = done.in + done.fast + done.slow;
      return all ? done.in / all : 1;
    },
    fast: () => done.fast >= done.slow,
  };
}

// a set of things put on, judged against the ones wanted (and those that may or may not be)
export function picks(picked, want = [], optional = []) {
  const hits = want.filter((w) => picked.includes(w)).length;
  const extra = picked.filter((p) => !want.includes(p) && !optional.includes(p)).length;
  return { v: want.length + extra ? hits / (want.length + extra) : 1, short: hits < want.length, extra };
}
