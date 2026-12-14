// The cargo pod: when the ship goes down, what's in its hold (less what the
// Falcon's compartments hide) drops where it went, kept until it's flown back
// to and taken aboard. One pod at a time: going down again before it's
// recovered loses the older. It keeps which space it went down in (`space`: null
// for the shared universe, a pocket's seed, and its name to say), and what the
// insurer paid for it then (`claimed`, market/sinks.js's payout): a pod taken
// back is no loss, so that claim is repaid as its goods come back, from the
// credits, and what they can't cover out of the goods themselves, the cheapest
// first (settlePod: never richer for having gone down). Pure: the market's
// store keeps it (tp-market).
//
// POD_REACH: how close the ship must be to take it aboard (map units)
// dropPod({ crew, room, lots, at, sector, t, space, spaceName }) → { pod | null, keep: lots }
// nearPod(pod, ship) → boolean
// recoverInto(pod, hold) → { got (units), lots: what came aboard, pod: what's left, or null }
// settlePod({ pod, lots, left, credits }) → { repay (credits), back: lots the insurer keeps, claimed (still
//   owed on what's left) }: lots the goods taken back, left the pod after (null when it's all back)
// podSpace(pod, space) → whether the pod is in this space (null: the shared universe)

import { GOODS } from '../market/goods';
import { hidden } from './index';

export const POD_REACH = 8;

const units = (lots) => lots.reduce((n, l) => n + l.n, 0);
// (lots at base, as market/sinks.js's holdWorth has them)
const worth = (lots) => (lots ?? []).reduce((n, l) => n + (GOODS[l?.good]?.base ?? 0) * Math.max(0, l?.n ?? 0), 0);
export function dropPod({ crew, room, lots, at, sector, t = 0, space = null, spaceName = null }) {
  const keep = hidden(crew, room, lots);
  const kept = new Map();
  for (const l of keep) kept.set(l, l.n);
  // what's dropped: each lot less what the compartments keep of the same good and origin
  const left = new Map(keep.map((l) => [`${l.good}|${l.from?.sector?.join(',')}|${l.from?.pocket}`, l.n]));
  const dropped = [];
  for (const l of lots ?? []) {
    const key = `${l.good}|${l.from?.sector?.join(',')}|${l.from?.pocket}`;
    const k = Math.min(l.n, left.get(key) ?? 0);
    if (k) left.set(key, left.get(key) - k);
    if (l.n - k > 0) dropped.push({ ...l, n: l.n - k });
  }
  if (!units(dropped) || !Array.isArray(at)) return { pod: null, keep };
  return { pod: { crew, at: [...at], sector: Array.isArray(sector) ? [...sector] : null, t, lots: dropped, ...(space ? { space: String(space), ...(spaceName ? { spaceName: String(spaceName) } : {}) } : {}) }, keep };
}

export const nearPod = (pod, ship) => Boolean(pod && ship) && Math.hypot(ship.x - pod.at[0], ship.y - pod.at[1], ship.z - pod.at[2]) <= POD_REACH;

export function recoverInto(pod, hold) {
  if (!pod || !hold) return { got: 0, lots: [], pod };
  let got = 0;
  const rest = [];
  const lots = [];
  for (const l of pod.lots) {
    const n = hold.add(l.good, l.n, l.from);
    got += n;
    if (n > 0) lots.push({ ...l, n });
    if (l.n - n > 0) rest.push({ ...l, n: l.n - n });
  }
  return { got, lots, pod: rest.length ? { ...pod, lots: rest } : null };
}

export const podSpace = (pod, space = null) => Boolean(pod) && (pod.space ?? null) === (space === null || space === undefined ? null : String(space));

// the claim repaid as the goods come back: its share by their worth (all of what's still owed once the pod's
// empty), from the credits, and what they can't cover in whole units of what came back, the cheapest first
export function settlePod({ pod, lots = [], left = null, credits = 0 }) {
  const claimed = Number.isFinite(pod?.claimed) && pod.claimed > 0 ? Math.floor(pod.claimed) : 0;
  if (!claimed || !lots.length) return { repay: 0, back: [], claimed };
  const all = worth(pod.lots);
  const got = worth(lots);
  const due = left ? Math.min(claimed, Math.round((claimed * got) / Math.max(1, all))) : claimed;
  const repay = Math.min(due, Math.max(0, Math.floor(Number(credits) || 0)));
  let short = due - repay;
  const back = [];
  for (const l of [...lots].sort((a, b) => (GOODS[a.good]?.base ?? 0) - (GOODS[b.good]?.base ?? 0))) {
    if (short <= 0) break;
    const each = GOODS[l.good]?.base ?? 0;
    if (each <= 0) continue;
    const n = Math.min(l.n, Math.ceil(short / each));
    back.push({ ...l, n });
    short -= n * each;
  }
  return { repay, back, claimed: claimed - due };
}
