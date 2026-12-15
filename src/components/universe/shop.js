// The hangar's shop, as rules: what the price pill on a paint (or a ship's
// tier) says (pillOf), and whether it's yours to put on (ownsItem). The wallet is economy.js's, the
// items catalog.js's; with no wallet yet (it loads after the page), only
// stock is yours and nothing is for sale. Pure, tested in Node.
//
// pillOf(economy, item) → null (stock: nothing to say) | { kind: 'owned' |
//   'buy' | 'short' | 'locked', text, price? }

import { needText } from './catalog';
import { priced } from '../../lib/money';

export const ownsItem = (economy, item) => Boolean(item) && (item.stock || Boolean(economy?.owns(item.key)));

export function pillOf(economy, item) {
  if (!economy || !item || item.stock) return null;
  if (economy.owns(item.key)) return { kind: 'owned', text: 'Owned' };
  const { ok, why } = economy.canBuy(item);
  if (ok) return { kind: 'buy', text: `Buy · ${priced(item.price)}` };
  if (why === 'credits') return { kind: 'short', text: `short ${priced(item.price - economy.credits)}`, price: `${priced(item.price)}` };
  if (why?.startsWith('locked:')) return { kind: 'locked', text: needText(item.needs) };
  return { kind: 'owned', text: 'Owned' };
}
