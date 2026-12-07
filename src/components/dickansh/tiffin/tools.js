// What a station's step is worked with, out on its worktop in 3D to be
// dragged (./worktop.js draws them), as a counter-service cooking game has
// every station's things to hand: a pour is a ladle, a jug or a milk pan you
// drag over what it fills and hold there while it pours (the batter onto the
// tawa and into the idli moulds, a side into its katori, the decoction and
// the milk into the tumbler); a count is one of a thing at a time (a spoon of
// sugar, a vada into the oil, a spoon of masala into a brinjal, a prawn
// cleaned with the knife); a choice is the things themselves (a plate, a
// leaf or a tumbler; the dosa folded each way), the one you want dragged on.
// A dish done (its final cook) is dragged the other way, off the work onto
// the ready tray beside it; at the plating table the dish from the pass is
// dragged onto the plate. What's cooked with (./cues.js onShelf) stays
// ./bins.js's. Pure, and tested.
//
// toolsFor(controls, { kind, step, dish }) → null (the HUD's: a circle, a
//   wait, a cut, or nothing to do), or { pour (true: held over the work, it
//   pours; false: let go over it, it's taken; off: taken off the work and
//   let go over its home, the tray), items: [{ id, look, value }] }
//   value: what's sent with 'tap' when it's let go ('next' for the tray).
//   look: 'batter' | 'ladle:<side>' | 'appadam' (laid on, not poured) | 'decoction' | 'milk' | 'sugar' |
//   'raw:<dish>' | 'masala' | 'knife' | 'base:<id>' | 'fold:<id>' |
//   'tray:<dish>' (the dish done, to the tray) | 'food:<dish>' (off the pass, onto the plate).
// onWorktop(controls) → whether ./worktop.js works the step, so the HUD
//   shows only its key, not its button.

import { onShelf, pictured } from './cues';

const count = (c) => c?.type === 'tap' && c.options?.length === 1 && c.want != null;
const choice = (c) => c?.type === 'choose' && c.options?.length > 1 && c.options.every((o) => pictured(o.id));

// (the dish itself: off the pass onto the plate, a choose step of one, 'food')
const food = (c) => c?.type === 'choose' && c.options?.length === 1 && c.options[0].id === 'food';
export const onWorktop = (c) => Boolean(c && !onShelf(c) && (c.type === 'hold' || count(c) || choice(c) || food(c) || c.finish));

// what pours, by station and step
function pourer(kind, step) {
  if (kind === 'plating' && step.startsWith('side:')) return step === 'side:appadam' ? 'appadam' : `ladle:${step.slice(5)}`;
  if (kind === 'coffee') return step === 'milk' ? 'milk' : 'decoction';
  return 'batter';
}

// one at a time, by what the step counts
const COUNTED = { spoon: 'sugar', stuff: 'masala', clean: 'knife' };

export function toolsFor(c, { kind = '', step = '', dish = '' } = {}) {
  if (!onWorktop(c)) return null;
  if (c.finish) return { pour: false, off: true, items: [{ id: 'tray', look: `tray:${dish}`, value: 'next' }] };
  if (food(c)) return { pour: false, items: [{ id: 'food', look: `food:${dish}`, value: 'food' }] };
  if (c.type === 'hold') return { pour: true, items: [{ id: 'pour', look: pourer(kind, step), value: null }] };
  if (count(c)) {
    const o = c.options[0];
    const look = COUNTED[o.id] ?? (kind === 'fryer' ? `raw:${dish}` : 'masala');
    return { pour: false, items: [{ id: o.id, look, value: o.id }] };
  }
  const as = step === 'fold' ? 'fold' : 'base';
  return { pour: false, items: c.options.map((o) => ({ id: o.id, look: `${as}:${o.id}`, value: o.id })) };
}
