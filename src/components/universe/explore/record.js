// The explorer's record (tp-explore): every generated sector you've been in,
// which of its systems and things you've scanned, whether it's Surveyed (all
// its systems scanned), the data not yet paid at a station, and the counts.
// Sector keys and small sets only, never a generated thing. Pure.
//
// createRecord({ saves, now, later, cancel }) → { chart(sector, worth) → worth
//   paid in (0 if charted before), isCharted(sector), scanSystem(sector, i,
//   worth), scanThing(sector, id, worth) → worth paid in (0 if scanned
//   before), isScanned(sector, i), isThingScanned(sector, id), scannedIn(sector) → systems scanned,
//   survey(sector, systems, bonus) → bonus paid in once every system is
//   scanned (0 otherwise or again), data, payOut() → the data, the bank then
//   empty, record() → { sectors, systems, surveyed, furthest, data },
//   charted() → [sector keys], on(fn) → off, flush(),
//   markRock(sector, id) → whether newly marked: a rich lone rock of the lattice a pulse graded (its id
//   a wonder's, gen/things.js's thingRow), never paid, the sector's `rt` stamped now; rocksIn(sector) → [wonder index], the marked ones }
// EXPLORE_KEY, KEEP, LONE_KEEP
//
// A sector's lone-rock marks are kept only while it's among the LONE_KEEP last marked (by its entry's `rt`,
// stamped whenever a pulse grades a rich lone rock there, new or marked before; one without a stamp counts
// as its `t`); an older one loses those marks, the least lately marked first, when the record is written,
// and keeps everything else. A sector with none saves as it always did, with no `r` (scanLog.js's
// readSector): an older save loads and saves back the same.

import { parseSpaceId } from '../../../lib/space/address.js';
import { countScans, mark, markThing, readSector, scanned, thingScanned } from './scanLog';

export const EXPLORE_KEY = 'tp-explore';
export const KEEP = 4000; // (charted sectors kept with their scans; the counts go on past it)
// (the sectors last marked keeping their rich lone rocks' marks: measured, every rich lone rock of a sector marked is
// about 3.5 KB of the save (some 860 rich of 5,800 lone, a bit each in 32-bit words, each word about 15 B of
// JSON), so at most about 225 KB; 40 pulses in one sector about 2.1 KB)
export const LONE_KEEP = 64;
const SAVE_AFTER = 500;

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const whole = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const keyOf = (s) => (Array.isArray(s) ? s.slice(0, 3).map((v) => Math.round(Number(v) || 0)).join(',') : '0,0,0');
const gap = (s) => Math.max(...(Array.isArray(s) ? s.slice(0, 3) : [0]).map((v) => Math.abs(Number(v) || 0)));

export function createRecord({ saves = null, now = () => Date.now(), later = (fn, ms) => setTimeout(fn, ms), cancel = (h) => clearTimeout(h) } = {}) {
  saves?.register({ key: EXPLORE_KEY, version: 2 });
  const saved = saves?.get(EXPLORE_KEY, null);
  const raw = isObject(saved) ? saved : {};
  const charted = {};
  for (const [k, e] of Object.entries(isObject(raw.charted) ? raw.charted : {}))
    if (/^-?\d+,-?\d+,-?\d+$/.test(k) && isObject(e)) charted[k] = readSector(e);
  const counts = { sectors: 0, systems: 0, surveyed: 0, furthest: 0 };
  for (const k of Object.keys(counts)) counts[k] = whole(raw.counts?.[k]);
  let data = whole(raw.data);
  const listeners = new Set();
  let pending = null;
  let batching = false;
  let dirty = false;

  const write = () => {
    pending = null;
    const keys = Object.keys(charted).sort((a, b) => charted[a].t - charted[b].t);
    // (past the LONE_KEEP last marked, a sector's lone-rock marks go, here and in the save)
    const marked = keys.filter((k) => Object.keys(charted[k].r).length).sort((a, b) => (charted[a].rt ?? charted[a].t) - (charted[b].rt ?? charted[b].t));
    for (const k of marked.slice(0, -LONE_KEEP)) {
      charted[k].r = {};
      delete charted[k].rt;
    }
    const saved = (k) => {
      const { r, rt, ...rest } = charted[k];
      return Object.keys(r).length ? { ...rest, ids: [...rest.ids], r: { ...r }, rt: rt ?? rest.t } : { ...rest, ids: [...rest.ids] };
    };
    saves?.set(EXPLORE_KEY, { charted: Object.fromEntries(keys.slice(-KEEP).map((k) => [k, saved(k)])), data, counts: { ...counts } });
  };
  const changed = () => {
    if (batching) {
      dirty = true;
      return;
    }
    if (saves && pending === null) {
      let ran = false;
      const h = later(() => ((ran = true), write()), SAVE_AFTER);
      if (!ran) pending = h;
    }
    for (const fn of listeners) fn();
  };
  const bank = (worth) => {
    const n = whole(worth);
    data += n;
    return n;
  };
  const entry = (sector) => charted[keyOf(sector)];
  const ensure = (sector) => (charted[keyOf(sector)] ??= readSector({ t: now() }));

  return {
    // A pulse changes hundreds of bits synchronously. Save and notify once.
    batch(fn) {
      if (batching) return fn();
      batching = true;
      try {
        return fn();
      } finally {
        batching = false;
        if (dirty) {
          dirty = false;
          changed();
        }
      }
    },
    chart(sector, worth = 0) {
      if (entry(sector)) return 0;
      ensure(sector);
      counts.sectors++;
      counts.furthest = Math.max(counts.furthest, gap(sector));
      const n = bank(worth);
      changed();
      return n;
    },
    isCharted: (sector) => Boolean(entry(sector)),
    scanSystem(sector, i, worth = 0) {
      if (!Number.isSafeInteger(i) || i < 0) return 0;
      const e = ensure(sector);
      if (!mark(e.s, i)) return 0;
      counts.systems++;
      const n = bank(worth);
      changed();
      return n;
    },
    scanThing(sector, id, worth = 0) {
      if (typeof id !== 'string' || !id) return 0;
      const e = ensure(sector);
      if (!markThing(e, id)) return 0;
      const n = bank(worth);
      changed();
      return n;
    },
    markRock(sector, id) {
      const n = parseSpaceId(id)?.wonder;
      if (n === undefined) return false;
      const e = ensure(sector);
      const fresh = mark(e.r, n);
      // (graded again, marked before or not: the sector's marks are as late as this pulse, for LONE_KEEP)
      const t = now();
      if (fresh || e.rt !== t) {
        e.rt = t;
        changed();
      }
      return fresh;
    },
    rocksIn(sector) {
      const out = [];
      for (const [key, word] of Object.entries(entry(sector)?.r ?? {}))
        for (let b = 0; b < 32; b++) if (word & (1 << b)) out.push(Number(key) * 32 + b);
      return out;
    },
    isScanned: (sector, i) => scanned(entry(sector)?.s, i),
    isThingScanned: (sector, id) => thingScanned(entry(sector), id),
    scannedIn: (sector) => countScans(entry(sector)?.s),
    survey(sector, systems, bonus = 0) {
      const e = entry(sector);
      if (!e || e.done || !(systems > 0) || countScans(e.s) < systems) return 0;
      e.done = true;
      counts.surveyed++;
      const n = bank(bonus);
      changed();
      return n;
    },
    get data() {
      return data;
    },
    payOut() {
      const n = data;
      if (!n) return 0;
      data = 0;
      changed();
      return n;
    },
    record: () => ({ ...counts, data }),
    charted: () => Object.keys(charted),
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
