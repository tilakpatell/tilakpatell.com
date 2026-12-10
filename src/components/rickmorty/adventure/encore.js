// Encore: what the Story tab offers once episode 13 is done (P13's last part,
// lane R5). Each day three contracts, seeded by the date so everyone gets the
// same three and they hold all day: a place through the garage portal
// (C-137's dial, not a planet), a shift at the Citadel, and a planet on the
// dial. A contract is the place's game won again that day; it pays
// CONTRACT.pay once, and the third done pays CONTRACT.full on top (proved,
// with the rest of the pay, in proofs/Proofs/Pay.lean: `day_le`). Every line is
// the site's own.
//
// What's done today is kept under `tp-rm-encore` ({ day, done }, version 1);
// another day's is dropped. Pure: no React, no wallet (./purse.js credits it).
//
// dayOf(date) → 'YYYY-MM-DD' (the visitor's own day); contractsFor(day) →
//   [{ id, area: 'c137' | 'citadel' | 'planet', place, says, pay }] (none for a
//   day that isn't one); createEncore({ saves, day }) → { contracts,
// riftShown(rift, record, nameOf) → { name, says, done, streak, best } | null:
//   what the Encore tab shows of the Rift of the day (lane R3's)
//   win(area, place) → Schmeckles, won(place) → Schmeckles (its area worked
//   out: areaOf), isDone(id), left, on(fn) → off }
// areaOf(place) → 'c137' | 'citadel' | 'planet', or null for no pool's place

import { rng } from '../../../lib/noise';
import { DESTINATIONS, isPlanet } from '../world/dimensions/destinations';
import { QUESTS } from '../citadel/story';

export const ENCORE_KEY = 'tp-rm-encore';
export const CONTRACT = Object.freeze({ pay: 60, full: 60, a: 3 });

const DIALLED = ['birdworld', 'gearworld', 'pluto', 'squanch'];
const SHIFTS = ['daycare', 'wafers', 'locos'];
const place = (d) => ({ id: d.id, name: d.name });
export const POOLS = Object.freeze({
  c137: DESTINATIONS.filter((d) => !isPlanet(d.id) && d.tasks?.length).map(place),
  citadel: SHIFTS.map((id) => QUESTS.find((q) => q.id === id)).filter(Boolean).map(place),
  planet: DIALLED.map((id) => DESTINATIONS.find((d) => d.id === id)).filter(Boolean).map(place),
});
const AREAS = ['c137', 'citadel', 'planet'];
export const areaOf = (place) => AREAS.find((a) => POOLS[a].some((p) => p.id === place)) ?? null;

const SAYS = {
  c137: [
    (n) => `A note on the dial, in nobody’s handwriting: “Win at ${n}. Today.”`,
    (n) => `Somebody in another dimension has a bet against you at ${n}. Make them pay up.`,
    (n) => `${n} misses you. Go and win there again.`,
  ],
  citadel: [
    (n) => `The concourse board is short-handed at ${n}. One more shift.`,
    (n) => `A clipboard by the lift says ${n} needs a closer. That’s you.`,
  ],
  planet: [
    (n) => `A postcard from ${n} with one word on it: “Again.”`,
    (n) => `The dial keeps drifting to ${n}. Go and settle it.`,
  ],
};

const pad = (n) => String(n).padStart(2, '0');
export const dayOf = (date = new Date()) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const isDay = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
// FNV-1a over the day's name: the day's seed
const seedOf = (s) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
};
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r() * list.length))];

export function contractsFor(day) {
  if (!isDay(day)) return [];
  const r = rng(seedOf(day));
  return AREAS.map((area) => {
    const p = pick(POOLS[area], r);
    return { id: `${day}:${area}:${p.id}`, area, place: p.id, says: pick(SAYS[area], r)(p.name), pay: CONTRACT.pay };
  });
}

const valid = (v, day) => Boolean(v) && typeof v === 'object' && v.day === day && Array.isArray(v.done);

export function createEncore({ saves = null, day = dayOf() } = {}) {
  saves?.register({ key: ENCORE_KEY, version: 1 });
  const contracts = contractsFor(day);
  const stored = saves?.get(ENCORE_KEY, null);
  const done = new Set(valid(stored, day) ? stored.done.filter((id) => contracts.some((c) => c.id === id)) : []);
  const fns = new Set();
  const win = (area, placeId) => {
    const c = contracts.find((k) => k.area === area && k.place === placeId);
    if (!c || done.has(c.id)) return 0;
    done.add(c.id);
    saves?.set(ENCORE_KEY, { day, done: [...done] });
    [...fns].forEach((fn) => fn());
    return c.pay + (done.size === contracts.length ? CONTRACT.full : 0);
  };
  return {
    contracts,
    win,
    won: (placeId) => win(areaOf(placeId), placeId),
    on(fn) {
      fns.add(fn);
      return () => fns.delete(fn);
    },
    isDone: (id) => done.has(id),
    get left() {
      return contracts.length - done.size;
    },
  };
}

// What the list shows of a day's Rift (../world/dimensions/rift.js's riftOf) and its record
// (readRift): today's place by name, its twist, whether it's won today, the
// streak and the best. Null for no Rift, or a place with no name.
export function riftShown(rift, record, nameOf) {
  const name = rift ? nameOf(rift.place) : null;
  if (!name) return null;
  const r = record ?? { last: null, streak: 0, best: 0 };
  return { name, says: rift.modifier.name, done: r.last === rift.day, streak: r.streak, best: r.best };
}
