// The market's own saves, beside the wallet's (runtime/saves.js, made with the
// same saves in EconomyProvider.jsx): each crew's hold (tp-ships), and what
// you've sold and bought at each station lately, the fields you've emptied
// and the wrecks you've salvaged (tp-market), and the stations you've docked
// at (`known`: each its trade, for the Market tab's tips, trade.js's priceAt
// working their prices out live). Deltas only, never a generated thing.
// Shocks (a hail's deal, both ways; and an event's near, `dear`, on what the
// station asks alone, kept under the key's own `|dear`) are kept with their end, the past ones let go
// and SHOCKS_KEEP at most, so a shortage you fly towards is still there after
// a reload; one per station and good, a fresh one extending it (the larger
// multiplier, the later end), never stacking. The scene's way to a generated
// station's system (setSystems), which a far fight's shortage is worked out
// from (shortage.js), is the visit's. Pure.
//
// createMarket({ saves, now, later, cancel }) → { hold(crew, room) → hold.js's
//   ops on that crew's lots, cargo(crew, room) → { has, take } for the wallet,
//   yours(stationId, good, t) → net units lately, note(stationId, good, n, t)
//   (n sold +, bought −), empty(id, t), isEmpty(id, t), salvage(id),
//   salvaged(id), shock(stationId, good, mul, until, { dear }), shockOf(stationId, good,
//   t), shockAt(stationId, good, t) → { mul, until } | null (the shock on now), dearOf(stationId,
//   good, t) and dearAt(stationId, good, t) (an event's, on what it asks), setSystems(fn) (fn(stationId) → its system, the scene's, while its sector's loaded),
//   systemOf(stationId) → that system or null, pod() → the cargo pod or null, setPod(pod | null), know(station, t),
//   known() → [station] (the docked, newest first, then the charted, newest first, each `seen: true`),
//   see(stations, t) (the generated stations a scan charted, one or a list of { id, label }, known as charted till you dock
//   there, once a station, a re-scan only moving it on), wearOf(crew) → 0…1, setWear(crew, w,
//   { quiet }) (ships/repairs.js's hull wear, kept beside the hold; quiet:
//   saved but not told), insuredOf(crew) →
//   credits, insure(crew, worth), claim(crew) → the worth insured, cleared
//   (sinks.js's: the hold insured at a dock, claimed when shot down), jobs() → [job] (contracts.js's, the
//   deliveries taken on), addJob(job), dropJob(id), changed(), on(fn) → off, flush() }
//   (the pod: signatures/pod.js's, one at a time, kept in tp-market)
// SHIPS_KEY, MARKET_KEY, EMPTY_FOR (ms a field stays empty), KEEP (the most of each kept),
// KNOWN_KEEP (the most stations known; the oldest docked at dropped), SEEN_KEEP (the most charted kept, saved as
// [id, label, t] and the rest worked out from the id, as trade.js's stationFor does), SHOCKS_KEEP (the most shocks kept)

import { parseSpaceId } from '../../../lib/space/address.js';
import { areaOf } from './areas';
import { holdOps, readHold } from './hold';
import { yoursAt } from './prices';
import { stationTypeOf } from './stations';

export const SHIPS_KEY = 'tp-ships';
export const MARKET_KEY = 'tp-market';
export const EMPTY_FOR = 2 * 3600 * 1000;
export const KEEP = 2000;
export const KNOWN_KEEP = 60;
export const SEEN_KEEP = 60;
export const SHOCKS_KEEP = 32;
const SAVE_AFTER = 500;

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const keepLast = (obj, max) => {
  const keys = Object.keys(obj);
  if (keys.length <= max) return obj;
  const keepKeys = keys.sort((a, b) => (obj[a]?.t ?? obj[a]) - (obj[b]?.t ?? obj[b])).slice(-max);
  return Object.fromEntries(keepKeys.map((k) => [k, obj[k]]));
};

export function createMarket({ saves = null, now = () => Date.now(), later = (fn, ms) => setTimeout(fn, ms), cancel = (h) => clearTimeout(h) } = {}) {
  saves?.register({ key: SHIPS_KEY, version: 1 });
  saves?.register({ key: MARKET_KEY, version: 1 });
  const ships = isObject(saves?.get(SHIPS_KEY, null)) ? saves.get(SHIPS_KEY, null) : {};
  const raw = isObject(saves?.get(MARKET_KEY, null)) ? saves.get(MARKET_KEY, null) : {};
  const holds = {};
  for (const [crew, s] of Object.entries(ships)) if (isObject(s)) holds[crew] = readHold(s.hold);
  const wear = {};
  for (const [crew, s] of Object.entries(ships)) if (isObject(s) && Number.isFinite(s.wear) && s.wear > 0) wear[crew] = Math.min(1, s.wear);
  const insured = {};
  for (const [crew, s] of Object.entries(ships)) if (isObject(s) && Number.isFinite(s.insured) && s.insured > 0) insured[crew] = Math.floor(s.insured);
  const yours = {};
  for (const [k, e] of Object.entries(isObject(raw.yours) ? raw.yours : {})) if (isObject(e) && Number.isFinite(e.n) && Number.isFinite(e.t)) yours[k] = { n: e.n, t: e.t };
  const emptied = {};
  for (const [k, t] of Object.entries(isObject(raw.emptied) ? raw.emptied : {})) if (Number.isFinite(t)) emptied[k] = t;
  const salvagedSet = new Set(Array.isArray(raw.salvaged) ? raw.salvaged.filter((v) => typeof v === 'string').slice(-KEEP) : []);
  // (a pod's claim, what the insurer paid for it, and the space it went down in: none of them in an older save)
  const readPod = (p) => (isObject(p) && Array.isArray(p.at) && p.at.length === 3 && p.at.every(Number.isFinite) ? { crew: typeof p.crew === 'string' ? p.crew : null, at: [...p.at], sector: Array.isArray(p.sector) ? [...p.sector] : null, t: Number.isFinite(p.t) ? p.t : 0, lots: readHold(p.lots), ...(Number.isFinite(p.claimed) && p.claimed > 0 ? { claimed: Math.floor(p.claimed) } : {}), ...(typeof p.space === 'string' && p.space ? { space: p.space.slice(0, 80), ...(typeof p.spaceName === 'string' ? { spaceName: p.spaceName.slice(0, 60) } : {}) } : {}) } : null);
  // a station's trade as trade.js has it (stationFor, placeMarket), kept small: its id, name, where, kind and area
  const isCube = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
  const readKnown = (s, t) =>
    isObject(s) && typeof s.stationId === 'string' && isCube(s.sector) && typeof s.type === 'string' && isObject(s.area) && typeof s.area.id === 'string'
      ? {
          t,
          stationId: s.stationId,
          label: typeof s.label === 'string' ? s.label.slice(0, 60) : null,
          sector: [...s.sector],
          pocket: typeof s.pocket === 'string' ? s.pocket : null,
          type: s.type,
          area: { id: s.area.id, kind: typeof s.area.kind === 'string' ? s.area.kind : 'region', danger: Number(s.area.danger) || 0, richness: Number(s.area.richness) || 0, d: Number(s.area.d) || 0 },
        }
      : null;
  const known = {};
  for (const [id, s] of Object.entries(isObject(raw.known) ? raw.known : {})) {
    const k = Number.isFinite(s?.t) ? readKnown(s, s.t) : null;
    if (k && k.stationId === id) known[id] = k;
  }
  // (a generated station the scan charted: its sector, area and kind from its id alone, as trade.js's stationFor
  // works them out; none docked at, and none of another kind of id)
  const seenOf = (id, label, t) => {
    const p = typeof id === 'string' && Number.isFinite(t) ? parseSpaceId(id) : null;
    if (!p || !Number.isFinite(p.wonder) || known[id]) return null;
    const sector = [p.sx, p.sy, p.sz];
    const area = areaOf(sector);
    return readKnown({ stationId: id, label: typeof label === 'string' ? label : null, sector, type: stationTypeOf(id, area), area }, t);
  };
  const seen = {};
  for (const v of Array.isArray(raw.seen) ? raw.seen : []) {
    const k = Array.isArray(v) ? seenOf(v[0], v[1], v[2]) : null;
    if (k) seen[k.stationId] = k;
  }
  // the deliveries taken on (contracts.js's jobs), a few at most
  const readJob = (j) =>
    isObject(j) && typeof j.id === 'string' && typeof j.to === 'string' && typeof j.good === 'string' && [j.n, j.deposit, j.pay, j.until].every(Number.isFinite)
      ? { id: j.id, ...(j.kind === 'order' ? { kind: 'order' } : {}), from: typeof j.from === 'string' ? j.from : null, to: j.to, toLabel: typeof j.toLabel === 'string' ? j.toLabel.slice(0, 60) : null, ...(j.toSeen === true ? { toSeen: true } : {}), good: j.good, n: Math.floor(j.n), deposit: Math.floor(j.deposit), pay: Math.floor(j.pay), until: j.until }
      : null;
  let jobs = (Array.isArray(raw.jobs) ? raw.jobs : []).map(readJob).filter(Boolean).slice(0, 8);
  let pod = readPod(raw.pod);
  if (pod && !pod.lots.length) pod = null;
  const shocks = new Map();
  // (the shocks saved, an optional field an older save hasn't got: each [key, mul, until], the past ones left behind)
  for (const v of Array.isArray(raw.shocks) ? raw.shocks : []) {
    if (Array.isArray(v) && typeof v[0] === 'string' && Number.isFinite(v[1]) && v[1] > 0 && Number.isFinite(v[2]) && v[2] > now()) shocks.set(v[0], { mul: v[1], until: v[2] });
  }
  const shocksKept = () =>
    [...shocks.entries()]
      .filter(([, s]) => s.until > now())
      .sort((a, b) => b[1].until - a[1].until)
      .slice(0, SHOCKS_KEEP)
      .map(([k, s]) => [k, s.mul, s.until]);
  let systemsOf = null; // (the scene's way to a generated station's system: setSystems)
  const listeners = new Set();
  let pending = null;

  const write = () => {
    pending = null;
    const crews = new Set([...Object.keys(holds), ...Object.keys(wear), ...Object.keys(insured)]);
    saves?.set(SHIPS_KEY, Object.fromEntries([...crews].map((crew) => [crew, { hold: (holds[crew] ?? []).map((l) => ({ ...l, from: { ...l.from } })), ...(wear[crew] > 0 ? { wear: wear[crew] } : {}), ...(insured[crew] > 0 ? { insured: insured[crew] } : {}) }])));
    const kept = shocksKept();
    saves?.set(MARKET_KEY, { yours: keepLast(yours, KEEP), emptied: keepLast(emptied, KEEP), salvaged: [...salvagedSet].slice(-KEEP), pod, known: keepLast(known, KNOWN_KEEP), ...(Object.keys(seen).length ? { seen: Object.values(keepLast(seen, SEEN_KEEP)).map((k) => [k.stationId, k.label, k.t]) } : {}), jobs, ...(kept.length ? { shocks: kept } : {}) });
  };
  // (saved a moment later; told to the listeners unless quiet)
  const changed = ({ quiet = false } = {}) => {
    if (saves && pending === null) {
      // (a timer that runs at once, as a test's may, has written already: nothing's pending)
      let ran = false;
      const h = later(() => ((ran = true), write()), SAVE_AFTER);
      if (!ran) pending = h;
    }
    if (!quiet) for (const fn of listeners) fn();
  };
  const lotsOf = (crew) => (holds[crew] ??= []);
  // a hold's ops that save what they change
  const hold = (crew, room) => {
    const ops = holdOps(lotsOf(crew), room);
    const saving = (fn) => (...a) => {
      const r = fn(...a);
      if (r) changed();
      return r;
    };
    return { ...ops, get used() { return ops.used; }, get free() { return ops.free; }, add: saving(ops.add), remove: (g, n) => { const r = ops.remove(g, n); if (r.length) changed(); return r; }, take: saving(ops.take) };
  };
  const key = (stationId, good) => `${stationId}|${good}`;

  return {
    hold,
    cargo: (crew, room) => {
      const h = () => hold(crew, room);
      return { has: (goods) => h().has(goods), take: (goods) => h().take(goods) };
    },
    yours: (stationId, good, t = now()) => yoursAt(yours[key(stationId, good)], t),
    note(stationId, good, n, t = now()) {
      if (!Number.isFinite(n) || !n) return;
      const k = key(stationId, good);
      yours[k] = { n: yoursAt(yours[k], t) + n, t };
      changed();
    },
    empty(id, t = now()) {
      emptied[id] = t;
      changed();
    },
    isEmpty: (id, t = now()) => Number.isFinite(emptied[id]) && t - emptied[id] < EMPTY_FOR,
    salvage(id) {
      if (salvagedSet.has(id)) return;
      salvagedSet.add(id);
      changed();
    },
    salvaged: (id) => salvagedSet.has(id),
    shock(stationId, good, mul, until, { dear = false } = {}) {
      if (Number.isFinite(mul) && mul > 0 && Number.isFinite(until)) {
        const k = dear ? `${key(stationId, good)}|dear` : key(stationId, good);
        const was = shocks.get(k);
        // (a fresh event on a shock still on extends it: the larger multiplier, the later end, never the product)
        shocks.set(k, was && was.until > now() ? { mul: Math.max(was.mul, mul), until: Math.max(was.until, until) } : { mul, until });
        // (and the map kept small: the soonest to end dropped past the most kept; the past ones are let go as it's saved and read)
        if (shocks.size > SHOCKS_KEEP) [...shocks.entries()].sort((a, b) => a[1].until - b[1].until).slice(0, shocks.size - SHOCKS_KEEP).forEach(([kk]) => shocks.delete(kk));
      }
      changed();
    },
    shockOf(stationId, good, t = now()) {
      const s = shocks.get(key(stationId, good));
      return s && t < s.until ? s.mul : 1;
    },
    shockAt(stationId, good, t = now()) {
      const s = shocks.get(key(stationId, good));
      return s && t < s.until ? { mul: s.mul, until: s.until } : null;
    },
    dearOf(stationId, good, t = now()) {
      const s = shocks.get(`${key(stationId, good)}|dear`);
      return s && t < s.until ? s.mul : 1;
    },
    dearAt(stationId, good, t = now()) {
      const s = shocks.get(`${key(stationId, good)}|dear`);
      return s && t < s.until ? { mul: s.mul, until: s.until } : null;
    },
    setSystems(fn) {
      systemsOf = typeof fn === 'function' ? fn : null;
    },
    systemOf: (stationId) => systemsOf?.(stationId) ?? null,
    pod: () => pod,
    setPod(next) {
      pod = readPod(next);
      if (pod && !pod.lots.length) pod = null;
      changed();
    },
    // a station docked at, kept (and its time moved on: the oldest docked at go first past KNOWN_KEEP)
    know(station, t = now()) {
      const k = readKnown(station, t);
      if (!k) return;
      known[k.stationId] = k;
      delete seen[k.stationId]; // (charted, then docked at: one row, the docked one)
      const keep = keepLast(known, KNOWN_KEEP);
      for (const id of Object.keys(known)) if (!keep[id]) delete known[id];
      changed();
    },
    // a station the scan charted, known as charted (a re-scan moves it on, never a second row; one docked at stays docked)
    see(stations, t = now()) {
      let any = false;
      for (const station of [].concat(stations ?? [])) {
        const k = seenOf(station?.id ?? station?.stationId, station?.label ?? null, t);
        if (k) (seen[k.stationId] = k), (any = true);
      }
      if (!any) return;
      const keep = keepLast(seen, SEEN_KEEP);
      for (const id of Object.keys(seen)) if (!keep[id]) delete seen[id];
      changed();
    },
    wearOf: (crew) => wear[crew] ?? 0,
    setWear(crew, w, { quiet = false } = {}) {
      const next = Number.isFinite(w) ? Math.min(1, Math.max(0, w)) : 0;
      if (next === (wear[crew] ?? 0)) return;
      if (next > 0) wear[crew] = next;
      else delete wear[crew];
      changed({ quiet });
    },
    insuredOf: (crew) => insured[crew] ?? 0,
    insure(crew, worth) {
      if (!Number.isFinite(worth) || worth <= 0) return;
      insured[crew] = Math.floor(worth);
      changed();
    },
    claim(crew) {
      const was = insured[crew] ?? 0;
      if (!was) return 0;
      delete insured[crew];
      changed();
      return was;
    },
    jobs: () => jobs.map((j) => ({ ...j })),
    addJob(job) {
      const j = readJob(job);
      if (!j || jobs.some((x) => x.id === j.id)) return false;
      jobs = [...jobs, j].slice(-8);
      changed();
      return true;
    },
    dropJob(id) {
      const was = jobs.length;
      jobs = jobs.filter((j) => j.id !== id);
      if (jobs.length !== was) changed();
    },
    known: () => [
      ...Object.values(known).sort((a, b) => b.t - a.t).map((s) => ({ ...s, sector: [...s.sector], area: { ...s.area } })),
      ...Object.values(seen).sort((a, b) => b.t - a.t).map((s) => ({ ...s, sector: [...s.sector], area: { ...s.area }, seen: true })),
    ],
    changed,
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    flush() {
      if (pending === null) return;
      cancel(pending);
      write();
    },
  };
}
