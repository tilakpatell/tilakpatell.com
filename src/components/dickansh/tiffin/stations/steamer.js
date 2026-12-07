// The idli steamer: a tray of four moulds. Fill each mould in turn (hold,
// and let go when it is three-quarters full: an idli rises), then the lid
// goes on and they steam on their own for half a minute (the final cook:
// come back and lift them out when they are soft and fluffy). Too soon and
// they are sticky; too long and they go hard.
//
// create(dish, opts) → a station (./kit.js's), its steps 'fill' (one hold a
//   mould) and 'steam'.
// view() → { moulds ([4 fills, 0–1]), active (the mould being filled), lid
//   (on while steaming), cooked (0–1, done [0.6, 0.8]), steam (0–1, how
//   much rises off it) }.

import { mid, station } from './kit';
import { finishStep, holdStep } from './steps';

export const MOULDS = 4;
const FILL = [0.7, 0.88];
const FILL_RATE = 0.5; // of a mould, a second
const DONE = [0.6, 0.8];
const STEAM = { secs: 28, band: 10, burn: 16 }; // the final cook: fluffy after 28 s, for 10 s, hard 16 s on

export function create(dish) {
  const state = { moulds: Array(MOULDS).fill(0), active: 0, lid: false, cooked: 0 };
  const fill = holdStep({
    id: 'fill',
    label: 'Hold to fill the mould',
    hint: 'Let go three-quarters full: it rises',
    rate: FILL_RATE,
    target: FILL,
    slots: MOULDS,
    get: (s, k) => s.moulds[k] ?? 0,
    set: (s, k, v) => (s.moulds[k] = v),
    onSlot: (s, k) => (s.active = Math.min(k, MOULDS - 1)),
    weight: 45,
    low: 'Moulds half empty',
    high: 'Moulds overflowing',
  });
  // (then they steam on their own under the lid: done in about half a minute)
  const steam = finishStep({
    id: 'steam',
    label: 'Steaming under the lid',
    hint: 'Go and cook something else; come back when they’re fluffy',
    ...STEAM,
    start: (s) => (s.lid = true),
    end: (s) => (s.lid = false),
    set: (s, t, k) => (s.cooked = k(0, mid(DONE))),
    weight: 55,
    low: 'Sticky',
    high: 'Hard',
  });
  const view = (s) => ({ moulds: [...s.moulds], active: s.active, lid: s.lid, cooked: s.cooked, steam: s.lid ? Math.min(1, 0.55 + s.cooked) : s.cooked > 0 ? 0.3 : 0 });
  return station({ kind: 'steamer', dish, steps: [fill, steam], state, view });
}
