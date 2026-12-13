// The idli steamer: a tray of four moulds, made as you like. Out on its
// worktop: the batter ladle and the lid. Pour into any mould you like (hold
// the ladle over it, and let go when it’s three-quarters full: an idli
// rises), in any order; put the lid on (click it) and they steam on their
// own, whether you are there or not: soft and fluffy after about half a
// minute, for ten seconds or so, and hard a quarter of a minute on. Lift
// them out onto your tray whenever you like: too soon and they’re sticky,
// too late and they’re hard. Nothing is asked: what it is is judged when
// it’s served.
//
// create({ open }) → a station (./free.js’s). `open`: the dish ids open.
// judge(facts, dish) → { total, parts, notes }.
// facts() → { moulds ([4 fills, 0–1.2]), cookT (seconds steamed) }.
// view() → { moulds ([4 fills, 0–1]), active (the mould last poured into),
//   lid (on or off), cooked (0–1, done [0.6, 0.8]), steam (0–1, how much
//   rises off it) }.

import { bandScore, mean, mid } from './kit';
import { cookScore, cooked, foodOf, scored } from './free';

export const MOULDS = 4;
export const FILL = [0.7, 0.88];
const FILL_RATE = 0.5; // of a mould, a second
const MAX = 1.2;
const DONE = [0.6, 0.8];
export const STEAM = { secs: 28, band: 10, burn: 16 }; // fluffy after 28 s, for 10 s, hard 16 s on
const EMPTY = 0.04;

// how done they look after t seconds under the lid: DONE’s middle at the band’s
function doneness(t) {
  const { secs, band, burn } = STEAM;
  const done = mid(DONE);
  const half = secs + band / 2;
  return t <= half ? (t / half) * done : done + Math.min(1, (t - half) / (band / 2 + burn)) * (1 - done);
}

export function judge(f) {
  const fills = f.moulds.map((m) => (m < EMPTY ? 0 : bandScore(m, FILL)));
  const worst = f.moulds[fills.indexOf(Math.min(...fills))];
  const steam = f.cookT > 0 ? cookScore(f.cookT, STEAM, 'Sticky', 'Hard') : { v: 0, note: 'Not steamed' };
  return scored([
    { id: 'fill', weight: 45, v: mean(fills), note: worst < FILL[0] ? 'Moulds half empty' : 'Moulds overflowing' },
    { id: 'steam', weight: 55, ...steam },
  ]);
}

export function create({ open } = {}) {
  let s;
  const reset = () => (s = { moulds: Array(MOULDS).fill(0), active: 0, pouring: null, lid: false, cookT: 0 });
  reset();
  const on = () => s.moulds.some((m) => m > EMPTY);
  const facts = () => ({ moulds: [...s.moulds], cookT: s.cookT });

  const api = {
    kind: 'steamer',
    get phase() {
      if (!on()) return 'empty';
      const c = cooked(s.cookT, STEAM);
      return c.burning ? 'burning' : c.ready ? 'ready' : 'cooking';
    },
    look: null,
    tools() {
      const list = [
        { id: 'batter', look: 'batter', how: 'pour', to: 'mould', name: 'Idli batter' },
        { id: 'lid', look: 'lid', how: 'drop', to: 'work', name: 'The lid' },
      ];
      if (api.canTake) list.push({ id: 'take', look: 'take:steamer', how: 'take', to: 'tray', name: 'Lift them out' });
      return list;
    },
    act(id, type, value) {
      if (id === 'batter') {
        if (type === 'pour-end') return (s.pouring = null), true;
        const i = Number(value);
        // (into a mould, with the lid off)
        if (type !== 'pour-start' || !(i >= 0 && i < MOULDS) || !Number.isInteger(i) || s.lid) return false;
        s.pouring = i;
        s.active = i;
        return true;
      }
      if (id === 'lid') {
        if ((type !== 'drop' && type !== 'click') || s.pouring != null) return false;
        s.lid = !s.lid;
        return true;
      }
      return false;
    },
    tick(dt) {
      if (!(dt > 0)) return;
      if (s.pouring != null) {
        const i = s.pouring;
        s.moulds[i] = Math.min(MAX, s.moulds[i] + FILL_RATE * dt);
        if (s.moulds[i] >= MAX) s.pouring = null;
      }
      if (s.lid && on()) s.cookT += dt;
    },
    view() {
      const done = s.cookT > 0 ? doneness(s.cookT) : 0;
      return { moulds: s.moulds.map((m) => Math.min(1, m)), active: s.active, lid: s.lid, cooked: done, steam: s.lid ? Math.min(1, 0.55 + done) : done > 0 ? 0.3 : 0 };
    },
    gauge() {
      if (!on()) return null;
      const c = cooked(s.cookT, STEAM);
      return { kind: 'time', value: c.value, target: c.target, inBand: c.ready && !c.burning };
    },
    get canTake() {
      return on() && s.pouring == null;
    },
    facts,
    take() {
      if (!api.canTake) return null;
      const food = foodOf('steamer', facts(), judge, open);
      reset();
      return food;
    },
  };
  return api;
}
