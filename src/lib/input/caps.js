// What a prompt shows for an action in the hand last used (the combat UI's
// design, section 9: “a prompt wears the cap of the hand last used”): a
// key's own legend, the layout's where the browser can say it; a pad's
// button by its family; nothing by touch, where the control is its own
// prompt. The hand, when it is not given, is padInUse.js's: that module says
// whether a controller is flying, and this one names its buttons. Pure.
//
//   keyLegend(code, layout?) → the cap for a KeyboardEvent.code: the layout's
//     character (`layout`: the Map navigator.keyboard.getLayoutMap() gives)
//     for a key that types one, else the code's own letter or name
//   BUTTON_CAPS { xbox, playstation, generic }: each family's name for the
//     standard mapping's buttons and sticks (the reading's names, games/pad.js)
//   capOf(fight, id, { hand, bindings, family, layout }) → the cap, or null
//     for touch, for an action the fight has not, or for a hand it has no
//     binding in. hand: 'keys', 'pad' or 'touch' (padInUse() picks keys or
//     pad when it is left out); bindings: remap.js's bindingsOf (the table's
//     defaults when left out); family: games/pad.js's padFamily
//     ('generic' when left out)

import { actionOf } from './actions';
import { padInUse } from '../padInUse';

const NAMED = { Space: 'Space', Enter: 'Enter', Escape: 'Esc', Tab: 'Tab', Backspace: 'Backspace', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
// (what a US board types on the keys that are not letters or digits; a layout map says it for others)
const PUNCT = { BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: '’', Backquote: '`', Minus: '-', Equal: '=', Backslash: '\\' };

export function keyLegend(code, layout = null) {
  if (NAMED[code]) return NAMED[code];
  const typed = layout?.get?.(code);
  if (typeof typed === 'string' && typed.trim()) return typed.toUpperCase();
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  return PUNCT[code] ?? code;
}

// The standard mapping is laid out as an Xbox pad, and the site has named a
// standard pad's buttons so (padInUse.js's PAD_CAPS): an unknown pad keeps
// those names, as it does today.
const STICKS = (l, r) => ({ 'lx-': l, 'lx+': l, 'ly-': l, 'ly+': l, 'rx-': r, 'rx+': r, 'ry-': r, 'ry+': r });
const CROSS = { up: '↑', down: '↓', left: '←', right: '→' };
const XBOX = Object.freeze({ a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', back: 'View', start: 'Start', l3: 'L3', r3: 'R3', ...CROSS, ...STICKS('LS', 'RS') });
export const BUTTON_CAPS = Object.freeze({
  xbox: XBOX,
  playstation: Object.freeze({ a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', back: 'Create', start: 'Options', l3: 'L3', r3: 'R3', ...CROSS, ...STICKS('L', 'R') }),
  generic: XBOX,
});

export function capOf(fight, id, { hand = padInUse() ? 'pad' : 'keys', bindings = null, family = 'generic', layout = null } = {}) {
  const a = actionOf(fight, id);
  if (!a || hand === 'touch') return null;
  const bound = bindings?.[id] ?? a;
  if (hand === 'pad') {
    const first = bound.pad[0];
    return first ? (BUTTON_CAPS[family] ?? BUTTON_CAPS.generic)[first] : null;
  }
  const first = bound.keys[0];
  return first ? keyLegend(first, layout) : null;
}
