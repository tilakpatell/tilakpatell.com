// What a prompt shows for an action in the hand last used (the combat UI's
// design, section 9: “a prompt wears the cap of the hand last used”): a
// key's own legend, the layout's where the browser can say it; a pad's
// button by its family; nothing by touch, where the control is its own
// prompt. The hand, when it is not given, is padInUse.js's: that module says
// whether a controller is flying, and this one names its buttons. Pure.
//
//   keyLegend(code, layout?, learnt?) → the cap for a KeyboardEvent.code, in
//     the manager's order (#3001, 7800038382): the layout's character
//     (`layout`: the Map navigator.keyboard.getLayoutMap() gives), else the
//     one learnt from the key as it was pressed (`learnt`, learnKey's), else
//     the code's own letter or name
//   learnKey(learnt, code, key) → the learnt legends with a keydown's e.code
//     and e.key added (a new Map; the same one when nothing is new or the key
//     types no one character: a dead key, a name like Shift)
//   BUTTON_CAPS { xbox, playstation, generic }: each family's name for the
//     standard mapping's buttons and sticks (the reading's names, games/pad.js):
//     letters, shapes, or a face button's place on the diamond
//   capOf(fight, id, { hand, bindings, family, layout, learnt }) → the cap, or null
//     for touch, for an action the fight has not, for a hand it has no
//     binding in, or one the code does not read yet (actions.js's `unread`). hand: 'keys', 'pad' or 'touch' (padInUse() picks keys or
//     pad when it is left out); bindings: remap.js's bindingsOf (the table's
//     defaults when left out); family: games/pad.js's padFamily
//     ('generic' when left out)

import { actionOf } from './actions';
import { padInUse } from '../padInUse';

const NAMED = { Space: 'Space', Enter: 'Enter', Escape: 'Esc', Tab: 'Tab', Backspace: 'Backspace', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
// (what a US board types on the keys that are not letters or digits; a layout map says it for others)
const PUNCT = { BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: '’', Backquote: '`', Minus: '-', Equal: '=', Backslash: '\\' };

// (one character a key types, as a cap shows it: a name such as 'Shift' or 'Dead' is no legend)
const legendOf = (typed) => (typeof typed === 'string' && [...typed].length === 1 && typed.trim() ? typed.toUpperCase() : null);

export function learnKey(learnt, code, key) {
  const legend = typeof code === 'string' && !NAMED[code] ? legendOf(key) : null;
  if (!legend || learnt?.get(code) === legend) return learnt;
  return new Map(learnt ?? []).set(code, legend);
}

export function keyLegend(code, layout = null, learnt = null) {
  if (NAMED[code]) return NAMED[code];
  const typed = legendOf(layout?.get?.(code)) ?? learnt?.get?.(code) ?? null;
  if (typed) return typed;
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  return PUNCT[code] ?? code;
}

// A pad's caps by its family (games/pad.js's padFamily, #3001, 7801163956):
// an Xbox pad's letters (padInUse.js's PAD_CAPS names them so), a
// PlayStation pad's shapes, and for a pad the browser cannot name, a place on
// the diamond: its face buttons by where they sit, since its letters are
// unknown.
const STICKS = (l, r) => ({ 'lx-': l, 'lx+': l, 'ly-': l, 'ly+': l, 'rx-': r, 'rx+': r, 'ry-': r, 'ry+': r });
const CROSS = { up: '↑', down: '↓', left: '←', right: '→' };
const XBOX = Object.freeze({ a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', back: 'View', start: 'Start', l3: 'L3', r3: 'R3', ...CROSS, ...STICKS('LS', 'RS') });
export function padFamily(id = '') {
  if (/dualsense|dualshock|playstation|sony|(?:vendor:\s*|^|\b)054c\b/i.test(id)) return 'playstation';
  if (/xbox|xinput|microsoft|(?:vendor:\s*|^|\b)045e\b/i.test(id)) return 'xbox';
  return 'generic';
}

export const BUTTON_CAPS = Object.freeze({
  xbox: XBOX,
  playstation: Object.freeze({ a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', back: 'Create', start: 'Options', l3: 'L3', r3: 'R3', ...CROSS, ...STICKS('L', 'R') }),
  generic: Object.freeze({ ...XBOX, a: '◆↓', b: '◆→', x: '◆←', y: '◆↑', back: 'Select', start: 'Start' }),
});

export function capOf(fight, id, { hand = padInUse() ? 'pad' : 'keys', bindings = null, family = 'generic', layout = null, learnt = null } = {}) {
  const a = actionOf(fight, id);
  // (a hand the code does not read yet has no prompt: a prompt never names a button that does nothing)
  if (!a || hand === 'touch' || a.unread.includes(hand)) return null;
  const bound = bindings?.[id] ?? a;
  if (hand === 'pad') {
    const first = bound.pad[0];
    const caps = BUTTON_CAPS[family] ?? BUTTON_CAPS.generic;
    // (a chord shows both: 'LB+B')
    return first ? (a.with ? `${caps[a.with]}+${caps[first]}` : caps[first]) : null;
  }
  const first = bound.keys[0];
  return first ? keyLegend(first, layout, learnt) : null;
}
