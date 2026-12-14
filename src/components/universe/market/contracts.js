// Delivery contracts: a docked station's haul jobs, each a load of one of
// the goods it sells to take to another station you can find (one you've
// docked at, store.js's known(), or a hand-made place's market) before a
// clock runs out. Taking one loads the goods into the hold and holds their
// worth as a deposit (the price the station asks); delivered in time, the
// deposit comes back with the pay, more for further and more dangerous. Late,
// the job's dropped and the goods are yours at the deposit's price: nothing's
// free to sell elsewhere, and only the pay's lost. The offers come round
// every hour, the same for everyone (the station, the hour and the seed).
// Pure: the clock, the stations and the wallet come in.
//
// JOBS (the numbers); offersAt({ market, station, places, t }) → [offer]
//   (offer: { id, from, to, toLabel, toSector, toPocket, good, n, deposit,
//   pay, minutes, d }); payOf(worth, d, danger) → credits;
// accept({ market, economy, crew, room, offer, station, t }) → { ok, why };
// deliverAt({ market, economy, crew, room, station, t }) → [{ job, paid }]
//   (every job due here whose goods are in the hold, delivered);
// lapse(market, t) → the jobs dropped as late
// ORDER (the numbers); orderAt({ market, station, t }) → an order or null: now
//   and then a station asks for a few of a refined or made good it needs
//   (stations.js's needs) brought to it, made at a works or bought: no deposit
//   and nothing loaded, paid on delivery here at its price here and a premium
//   (offer: { id, kind: 'order', from, to, toLabel, good, n, deposit: 0, pay,
//   minutes }); accept takes one on as a job, deliverAt pays it
// ordersKnown({ market, places, from, t }) → [{ station, order, d }]: the orders posted this hour at the
//   stations you know (store.js's known(), with the hand-made places' markets; none only charted), not taken yet, nearest
//   first from `from` ({ sector, pocket }: d sectors apart, Infinity in another universe), then the best
//   paid; seen from afar, as an order loads nothing and takes no deposit
// takeOrder({ market, economy, crew, room, station, offer, t }) → { ok, why }: an order taken as it was
//   shown, from anywhere, or { ok: false, why: 'gone' } when the station's order now is another (the hour
//   turned) or none (taken already): never a different order than the one shown

import { hash64 } from '../../expanse/shared/gen'; // (the Expanse's hash, by its face)
import { distanceOf } from './areas';
import { GOODS } from './goods';
import { STATION_TYPES, tradesOf } from './stations';
import { priceAt } from './trade';

export const JOBS = Object.freeze({
  offers: 3, // a station's offers at a time
  most: 3, // jobs taken on at once
  n: [3, 8], // units a load
  payBase: 0.3, // the pay: the load's worth × (payBase + payPer a sector) × (1 + danger there), and payMin at least
  payPer: 0.08,
  payMin: 30,
  minutesBase: 8, // the clock: minutesBase + minutesPer a sector (a pocket universe counts as minutesPocket)
  minutesPer: 3,
  minutesPocket: 6,
  hour: 3600 * 1000,
});

// (an order: one an hour at most, a station's, at half its hours; paid its price here and a fifth again; an hour and more
// to make or buy it and come back)
export const ORDER = Object.freeze({ chance: 0.5, n: [2, 4], premium: 1.2, minutes: 60 });
export const ORDERED = Object.freeze(new Set(['refined', 'made']));

const roll = (...k) => Number(hash64('job', ...k) % 1000003n) / 1000003;
const apart = (a, b) => distanceOf([0, 1, 2].map((i) => (a?.[i] ?? 0) - (b?.[i] ?? 0)));

export const payOf = (worth, d, danger = 0) => Math.max(JOBS.payMin, Math.round(worth * (JOBS.payBase + JOBS.payPer * d) * (1 + Math.min(1, Math.max(0, danger || 0)))));

export function offersAt({ market, station, places = [], t }) {
  if (!market || !station) return [];
  const taken = new Set(market.jobs().map((j) => j.id));
  const dests = places.filter((p) => p?.stationId && p.stationId !== station.stationId);
  if (!dests.length) return [];
  const hour = Math.floor(t / JOBS.hour);
  const sells = tradesOf(station.type, station.area).sells;
  const here = { sector: station.sector, pocket: station.pocket ?? null };
  const out = [];
  for (let i = 0; i < JOBS.offers; i++) {
    const id = `${station.stationId}:${hour}:${i}`;
    if (taken.has(id)) continue;
    const to = dests[Math.floor(roll(station.stationId, hour, i, 'to') * dests.length)];
    const g0 = Math.floor(roll(station.stationId, hour, i, 'good') * sells.length);
    let good = sells[g0];
    if (!to || !good || GOODS[good]?.rare) continue;
    // (the same load to the same station is one offer: each rolls its own, and two can come up alike, so a
    // repeat takes the next good the station sells that isn't one, or is left out)
    const alike = (g) => GOODS[g]?.rare || out.some((o) => o.to === to.stationId && o.good === g);
    for (let k = 1; alike(good) && k < sells.length; k++) good = sells[(g0 + k) % sells.length];
    if (alike(good)) continue;
    const n = JOBS.n[0] + Math.floor(roll(station.stationId, hour, i, 'n') * (JOBS.n[1] - JOBS.n[0] + 1));
    const pocket = (to.pocket ?? null) !== (station.pocket ?? null);
    const d = pocket ? 0 : apart(to.sector, station.sector);
    const deposit = n * priceAt(market, station, good, here, t).buy;
    out.push({ id, from: station.stationId, to: to.stationId, toLabel: to.label ?? null, ...(to.seen ? { toSeen: true } : {}), toSector: [...to.sector], toPocket: to.pocket ?? (pocket ? 'main' : null), good, n, deposit, pay: payOf(deposit, Math.max(1, d), to.area?.danger ?? 0), minutes: pocket ? JOBS.minutesPocket + JOBS.minutesBase : JOBS.minutesBase + JOBS.minutesPer * Math.max(1, d), d });
  }
  return out;
}

export function orderAt({ market, station, t }) {
  if (!market || !station) return null;
  const hour = Math.floor(t / JOBS.hour);
  const id = `${station.stationId}:${hour}:order`;
  if (market.jobs().some((j) => j.id === id)) return null;
  const wants = (STATION_TYPES[station.type]?.needs ?? []).filter((g) => ORDERED.has(GOODS[g]?.family));
  if (!wants.length || roll(station.stationId, hour, 'order') >= ORDER.chance) return null;
  const good = wants[Math.floor(roll(station.stationId, hour, 'order', 'good') * wants.length)];
  const n = ORDER.n[0] + Math.floor(roll(station.stationId, hour, 'order', 'n') * (ORDER.n[1] - ORDER.n[0] + 1));
  const sell = priceAt(market, station, good, { sector: station.sector, pocket: station.pocket ?? null }, t).sell;
  return { id, kind: 'order', from: station.stationId, to: station.stationId, toLabel: station.label ?? null, toSector: [...station.sector], toPocket: null, good, n, deposit: 0, pay: Math.round(n * sell * ORDER.premium), minutes: ORDER.minutes, d: 0 };
}

export function accept({ market, economy, crew, room, offer, station, t }) {
  if (!market || !economy || !offer) return { ok: false, why: 'shop' };
  const jobs = market.jobs();
  if (jobs.some((j) => j.id === offer.id)) return { ok: false, why: 'taken' };
  if (jobs.length >= JOBS.most) return { ok: false, why: 'most' };
  // (an order: nothing to pay or load, only the promise)
  if (offer.kind === 'order') {
    market.addJob({ id: offer.id, kind: 'order', from: offer.from, to: offer.to, toLabel: offer.toLabel, good: offer.good, n: offer.n, deposit: 0, pay: offer.pay, until: t + offer.minutes * 60 * 1000 });
    return { ok: true };
  }
  const hold = market.hold(crew, room);
  if (hold.free < offer.n) return { ok: false, why: 'room' };
  if (!economy.spend(offer.deposit)) return { ok: false, why: 'credits' };
  hold.add(offer.good, offer.n, { sector: station?.sector ?? [0, 0, 0], pocket: station?.pocket ?? null });
  market.addJob({ id: offer.id, from: offer.from, to: offer.to, toLabel: offer.toLabel, ...(offer.toSeen ? { toSeen: true } : {}), good: offer.good, n: offer.n, deposit: offer.deposit, pay: offer.pay, until: t + offer.minutes * 60 * 1000 });
  return { ok: true };
}

export function deliverAt({ market, economy, crew, room, station, t }) {
  if (!market || !economy || !station) return [];
  const out = [];
  for (const job of market.jobs()) {
    if (job.to !== station.stationId || t > job.until) continue;
    const hold = market.hold(crew, room);
    if (hold.count(job.good) < job.n) continue;
    hold.remove(job.good, job.n);
    const paid = job.deposit + job.pay;
    economy.credit(paid, 'delivery');
    market.dropJob(job.id);
    out.push({ job, paid });
  }
  return out;
}

export function lapse(market, t) {
  if (!market) return [];
  const late = market.jobs().filter((j) => t > j.until);
  for (const j of late) market.dropJob(j.id);
  return late;
}

export function ordersKnown({ market, places = [], from = null, t }) {
  if (!market) return [];
  const seen = new Set();
  const out = [];
  for (const station of [...market.known(), ...places]) {
    // (a station only charted is a place you know of, not its live state: its orders wait till you've docked there)
    if (!station?.stationId || station.seen || seen.has(station.stationId)) continue;
    seen.add(station.stationId);
    const order = orderAt({ market, station, t });
    if (!order) continue;
    const near = from?.sector && (station.pocket ?? null) === (from.pocket ?? null);
    out.push({ station, order, d: near ? apart(station.sector, from.sector) : Infinity });
  }
  return out.sort((a, b) => a.d - b.d || b.order.pay - a.order.pay);
}

export function takeOrder({ market, economy, crew, room, station, offer, t }) {
  if (!market || !station || offer?.kind !== 'order') return { ok: false, why: 'shop' };
  const now = orderAt({ market, station, t });
  // (the same order, its own id, good and count; its pay as it was shown, the terms taken on)
  if (!now || now.id !== offer.id || now.good !== offer.good || now.n !== offer.n) return { ok: false, why: 'gone' };
  return accept({ market, economy, crew, room, offer, station, t });
}

