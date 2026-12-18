// A key pressed in a fight, by its place, as the name its scene's handler
// already compares against (the hands' design: every fight binds by
// `e.code`). The scenes compare lower-case `e.key` names ('e', 'f', 'shift',
// 'arrowup'); this hands them the name of the action's own key on a QWERTY
// board, so a visitor who changes nothing on a QWERTY board notices nothing,
// a key moved to another action follows it, and a board of another layout
// keeps the keys where they are. Pure.
//
//   qwertyKey(code) → what e.key gives at that place on a US QWERTY board, lower case, or null
//   pressOf(fight, bindings, code, typed?) → the name the scene compares: the
//     action's own key's (a second key the action had by default keeps its
//     own, so Enter stays 'enter' beside E); null for a key the table knows
//     that is bound to nothing now (moved away); for a key the table does not
//     know, its place's QWERTY name, else what it typed (`typed`, e.key)

import { actionsOf } from './actions';

const NAMED = { Space: ' ', Enter: 'enter', Escape: 'escape', Tab: 'tab', Backspace: 'backspace', ShiftLeft: 'shift', ShiftRight: 'shift', ControlLeft: 'control', ControlRight: 'control', AltLeft: 'alt', AltRight: 'alt', ArrowUp: 'arrowup', ArrowDown: 'arrowdown', ArrowLeft: 'arrowleft', ArrowRight: 'arrowright' };
const PUNCT = { BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", Backquote: '`', Minus: '-', Equal: '=', Backslash: '\\' };

export function qwertyKey(code) {
  if (typeof code !== 'string') return null;
  if (NAMED[code]) return NAMED[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  return PUNCT[code] ?? null;
}

export function pressOf(fight, bindings, code, typed) {
  if (typeof code !== 'string') return typeof typed === 'string' ? typed.toLowerCase() : null;
  const list = actionsOf(fight);
  const owner = list.find((a) => bindings?.[a.id]?.keys.includes(code));
  if (owner) {
    if (owner.keys.includes(code)) return qwertyKey(code);
    const first = owner.keys[0];
    return first ? qwertyKey(first) : null;
  }
  // (a default key of the table's, moved to nothing: it does nothing now)
  if (list.some((a) => a.keys.includes(code))) return null;
  return qwertyKey(code) ?? (typeof typed === 'string' ? typed.toLowerCase() : null);
}
