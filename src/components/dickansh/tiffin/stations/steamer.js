// The idli steamer: a tray of four moulds. Fill each mould in turn (hold,
// and let go when it is three-quarters full: an idli rises), then close the
// lid and let them steam, and lift it when they are soft and fluffy. Too
// soon and they are sticky; too long and they go hard.
//
// create(dish, opts) → a station (./kit.js's), its steps 'fill' (one hold a
//   mould) and 'steam'.
// view() → { moulds ([4 fills, 0–1]), active (the mould being filled), lid
//   (on while steaming), cooked (0–1, done [0.6, 0.8]), steam (0–1, how
//   much rises off it) }.

import { bandScore, station } from './kit';
import { holdStep, watchStep } from './steps';

export const MOULDS = 4;
const FILL = [0.7, 0.88];
const FILL_RATE = 0.5; // of a mould, a second
const DONE = [0.6, 0.8];
const STEAM_RATE = 0.12; // a second: done from 5 s to 6.7 s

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
  const steam = {
    ...watchStep({
      id: 'steam',
      label: 'Let them steam; lift the lid when they’re fluffy',
      hint: 'Too soon is sticky, too late is hard',
      target: DONE,
      get: (s) => s.cooked,
      advance: (s, dt) => (s.cooked = Math.min(1, s.cooked + STEAM_RATE * dt)),
      start: (s) => (s.lid = true),
      next: 'Lift the lid',
      weight: 55,
      judge: (s) => ({ v: bandScore(s.cooked, DONE), note: s.cooked < DONE[0] - 0.04 ? 'Sticky' : s.cooked > DONE[1] + 0.03 ? 'Hard' : null }),
    }),
    end: (s) => (s.lid = false),
  };
  const view = (s) => ({ moulds: [...s.moulds], active: s.active, lid: s.lid, cooked: s.cooked, steam: s.lid ? Math.min(1, s.cooked * 4) : s.cooked > 0 ? 0.3 : 0 });
  return station({ kind: 'steamer', dish, steps: [fill, steam], state, view });
}
