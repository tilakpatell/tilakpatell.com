// The scene's chart: what the nav map shows of the generated places. It
// records the places you arrive at and those whose names you're shown, finds
// the ones you know, and answers the nav map's ask with light rows (chart/
// generated.js's ChartRow), capped. Pure (no React, DOM or three.js); only
// the scene imports it.
//
// What it never does:
//   - make a sector. It reads lane 2's loaded sectors and the four lane 3
//     fetched (through lane 3's resolve, which never builds), and asks the
//     worker pool for the rest, a sector at a time.
//   - call lane 3's fetch. That keeps the last four sectors fetched, so the
//     chart's asks would push out the one a pick or a trip is waiting on. It
//     asks the pool itself, under a key of its own ('chart|'), and lets each
//     sector go once its places are read.
//   - resolve a known place inside rows(). The answer is worked out from what
//     is cached; finding the rest is want's, in chunks of its own.
//   - store a name or a position. The table (known.js) holds ids, how you
//     know each and when; a known place's row is worked out again each visit
//     and kept in memory only.
//
// What it fetches, and when. Lane 3's hand-off: resolve the visited places in
// view, not the whole list. So a known place whose sector isn't at hand is
// fetched only when its sector comes within the ask's pool (chartQuery's: the
// view's range, and past CHARTED.widest the ask made there), or, at the
// universe level, when it is among the nearest past that (done item 7, "out
// to everything you know"). What it has found it draws by the view's own
// range, however far the chart pulls out: that asks the pool nothing. While
// the search box holds a query it takes the rest too: spec F's search covers
// every place you know, and the search is the visitor's own ask. At the
// universe level the nearest gargantuans past the loaded sectors are fetched
// as well. An explicit region preview reads the systems in its central
// sector, without recording a discovery. One sector at a time, last in the pool's queue
// (CHARTED.queue) and only while the pool's `expanse` workers have nothing
// else, so lane 2's loads and lane 3's picks never wait behind it but for one
// build already under way.
//
// It goes on by itself as each sector lands, and as each chunk at hand is
// done, not once a second: a search over a few hundred sectors is the sum of
// their builds, and a second's wait between each would make that minutes. It
// stops once the nav map has stopped asking (no rows() for 3 × CHARTED.every
// of its clock), so nothing goes on after the map is closed.
//
// Its work off an answer goes in chunks of CHARTED.max ids, one chunk to a
// setTimeout(0), each timed (debug.settleMs), so a frame gets its turn
// between them: a full table at hand is about 17 of them. And the whole
// answer is capped at CHARTED.max rows, however many places the table holds
// in range, so the chart never draws more than it can name (Review Focus 3).
//
// createSceneChart({ places, sectors, workers = null, universe = UNIVERSE,
//   shared = true, store = null, t = () => 0, clock, giants, rim, isGone, torn }) → {
//   ready, heard(e), named(ids), rows(q), debug, dispose() }
//   places() → lane 3's scene places (resolve, missing); sectors() → lane
//   2's loaded sectors; workers: the runtime's pool (none: nothing fetched);
//   shared: false in a pocket universe, whose ids aren't the shared table's,
//   so nothing is read, recorded or shown from it (its own gargantuans still
//   show); store: the table's (runtime/local.js's universeStore()); t() →
//   the shared clock; clock() → seconds, when to ask again; isGone(row) → a
//   place gone for this visitor (a star blown, a world broken, a place the Maw
//   has torn up: ./gone.js), left out of every answer, the place still known;
//   torn(row) → seconds till a place the Maw has torn up re-forms, 0 for one it
//   hasn't (mawEats.js's until): of what's gone, those it has are the answer's
//   `torn` too, each { ...row, torn: { back } }, for the nav map's list and card
//   (chart/useCharted.js), never drawn
// heard(e): a place arrived at or docked at ({ type: 'place', what: 'arrive'
//   | 'dock', id }) is visited, and its system with it
// named(ids): the ids newly named in flight, known by name when knowable
// rows(q) → { rows, known, rim, left, previewing? } for q = { focus, range,
//   level, search, key, pool, preview? } (chart/generated.js's chartQuery; in range as
//   pick.js's offFocus has it, how far across but by the line at the system
//   level, so a place far above or below inside the chart's circle is in it;
//   pool: { focus, range }, what its pool may be asked for, q's own if none):
//   rows, at most CHARTED.max, the view's own places then the known found in
//   range (gargantuans, then the higher mark, then the newer); known, every
//   known place found, newest first; rim, at the universe level, the
//   nearest `rim` known found past the range; left, the table's ids not
//   found yet that can still be: at hand, or in a sector the pool can be
//   asked for now (none with no pool, none in a sector waiting out a failed
//   ask), so the nav map's search says "Nothing by that name" once nothing
//   more can come; previewing, whether a requested sector can still load.
//   The same key within CHARTED.every gives back the same
//   answer.
// debug: { known(), cap, pending(), asked(), ms(), settleMs(), answers(),
//   flush(), hold(on), know(ids, how) → Promise<number> }
//   ms(): the median of an answer's whole cost on the main thread, the
//   answer and the plan and the pool's ask that rows() runs after it

import { SECTOR, parseSectorKey, parseSpaceId, sectorAt, sectorCentre, sectorKey, spaceId } from '../../../lib/space/address.js';
import { UNIVERSE, gargantuanSectors, withMoons } from '../../expanse/shared/gen';
import { CHARTED, chartRow, levelsOf, markPriority, previewSector } from '../chart/generated';
import { CHART } from '../chart/projection';
import { canonicalPlace } from '../places/ids';
import { resolvePlace } from '../places/resolve';
import { KNOWN, createKnown, knowable, systemIdOf } from './known';
import { chartOf, chartPlaces, offFocus } from './pick';

const HALF_DIAGONAL = (SECTOR * Math.sqrt(3)) / 2;
const HALF_ACROSS = (SECTOR * Math.SQRT2) / 2; // (a sector's column, from above: half its square's diagonal)
const LEVELS = new Set(CHART.levels.map((l) => l.id));
const STOP = 3; // (asks of CHARTED.every without one, and the map has stopped asking)
const TIMED = 20; // (the answers and chunks a median is taken over)
const PREVIEWS = 4; // only light system rows, never their sectors
const PREVIEW_SYSTEMS = 32;
const HELD = Object.freeze({ rows: Object.freeze([]), known: Object.freeze([]), rim: Object.freeze([]), left: 0 });
const NONE = Object.freeze([]);
const len = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
const finite3 = (a) => Array.isArray(a) && a.length >= 3 && Number.isFinite(a[0]) && Number.isFinite(a[1]) && Number.isFinite(a[2]);
const disc = (d) => d != null && finite3(d.focus) && Number.isFinite(d.range) && d.range > 0;
const sound = (q) => disc(q) && LEVELS.has(q.level) && (q.pool == null || disc(q.pool));
// (what the pool may be asked for: chartQuery's pool, the view's own under CHARTED.widest and the ask made
// at it past it; an ask without one, its own range)
const poolOf = (q) => q.pool ?? q;
// (whether anything of a sector can be within range of focus, as pick.js's offFocus takes it: its middle
// across, less half its column's diagonal; at the system level its middle by the line, less half its cube's)
const reaches = (mid, { focus, range }, level) => offFocus(mid, focus, level) - (level === 'system' ? HALF_DIAGONAL : HALF_ACROSS) <= range;
const byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function previewOf(q) {
  if (q.level === 'universe') return null;
  const cube = previewSector(q.preview);
  if (!cube) return null;
  const mid = sectorCentre(...cube);
  return reaches(mid, q, q.level) ? { key: sectorKey(...cube), cube, mid } : null;
}

function median(list) {
  if (!list.length) return 0;
  const s = [...list].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
const timed = (list, ms) => {
  list.push(ms);
  if (list.length > TIMED) list.shift();
};

export function createSceneChart({ places, sectors, workers = null, universe = UNIVERSE, shared = true, store = null, t = () => 0, clock = () => performance.now() / 1000, giants = CHARTED.giants, rim = CHARTED.rim, isGone = null, torn = null }) {
  const known = shared ? createKnown({ store }) : null;
  const ready = known ? known.ready : Promise.resolve();
  const found = new Map(); // id → ChartRow: the known places found, and the gargantuans fetched
  const view = new Map(); // id → ChartRow: the view's places, least lately listed first
  const previews = new Map(); // sector key → ChartRow[]: nearby systems when browsing a region
  const failed = new Map(); // sector key → when its ask failed
  const gone = new Set(); // gargantuan ids fetched and found to be nothing
  const answerMs = [];
  const chunkMs = [];
  let answers = 0;
  let holding = false;
  let disposed = false;
  let last = null; // { q, answer, at }: the last answer worked out
  let askedAt = -Infinity; // (the map's last ask, answered or not)
  let flight = null; // the sector key asked for, till it lands
  let held = null; // { key, map, ids, giants, i }: a fetched sector, while its places are read
  let timer = null;
  let giantMemo = null; // { key, list: [[sx, sy, sz]] }: the nearest gargantuans' sectors round a focus sector

  // ── the table, grouped by sector, and the rows of the known found ──
  let tableOf = null; // known.list() the groups were made from
  let bySector = new Map(); // key → { key, cube, mid, ids }
  let rowsOf = null; // known.list() the rows were made from
  let foundAt = 0; // (found's changes)
  let rowsAt = -1;
  let knownRows = NONE; // the known places found, newest first
  let ranked = NONE; // those and the gargantuans fetched: gargantuans, then the higher mark, then the newer, then the id
  let unfound = 0; // (the table's ids not found, those no ask can find now too)
  const when = new Map(); // id → its t in the table

  const list = () => (known ? known.list() : NONE);
  const groups = () => {
    const l = list();
    if (l === tableOf) return bySector;
    tableOf = l;
    bySector = new Map();
    for (const { id } of l) {
      const p = parseSpaceId(id);
      if (!p) continue;
      let g = bySector.get(p.key);
      if (!g) {
        const cube = [p.sx, p.sy, p.sz];
        bySector.set(p.key, (g = { key: p.key, cube, mid: sectorCentre(...cube), ids: [] }));
      }
      g.ids.push(id);
    }
    return bySector;
  };
  const giantIds = () => (giantMemo ? giantMemo.list.map((c) => spaceId(c, { wonder: 3 })) : []);
  const sync = () => {
    const l = list();
    if (l === rowsOf && rowsAt === foundAt) return;
    rowsOf = l;
    when.clear();
    for (const k of l) when.set(k.id, k);
    // (a place the table let go goes from the rows; a gargantuan you don't know stays while it's among the nearest)
    const near = new Set(giantIds());
    let big = 0;
    for (const [id, row] of found) {
      const k = when.get(id);
      if (k) {
        if (row.how !== k.how) found.set(id, { ...row, how: k.how });
      } else if (!row.big || (!near.has(id) && big >= giants)) found.delete(id);
      else big++;
    }
    const mine = [];
    for (const k of l) {
      const row = found.get(k.id);
      if (row) mine.push(row);
    }
    knownRows = Object.freeze(mine);
    unfound = l.length - mine.length;
    const all = [...found.values()];
    const tOf = (r) => when.get(r.id)?.t ?? -Infinity;
    all.sort((a, b) => Number(b.big) - Number(a.big) || markPriority(b) - markPriority(a) || tOf(b) - tOf(a) || byId(a.id, b.id));
    ranked = all;
    rowsAt = foundAt;
  };
  const keep = (id, dest) => {
    const row = chartRow(dest, { chart: chartOf(dest), how: known?.how(id) ?? null });
    if (!row) return false;
    found.set(row.id, row);
    foundAt++;
    return true;
  };
  const add = (id, how) => Boolean(known?.add(id, how));

  // ── what it wants for an ask: the known not yet found, and the gargantuans ──
  const giantSectors = (focus) => {
    const c = sectorAt(...focus);
    const key = `${sectorKey(...c)}|${giants}`;
    if (giantMemo?.key !== key) giantMemo = { key, list: giants > 0 ? gargantuanSectors(universe, c, { n: giants }) : [] };
    return giantMemo.list;
  };
  const missing = (id) => places()?.missing?.(id) ?? true;
  const pooled = () => typeof workers?.request === 'function';
  const sectorOnHand = (key) => places()?.sector?.(key) ?? sectors()?.get?.(key) ?? null;
  // (a sector that may be asked for: not one whose ask failed less than CHARTED.retry ago)
  const fresh = (key, now) => !(failed.has(key) && now - failed.get(key) < CHARTED.retry);
  // the table's ids not found that can still be: at hand, or in a sector the pool can be asked for now
  function left() {
    sync();
    if (!unfound) return 0;
    const can = pooled();
    const now = clock();
    let n = 0;
    for (const g of groups().values()) {
      let k = 0;
      for (const id of g.ids) if (!found.has(id)) k++;
      if (k && (!missing(g.ids[0]) || (can && fresh(g.key, now)))) n += k;
    }
    return n;
  }
  function plan(q) {
    const hand = [];
    const want = new Map();
    const keys = new Set();
    const can = pooled();
    const now = clock();
    const by = groups();
    const pool = poolOf(q);
    const near = (mid) => reaches(mid, pool, q.level);
    // (the rim's: the nearest sectors past the pool's range holding a place you know, found or not, so it
    // never creeps on; past CHARTED.widest that is in view, where what they hold is drawn)
    let rims = null;
    if (q.level === 'universe' && rim > 0) {
      const out = [];
      for (const g of by.values()) if (!near(g.mid)) out.push(g);
      out.sort((a, b) => len(a.mid, pool.focus) - len(b.mid, pool.focus) || byId(a.key, b.key));
      rims = new Set(out.slice(0, rim).map((g) => g.key));
    }
    for (const g of by.values()) {
      let ids = null;
      for (const id of g.ids) if (!found.has(id)) (ids ??= []).push(id);
      if (!ids) continue;
      if (!missing(g.ids[0])) {
        for (const id of ids) hand.push(id);
        keys.add(g.key);
        continue;
      }
      if (!can || !fresh(g.key, now)) continue;
      const cat = near(g.mid) ? 0 : rims?.has(g.key) ? 1 : q.search ? 3 : -1;
      if (cat >= 0) want.set(g.key, { key: g.key, cube: g.cube, mid: g.mid, ids, giants: null, cat });
    }
    const preview = previewOf(q);
    const needPreview = preview && !previews.has(preview.key);
    const previewAtHand = needPreview ? sectorOnHand(preview.key) : null;
    if (previewAtHand) keys.add(preview.key);
    if (needPreview && !previewAtHand && can && fresh(preview.key, now)) {
      const existing = want.get(preview.key);
      want.set(preview.key, { ids: [], giants: null, ...existing, ...preview, cat: -1 });
    }
    if (q.level === 'universe' && can) {
      for (const c of giantSectors(pool.focus)) {
        const id = spaceId(c, { wonder: 3 });
        const key = sectorKey(...c);
        const mid = sectorCentre(...c);
        if (found.has(id) || gone.has(id) || !missing(id) || !fresh(key, now) || !near(mid)) continue;
        let g = want.get(key);
        if (!g) want.set(key, (g = { key, cube: c, mid, ids: [], giants: null, cat: 2 }));
        g.ids.push(id);
        (g.giants ??= new Set()).add(id);
        g.cat = Math.min(g.cat, 2);
      }
    }
    const order = [...want.values()];
    for (const g of order) g.d = len(g.mid, pool.focus);
    order.sort((a, b) => a.cat - b.cat || a.d - b.d || byId(a.key, b.key));
    for (const g of order) keys.add(g.key);
    return { hand, want: order, keys, preview: previewAtHand && { key: preview.key, sector: previewAtHand } };
  }

  // ── going on: one ask, and one chunk, at a time ──
  const asking = () => !disposed && !holding && last !== null && clock() - askedAt <= STOP * CHARTED.every;
  const idle = () => {
    const s = workers?.stats?.()?.expanse;
    return !s || (s.busy === 0 && s.queued === 0);
  };
  function go() {
    if (!asking()) return;
    const p = plan(last.q);
    if ((held || p.hand.length || p.preview) && timer === null) timer = setTimeout(step, 0);
    if (flight === null && held === null && p.want.length && idle()) ask(p.want[0]);
  }
  function step() {
    timer = null;
    if (!asking()) {
      if (held) flight = held = null; // (the sector let go, its places left for the next ask)
      return;
    }
    if (held) readHeld(performance.now());
    else readHand();
    go();
  }
  function readHand() {
    const t0 = performance.now();
    const { hand, preview } = plan(last.q);
    if (preview) keepPreview(preview.key, preview.sector);
    const p = places();
    if (typeof p?.resolve !== 'function') return; // (no places to read yet: nothing is let go for that)
    for (const id of hand.slice(0, CHARTED.max)) {
      const dest = p.resolve(id);
      if (dest) keep(id, dest);
      else known?.remove(id); // (no place: let go)
    }
    timed(chunkMs, performance.now() - t0);
  }
  function keepPreview(key, sector) {
    const map = new Map([[key, sector]]);
    const at = t();
    const middle = sectorCentre(...parseSectorKey(key));
    const rows = [];
    const systems = (sector.systems ?? []).map((s) => ({ id: s.id, d: len(s.at, middle) }));
    systems.sort((a, b) => a.d - b.d || byId(a.id, b.id));
    for (const { id } of systems.slice(0, PREVIEW_SYSTEMS)) {
      const row = chartRow(resolvePlace(id, { universe, t: at, sectors: map, build: false }));
      if (row) rows.push(row);
    }
    previews.set(key, rows);
    while (previews.size > PREVIEWS) previews.delete(previews.keys().next().value);
  }
  function readHeld(t0) {
    const h = held;
    const end = Math.min(h.ids.length, h.i + CHARTED.max);
    const at = t();
    for (; h.i < end; h.i++) {
      const id = h.ids[h.i];
      if (found.has(id)) continue;
      const dest = resolvePlace(id, { universe, t: at, sectors: h.map, build: false });
      if (dest) keep(id, dest);
      else if (h.giants?.has(id)) gone.add(id);
      else known?.remove(id);
    }
    timed(chunkMs, performance.now() - t0);
    if (h.i >= h.ids.length) {
      held = null; // (the sector let go)
      flight = null;
    }
  }
  function ask(g) {
    const key = g.key;
    const [sx, sy, sz] = g.cube;
    flight = key;
    let req;
    try {
      req = Promise.resolve(workers.request('expanse', { type: 'sector', key: `chart|${key}`, priority: CHARTED.queue, universe, sx, sy, sz }));
    } catch {
      req = Promise.resolve(null);
    }
    req.then(
      (answer) => landed(g, answer),
      () => landed(g, null),
    );
  }
  function landed(g, answer) {
    if (disposed || flight !== g.key) return;
    if (holding) {
      flight = null;
      return;
    }
    if (!answer?.sector) {
      failed.set(g.key, clock());
      flight = null;
      go();
      return;
    }
    const t0 = performance.now();
    // (its moons, and a system's Astra bodies, made when read: the worker sends neither, expanse/gen/job.js)
    withMoons(answer.sector);
    if (asking() && previewOf(last.q)?.key === g.key) keepPreview(g.key, answer.sector);
    if (!g.ids.length) {
      timed(chunkMs, performance.now() - t0);
      flight = null;
      go();
      return;
    }
    const sector = withMoons(answer.sector);
    held = { key: g.key, map: new Map([[g.key, sector]]), ids: g.ids, giants: g.giants, i: 0 };
    readHeld(t0); // (the first chunk in the settle, whether or not the map still asks)
    if (held && !asking()) {
      held = null;
      flight = null;
    }
    go();
  }

  // ── the answer ──
  // (what's gone left out as it's answered: a star blown is known, and shows again if it's back)
  const still = (rows) => rows.filter((r) => !isGone(r));
  // (of what's gone, what the Maw has torn up, once each, with how long till it re-forms)
  const tornOf = (lists) => {
    if (typeof torn !== 'function') return NONE;
    const out = [];
    const seen = new Set();
    for (const list of lists) {
      for (const r of list) {
        if (seen.has(r.id) || !isGone(r)) continue;
        const back = torn(r);
        if (!(back > 0)) continue;
        seen.add(r.id);
        out.push({ ...r, torn: { back: Math.round(back) } });
      }
    }
    return out;
  };
  const without = (a) => (typeof isGone === 'function' ? { ...a, rows: still(a.rows), known: still(a.known), rim: still(a.rim), torn: tornOf([a.rows, a.known, a.rim]) } : a);
  function work(q) {
    sync();
    const focus = q.focus;
    const at = t();
    const out = [];
    const listed = new Set();
    const preview = previewOf(q);
    const previewRows = preview && previews.get(preview.key);
    if (previewRows) {
      previews.delete(preview.key);
      previews.set(preview.key, previewRows);
      for (const row of previewRows) {
        if (offFocus(row.at, focus, q.level) > q.range) continue;
        listed.add(row.id);
        out.push({ ...row, how: known?.how(row.id) ?? null });
      }
    }
    for (const p of chartPlaces(sectors(), focus, at, { level: q.level, range: q.range })) {
      if (out.length >= CHARTED.max) break;
      if (listed.has(p.id)) continue;
      let row = view.get(p.id);
      if (row) view.delete(p.id);
      else {
        const dest = places()?.resolve?.(p.id) ?? null;
        row = dest ? chartRow(dest, { chart: chartOf(dest), how: null }) : null;
        if (!row) continue;
      }
      view.set(p.id, row);
      listed.add(row.id);
      out.push({ ...row, at: p.at, how: known?.how(row.id) ?? null });
    }
    while (view.size > CHARTED.keep) view.delete(view.keys().next().value);
    for (const row of ranked) {
      if (out.length >= CHARTED.max) break;
      if (listed.has(row.id) || offFocus(row.at, focus, q.level) > q.range || !levelsOf(row).includes(q.level)) continue;
      out.push(row);
    }
    let edge = NONE;
    if (q.level === 'universe' && rim > 0) {
      const past = [];
      for (const row of knownRows) if (offFocus(row.at, focus, q.level) > q.range) past.push([len(row.at, focus), row]); // (past it across, the nearest by the line)
      past.sort((a, b) => a[0] - b[0] || byId(a[1].id, b[1].id));
      edge = past.slice(0, rim).map(([, row]) => row);
    }
    const answer = { rows: out, known: knownRows, rim: edge, left: left() };
    if (preview) answer.previewing = !previewRows && Boolean(sectorOnHand(preview.key) || (pooled() && fresh(preview.key, clock())));
    return answer;
  }

  return {
    ready,
    heard(e) {
      if (!known || e?.type !== 'place' || (e.what !== 'arrive' && e.what !== 'dock')) return;
      const id = canonicalPlace(e.id);
      if (!id) return;
      add(id, 'visited');
      const sys = systemIdOf(id);
      if (sys && sys !== id) add(sys, 'visited');
    },
    named(ids) {
      if (!known) return;
      for (const raw of ids ?? []) {
        const id = canonicalPlace(raw);
        if (!id || known.how(id)) continue;
        const dest = places()?.resolve?.(id) ?? null;
        const row = dest ? chartRow(dest, { chart: chartOf(dest) }) : null;
        if (!knowable(dest, row?.chart)) continue;
        if (add(id, 'named')) keep(id, dest);
        const sys = systemIdOf(id);
        if (sys && sys !== id) add(sys, 'named');
      }
    },
    rows(q) {
      if (holding) return HELD;
      if (!sound(q)) {
        const n = left();
        return without({ rows: [], known: knownRows, rim: [], left: n });
      }
      const now = clock();
      askedAt = now;
      if (last && typeof q.key === 'string' && last.q.key === q.key && now - last.at < CHARTED.every) return last.answer;
      const t0 = performance.now();
      const answer = without(work(q));
      answers++;
      last = { q, answer, at: now };
      go();
      timed(answerMs, performance.now() - t0); // (the answer, and the plan and the ask after it: all the map's ask costs the main thread)
      return answer;
    },
    debug: {
      known: () => list(),
      cap: KNOWN.cap,
      pending() {
        if (!last || holding) return [];
        const keys = plan(last.q).keys;
        if (held && held.i < held.ids.length) keys.add(held.key);
        return [...keys].sort();
      },
      asked: () => flight,
      ms: () => median(answerMs),
      settleMs: () => median(chunkMs),
      answers: () => answers,
      flush: () => (known ? known.flush() : Promise.resolve()),
      hold(on) {
        holding = Boolean(on);
        if (!holding) return;
        clearTimeout(timer);
        timer = null;
        if (held) flight = held = null;
        last = null;
      },
      async know(ids, how = 'named') {
        await ready;
        let n = 0;
        for (const id of ids ?? []) if (add(id, how)) n++;
        return n;
      },
    },
    dispose() {
      disposed = true;
      if (flight !== null) workers?.cancel?.('expanse', `chart|${flight}`);
      flight = null;
      held = null;
      clearTimeout(timer);
      timer = null;
    },
  };
}
