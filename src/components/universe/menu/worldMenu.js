// The rules of the menu every world has on foot (WorldMenu.jsx): when an
// Escape is the menu's to open, and the ways out its World tab lists. Pure,
// tested.
//
// A world's own Escape comes first, always: a world backs out of whatever it
// has up (a dialog, a list, a card, the pointer locked) and only an Escape
// nothing took opens the menu. So the menu's listener stands aside for one
// already handled (`defaultPrevented`), one typed in a field, one with a
// modifier, one with another dialog up (`otherDialog`: aria-modal), and one
// while the pointer is locked (the browser's first Escape lets it go), and
// one while a game on the page is being played (`busy`: html[data-playing],
// which a game sets while it runs, and whose Escape is its pause).
//
//   escOpens(e, { open, enabled, typing, otherDialog, locked, busy }) → boolean
//   waysOut({ ways, universe }) → [{ id, label, note?, to?, run? }]
//     ways: the world's own [{ label, note?, to? | run? }]; universe: the
//     universe map's link for this world ('/universe/<id>'), or null; it is
//     named as every way out to the map is (lib/words: “Universe map”)

import { WORDS } from '../../../lib/words';

export function escOpens(e, { open = false, enabled = true, typing = false, otherDialog = false, locked = false, busy = false } = {}) {
  if (!e || e.key !== 'Escape') return false;
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return false;
  return !open && enabled && !typing && !otherDialog && !locked && !busy;
}

const isWay = (w) => w && typeof w.label === 'string' && w.label.length > 0 && (typeof w.to === 'string' || typeof w.run === 'function');

export function waysOut({ ways = [], universe = null } = {}) {
  const own = (Array.isArray(ways) ? ways : []).filter(isWay).map((w, i) => ({ id: `way-${i}`, ...w }));
  if (typeof universe === 'string' && universe.startsWith('/universe')) own.push({ id: 'universe', label: WORDS.universeMap, note: 'your ship, where you left it', to: universe });
  return own;
}
