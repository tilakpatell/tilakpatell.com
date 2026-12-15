// The shipyard's list's model (YardList.jsx draws it): the paint's rows, the
// front door's groups, which row is staged and which flown, and the word on
// a row's right. Pure, tested.
//
//   rowsFor(slot, unlocked, economy) → [{ id, name, open, hint, blurb, paint, item }]
//     (a paint opens by its achievement or its lock in the shop: yardRules.js's partOpen, and its lock's
//     sentence is lockHint's, bare, for the card to say as "Locked. …")
//   GROUPS: [[name, slots]] the front door's
//   idsIn(slot, draft, live) → { staged, flown }
//   statusOf(row, pill, ids) → { kind: 'locked'|'fitted'|'staged'|'flown'|'owned'|'price'|'short', text }

import { STOCK, partsFor } from '../outfit';
import { itemOfPart, lockHint, partOpen } from '../yardRules';
import { priced } from '../../../lib/money';

const cr = (n) => priced(n); // (in the ship's money: lib/money.js)

// a row's model
export function rowsFor(slot, unlocked, economy = null) {
  return partsFor(slot).map((p) => ({
    id: p.id,
    name: p.name,
    open: partOpen(p, unlocked, economy),
    hint: lockHint(p, itemOfPart(slot, p.id)),
    blurb: p.blurb ?? '',
    paint: p,
    item: itemOfPart(slot, p.id),
  }));
}

// the front door's groups
export const GROUPS = [['Looks', ['paint']]];

// what's staged and what's flown in a slot, by id
export const idsIn = (slot, draft, live) => ({ staged: draft.loadout?.[slot] ?? STOCK, flown: live?.loadout?.[slot] ?? STOCK });

// a row's word on the right: what it is to you now
export function statusOf(r, pill, { staged, flown }) {
  if (!r.open || pill?.kind === 'locked') return { kind: 'locked', text: 'Locked' };
  if (flown === r.id && staged === r.id) return { kind: 'fitted', text: 'Worn' };
  if (staged === r.id) return { kind: 'staged', text: pill?.kind === 'buy' ? cr(r.item.price) : 'Staged' };
  if (flown === r.id) return { kind: 'flown', text: 'Worn now' };
  if (!pill) return { kind: 'owned', text: 'Free' };
  if (pill.kind === 'buy') return { kind: 'price', text: cr(r.item.price) };
  if (pill.kind === 'short') return { kind: 'short', text: cr(r.item.price) };
  return { kind: 'owned', text: pill.text };
}
