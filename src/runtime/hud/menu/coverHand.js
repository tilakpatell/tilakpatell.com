// Hand and cap resolution for the frameless Cover Menu (the game UI's design, §4.4, §5):
// maps the active input hand (keys, controller family or touch) to menu kit caps and
// the adaptive bottom legend (Back, Select, Tabs; none on touch where Back sits in the head).
// Pure, SSR-safe.
//
//   detectPadFamily() → 'xbox' | 'playstation' | 'generic'
//   handFor({ pad, touch, family }) → 'keys' | 'letters' | 'shapes' | 'diamond' | 'touch'
//   coverCaps(hand) → { back, confirm, last, next, tabs }
//   coverLegend({ hand, live, backWords }) → legendFor() output

import { padFamily } from '../../../lib/input/caps.js';
import { capOf } from './cap.js';
import { legendFor } from './legend.js';

const VERB_LEGENDS = Object.freeze({
  keys: Object.freeze({ back: 'Esc', confirm: 'Enter', last: 'Q', next: 'T', tabs: 'Q / T' }),
  letters: Object.freeze({ back: 'B', confirm: 'A', last: 'LB', next: 'RB', tabs: 'LB / RB' }),
  shapes: Object.freeze({ back: 'circle', confirm: 'cross', last: 'L1', next: 'R1', tabs: 'L1 / R1' }),
  diamond: Object.freeze({ back: 'e', confirm: 's', last: 'LB', next: 'RB', tabs: 'LB / RB' }),
});

export function detectPadFamily() {
  try {
    const pads = globalThis.navigator?.getGamepads?.() ?? [];
    for (const p of pads) if (p && p.connected && p.mapping === 'standard') return padFamily(p.id);
    for (const p of pads) if (p && p.connected) return padFamily(p.id);
  } catch {
    return 'xbox';
  }
  return 'xbox';
}

export function handFor({ pad = false, touch = false, family = 'xbox' } = {}) {
  if (pad) {
    if (family === 'playstation') return 'shapes';
    if (family === 'generic') return 'diamond';
    return 'letters';
  }
  if (touch) return 'touch';
  return 'keys';
}

export function coverCaps(hand = 'keys') {
  const table = VERB_LEGENDS[hand] ?? null;
  if (!table) return Object.freeze({ back: null, confirm: null, last: null, next: null, tabs: null });
  return Object.freeze({
    back: capOf(table.back, hand),
    confirm: capOf(table.confirm, hand),
    last: capOf(table.last, hand),
    next: capOf(table.next, hand),
    tabs: capOf(table.tabs, hand),
  });
}

export function coverLegend({ hand = 'keys', live = false, backWords = 'Back' } = {}) {
  const caps = coverCaps(hand);
  return legendFor({
    hand,
    live,
    acts: [
      { verb: 'back', words: backWords, cap: caps.back },
      { verb: 'confirm', words: 'Select', cap: caps.confirm },
      { verb: 'tabs', words: 'Tabs', cap: caps.tabs },
    ],
  });
}
