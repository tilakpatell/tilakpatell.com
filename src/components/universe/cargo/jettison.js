// Jettison in flight: which lot goes when the pilot dumps cargo (the hold's
// gauge tapped or clicked, its key, its pad button). The cheapest good's
// oldest lot, whole, but never a good a delivery contract is waiting on
// (contracts.js's jobs, the market's): that's left aboard, and if nothing
// else is, nothing goes. The lot keeps where its goods came from (its
// `from`), so what's dumped and flown back through is worth what it was.
// Pure.
//
// pickLot(lots, jobs) → { good, n, from } | null: the lot to dump, from hold.js's lots (oldest first) and
//   the jobs taken on ([{ good }])
// why(lots, jobs) → 'empty' | 'contract' | null: why nothing can go, or null when something can

import { GOODS } from '../market/goods';

const promised = (jobs) => new Set((Array.isArray(jobs) ? jobs : []).map((j) => j?.good).filter(Boolean));

export function pickLot(lots, jobs = []) {
  const keep = promised(jobs);
  let best = null;
  for (const l of Array.isArray(lots) ? lots : []) {
    if (!l || !(l.n > 0) || keep.has(l.good) || !Object.hasOwn(GOODS, l.good)) continue;
    // (the cheapest good; of that good, the oldest lot: the first met, lots being oldest first)
    if (!best || GOODS[l.good].base < GOODS[best.good].base) best = l;
  }
  return best ? { good: best.good, n: best.n, from: best.from } : null;
}

export function why(lots, jobs = []) {
  const any = (Array.isArray(lots) ? lots : []).some((l) => l && l.n > 0);
  if (!any) return 'empty';
  return pickLot(lots, jobs) ? null : 'contract';
}
