// The shipyard's rules: a draft repaint, what it costs and whether it will
// go on. The yard (shipyard/ShipyardBody.jsx) edits a draft { loadout } (its
// paint: a ship flies as it came from its yard, so the paint is the one
// thing the hangar changes) and nothing is bought or put on until Apply,
// which checks out every unowned item at once (economy.js's checkout) and
// then puts on the changes `diff` lists. Pure (no React, no three.js), tested
// in Node.
//
// openDraft(live) → draft; setPart(draft, slot, id) → draft;
// check(draft, { unlocked, economy }) → { ok, issues, toBuy, total, short };
// diff(draft, live) → [{ slot, from, to }]; fitDraft(draft, changes, {
//   saved, unlocked }) → { ok, loadout, saved } | { ok: false, why, slot };
// itemOfPart(slot, id) → catalog.js's item; partOpen, lockHint, lockOf.

import { itemFor, needText } from './catalog';
import { SLOTS, STOCK, isOpen, partById } from './outfit';
import { parsePaint } from './paint';
import { priced } from '../../lib/money';

// The catalogue's item for a paint (so the view never builds a key).
export const itemOfPart = (slot, id) => (slot === 'paint' ? itemFor('paint', 'paint', id) : null);

// A copy of what's flown, to stage changes on.
export const openDraft = (live) => ({ loadout: { paint: live?.loadout?.paint ?? STOCK } });

// A paint staged (an id there isn't changes nothing).
export function setPart(draft, slot, id) {
  const clean = slot === 'paint' ? parsePaint(id) : null;
  if (!clean) return draft;
  return { ...draft, loadout: { ...draft.loadout, [slot]: clean } };
}

// A paint there to stage: open as ever (no achievement, or it's earned), or
// for sale (its lock a level, a standing or a rank the pilot has). lockHint
// says what a paint that isn't needs, as a bare sentence (the shipyard's card
// says "Locked." before it). lockOf is the bill's issue text, the same said
// in full.
export function partOpen(p, unlocked = [], economy = null) {
  if (isOpen(p, unlocked)) return true;
  const item = p ? itemFor('paint', 'paint', p.id) : null;
  return Boolean(economy && item) && !economy.canBuy(item).why?.startsWith('locked:');
}
export const lockHint = (p, item) => p?.hint ?? needText(item?.needs);
export const lockOf = (p, item) => `Locked. ${lockHint(p, item)}.`;

// Whether a whole draft can go on, and what it costs: a locked paint is an
// issue whatever the wallet says; every unowned item is in toBuy, their sum
// the total, and what the credits don't cover is short (an issue of its
// own). ok: no issues.
export function check(draft, { unlocked = [], economy = null } = {}) {
  const issues = [];
  const toBuy = [];
  for (const slot of SLOTS) {
    const id = draft.loadout?.[slot] ?? STOCK;
    if (id === STOCK) continue;
    const p = partById(slot, id);
    const item = itemOfPart(slot, id);
    if (!item || item.stock) continue;
    if (!partOpen(p, unlocked, economy)) {
      issues.push({ slot, id, why: 'locked', text: lockOf(p, item) });
      continue;
    }
    if (!economy || economy.owns(item.key)) continue;
    const why = economy.canBuy(item).why;
    if (why?.startsWith('locked:')) issues.push({ slot, id, why: 'locked', text: `Locked. ${needText(item.needs)}.` });
    else toBuy.push(item);
  }
  const total = toBuy.reduce((n, item) => n + item.price, 0);
  const short = economy ? Math.max(0, total - economy.credits) : 0;
  // (the wallet loads after the page: until it's there, nothing can be bought)
  if (!economy) issues.push({ slot: null, id: null, why: 'unowned', text: 'The shop’s still opening.' });
  if (short > 0) issues.push({ slot: null, id: null, why: 'short', text: `Short ${priced(short)}.` });
  return { ok: issues.length === 0, issues, toBuy, total, short };
}

// What Apply will do: each slot that changed, from what's flown to what's
// staged.
export function diff(draft, live) {
  const out = [];
  for (const slot of SLOTS) {
    const from = live?.loadout?.[slot] ?? STOCK;
    const to = draft.loadout?.[slot] ?? STOCK;
    if (from !== to) out.push({ slot, from, to });
  }
  return out;
}

// Putting on a checked-out draft: each change, refused when it's a paint
// that isn't open to the pilot (bought, or earned) → { ok: true, loadout
// (flown), saved (what to keep) } or { ok: false, why, slot }: the first
// refusal, and nothing's to be kept.
export function fitDraft(draft, changes, { saved = {}, unlocked = [], owned = null } = {}) {
  const loadout = { ...saved, ...draft.loadout };
  for (const { slot, to } of changes) {
    if (to === STOCK) continue;
    const p = partById(slot, to);
    const item = itemOfPart(slot, to);
    if (!p || (!isOpen(p, unlocked) && !(typeof owned === 'function' && item && owned(item.key)))) return { ok: false, why: 'locked', slot };
  }
  return { ok: true, loadout, saved: { ...saved, ...Object.fromEntries(changes.map((c) => [c.slot, c.to])) } };
}
