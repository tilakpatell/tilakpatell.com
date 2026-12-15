// The Shipyard page's changes of state (useShipyardPage.js wires them to a
// page): the paint jobs kept between visits, and a draft applied. Pure, so
// tested in Node; the storage and the wallet are handed in.
//
// readSaves(store) → { loadouts }: the saves under LOADOUT_KEY, every crew's
// keepLoadouts(store, loadouts): written to the store
// applyYardDraft({ ship, economy, loadouts, unlocked }, { diff, toBuy, draft }) → { result, loadouts }: the yard is told
//   `result` ({ ok, text, live } or { ok: false, why, text }); on a go `loadouts` are to be kept

import { local } from '../../../lib/hooks';
import { CREWS } from '../crews';
import { LOADOUT_KEY, readLoadout, readLoadouts } from '../outfit';
import { fitDraft } from '../yardRules';
import { priced } from '../../../lib/money';

const CREW_IDS = CREWS.map((c) => c.id);

export const readSaves = (store = local) => ({ loadouts: readLoadouts(store.get(LOADOUT_KEY), CREW_IDS) });

// (the store is `local`'s shape, { get(key), set(key, value) }: every map reads the same key when it opens)
export const keepLoadouts = (store, loadouts) => store.set(LOADOUT_KEY, loadouts);

// (the draft tried first, fitDraft; then everything unowned paid for in one checkout; a refusal at any step changes nothing)
export function applyYardDraft({ ship, economy, loadouts, unlocked }, { diff, toBuy, draft }) {
  if (!ship || !economy) return { result: { ok: false, why: 'shop', text: 'The shop’s still opening.' } };
  // (what's on the bill goes on as if it were bought, which it is if everything does)
  const owned = (k) => economy.owns(k) || (toBuy ?? []).some((item) => item.key === k);
  const fitted = fitDraft(draft, diff, { saved: readLoadout(loadouts[ship]), unlocked, owned });
  if (!fitted.ok) return { result: { ok: false, why: fitted.why, text: 'Something there isn’t yours any more: the yard has opened again on what’s flown.' } };
  const paid = economy.checkout(toBuy);
  if (!paid.ok) return { result: { ok: false, why: paid.why, text: paid.why === 'credits' ? `Short ${priced(paid.total - economy.credits)}.` : `The ${paid.item?.name ?? 'paint'} can’t be bought.` } };
  const text = toBuy.length ? `Bought the ${toBuy[0].name} paint for ${priced(paid.total)}. Painted.` : 'Painted.';
  return { result: { ok: true, text, live: { loadout: fitted.loadout } }, loadouts: { ...loadouts, [ship]: fitted.saved } };
}
