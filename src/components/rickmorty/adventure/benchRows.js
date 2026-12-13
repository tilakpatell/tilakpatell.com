// What Rick's bench (./Bench.jsx) shows of each perk: its state and what its
// button says, from what's owned and the balance. Pure, tested.
//
// perkRows(owns, balance) → [{ perk, item, state: 'owned' | 'locked' |
//   'short' | 'buy', note }]
import { PERKS, perkItem, perkKey } from './perks';
import { schmeckles } from './purse';

export function perkRows(owns = () => false, balance = null) {
  return PERKS.map((perk) => {
    const item = perkItem(perk);
    const needs = perk.needs ? PERKS.find((p) => p.id === perk.needs) : null;
    if (owns(perkKey(perk.id))) return { perk, item, state: 'owned', note: 'On the bench' };
    if (needs && !owns(perkKey(needs.id))) return { perk, item, state: 'locked', note: `After ${needs.name}` };
    if (balance == null || balance < perk.price) return { perk, item, state: 'short', note: schmeckles(perk.price) };
    return { perk, item, state: 'buy', note: `Buy · ${schmeckles(perk.price)}` };
  });
}
