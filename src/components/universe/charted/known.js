// The places you know: the generated places you've been to or seen named,
// kept from one visit to the next. It keeps ids and nothing else, never
// what's at them (spec G, "seeds and deltas only"): a known place's name and
// position are worked out again from its id each visit. Pure (no React, DOM
// or three.js), and it imports only the ids and the address, so any lane can
// take it.
//
// It is spec G's table, built here because the map reads it first. Its
// table, `universe-known`, is in a database of its own (`tp-universe`,
// runtime/local.js's universeStore()), not a fourth in tp-store: that would
// take tp-store's version up, and the upgrade closes every older tab's
// connection, so a minecraft or /worlds tab of the build before left open
// would lose its writes till it reloaded.
//
// Past the cap it drops `slack` of the oldest at once: one sweep of a hundred
// rows now and then, not a write and a remove for every place past the cap.
//
// It knows a station's number range itself (w10000 up to the high lists at
// w20000) because those numbers are on the generator's face, which is the
// scene's side and not this module's to import; its test pins the range
// against a real sector's stations.
//
// KNOWN: { table, cap, slack, least (the lowest chart priority a thing needs
//   to be known by name alone), touch (seconds after which a visit again
//   moves a place's time up) }
// HOW: ['named', 'visited'], in rising order
// systemIdOf(id) → the canonical id of the system a system, planet, moon or
//   station belongs to, or null (any other wonder or thing, or no place)
// knowable(dest, chart = null) → whether a place seen only by name is worth
//   keeping: a system, planet, moon, station or wonder always; a thing or
//   extra when the chart it's drawn with ranks it KNOWN.least or more
// createKnown({ store = null, clock = () => Date.now() / 1000, cap, slack })
//   → { ready, add(id, how) → true when it wrote, how(id) → how | null,
//   has(id), remove(id) → true when it was known, list() → [{ id, how, t }]
//   newest first then by id (the same array until something changes),
//   size, flush() → settles when every write so far has landed }. The
//   table's rows are { how, t } by canonical id, t in wall seconds. ready
//   reads the table once and lets go of any broken row; an add or a remove
//   asked before then is applied after the read, an add with the t of its
//   call. Before ready settles, add's and remove's answers are provisional:
//   they weigh only what this visit has asked, not the table (an add of a
//   place the table holds visited says true, and writes nothing once the read
//   is in; a remove of a place only the table holds says false, and it goes).
//   A caller that counts on the answer awaits ready first. With no store the
//   places are kept in memory only.

import { parseSpaceId, spaceId } from '../../../lib/space/address.js';
import { canonicalPlace } from '../places/ids';

export const KNOWN = { table: 'universe-known', cap: 2000, slack: 100, least: 20, touch: 3600 };
export const HOW = ['named', 'visited'];

// a station is w<STATION_LOW + i>, system i's; the high lists start at w20000
const STATION_LOW = 10000;
const STATION_HIGH = 20000;
const BY_NAME = new Set(['system', 'planet', 'moon', 'station', 'wonder']);
const BY_CHART = new Set(['thing', 'extra']);

export function systemIdOf(id) {
  const p = parseSpaceId(canonicalPlace(id));
  if (!p) return null;
  const cube = [p.sx, p.sy, p.sz];
  if (p.wonder === undefined) return spaceId(cube, p.system);
  return p.wonder >= STATION_LOW && p.wonder < STATION_HIGH ? spaceId(cube, p.wonder - STATION_LOW) : null;
}

export function knowable(dest, chart = null) {
  if (!dest) return false;
  if (BY_NAME.has(dest.place)) return true;
  return BY_CHART.has(dest.place) && Number(chart?.priority) >= KNOWN.least;
}

const rank = (how) => HOW.indexOf(how);
const sound = (key, v) =>
  typeof key === 'string' && canonicalPlace(key) === key && v != null && typeof v === 'object' && rank(v.how) >= 0 && Number.isFinite(v.t);
const byId = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
const oldest = (a, b) => a[1].t - b[1].t || byId(a, b);
const newest = (a, b) => b[1].t - a[1].t || byId(a, b);
// the rule: new, higher, or visited again after `touch`; never lowered
const raises = (had, how, t) =>
  !had || rank(how) > rank(had.how) || (how === 'visited' && had.how === 'visited' && t - had.t > KNOWN.touch);

export function createKnown({ store = null, clock = () => Date.now() / 1000, cap = KNOWN.cap, slack = KNOWN.slack } = {}) {
  const rows = new Map(); // canonical id → { how, t }
  const early = []; // what was asked before the read: ['add', id, how, t] or ['remove', id]
  const writes = new Set();
  let read = false;
  let listed = null;

  const track = (p) => {
    const w = Promise.resolve(p).catch(() => {});
    writes.add(w);
    w.then(() => writes.delete(w));
  };
  const put = (id, row) => store && track(store.set(KNOWN.table, id, row));
  const drop = (id) => store && track(store.remove(KNOWN.table, id));

  const trim = () => {
    const over = rows.size - cap;
    if (over <= 0) return;
    const step = Math.max(1, slack);
    const n = Math.min(rows.size, Math.ceil(over / step) * step);
    const old = [...rows].sort(oldest).slice(0, n);
    for (const [id] of old) {
      rows.delete(id);
      drop(id);
    }
  };
  const apply = (id, how, t) => {
    if (!raises(rows.get(id), how, t)) return false;
    const row = { how, t };
    rows.set(id, row);
    listed = null;
    put(id, row);
    trim();
    return true;
  };
  const forget = (id) => {
    if (!rows.delete(id)) return false;
    listed = null;
    drop(id);
    return true;
  };

  const ready = (async () => {
    let got = [];
    try {
      got = store ? await store.list(KNOWN.table) : [];
    } catch {
      got = [];
    }
    rows.clear(); // (the early adds go again below, over what was read)
    for (const [key, v] of got) {
      if (sound(key, v)) rows.set(key, { how: v.how, t: v.t });
      else drop(key);
    }
    read = true;
    listed = null;
    for (const [op, id, how, t] of early) {
      if (op === 'add') apply(id, how, t);
      else forget(id);
    }
    early.length = 0;
    trim();
  })();

  return {
    ready,
    add(id, how) {
      const canon = canonicalPlace(id);
      if (!canon || rank(how) < 0) return false;
      const t = clock();
      if (read) return apply(canon, how, t);
      // before the read: kept in memory now, written once the read is in
      if (!raises(rows.get(canon), how, t)) return false;
      early.push(['add', canon, how, t]);
      rows.set(canon, { how, t });
      listed = null;
      return true;
    },
    how(id) {
      return rows.get(canonicalPlace(id))?.how ?? null;
    },
    has(id) {
      return rows.has(canonicalPlace(id));
    },
    remove(id) {
      const canon = canonicalPlace(id);
      if (!canon) return false;
      if (read) return forget(canon);
      early.push(['remove', canon]);
      listed = null;
      return rows.delete(canon);
    },
    list() {
      listed ??= Object.freeze(
        [...rows]
          .sort(newest)
          .map(([id, { how, t }]) => ({ id, how, t })),
      );
      return listed;
    },
    get size() {
      return rows.size;
    },
    async flush() {
      await ready;
      while (writes.size) await Promise.all([...writes]);
    },
  };
}
