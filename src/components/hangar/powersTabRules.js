// The Powers tab's choices (PowersTab.jsx shows them): for each slot, the
// powers this ship may carry there, its crew's own first and then the other
// crews' (each locked until the skill tree's node that lends that crew's
// pair is taken: the same rule as shipPowers.js's picksFor), and a power's
// lengths with the skills on them. Pure, tested.
//
//   choicesOf(ship, slot, carry) → [{ id, crew, own, locked, opens (the lending node's name, or null) }]
//   lengthsOf(id, fx) → { dur, cool (null for the big one) } in seconds
//   beatOf(id, fx) → { dur, cool, on }: its lengths, and the share of its
//     cycle it's on, for the tab's bar (never under a sliver; the big one,
//     which doesn't cool, all of it)

import { POWERS, powersOf } from '../universe/shared/powers';
import { NODES } from './skills/tree';

// the crews whose pair another ship may carry: each has a node that lends it (skills/tree.js). Not the Star
// Destroyer, whose pair no node lends: it is offered its own first, as any ship is, and these four's after
const LENDERS = ['xwing', 'falcon', 'cruiser', 'rv'];
const lender = (crew) => Object.values(NODES).find((n) => n.borrows === crew)?.name ?? null;

export function choicesOf(ship, slot, carry = []) {
  if (!powersOf(ship)) return [];
  const lent = Array.isArray(carry) ? carry : [];
  return [ship, ...LENDERS.filter((c) => c !== ship)]
    .filter((crew) => powersOf(crew)?.[slot])
    .map((crew) => {
      const own = crew === ship;
      return { id: powersOf(crew)[slot], crew, own, locked: !own && !lent.includes(crew), opens: own ? null : lender(crew) };
    });
}

const times = (v) => (Number.isFinite(v) && v > 0 ? v : 1);
const tenth = (v) => Math.round(v * 10) / 10;
export function lengthsOf(id, fx) {
  const p = POWERS[id];
  return { dur: tenth(p.dur * times(fx?.powerDur)), cool: p.cool ? tenth(p.cool * times(fx?.powerCool)) : null };
}

export function beatOf(id, fx) {
  const { dur, cool } = lengthsOf(id, fx);
  return { dur, cool, on: cool ? Math.max(0.04, Math.round((dur / (dur + cool)) * 100) / 100) : 1 };
}
