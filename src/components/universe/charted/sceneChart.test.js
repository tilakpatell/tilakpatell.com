import { beforeAll, describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { createStore } from '../../../runtime/store';
import { UNIVERSE, fullSector, gargantuanSectors, sectorJob, thingRow, withMoons } from '../../expanse/shared/gen';
import { SECTOR, parseSpaceId, sectorCentre, sectorKey, spaceId } from '../../../lib/space/address';
import { resolvePlace } from '../places/resolve';
import { FURTHEST } from '../places/ids';
import { CHARTED, chartQuery } from '../chart/generated';
import { CAMERA } from '../chart/camera';
import { stageView } from '../chart/stage';
import { chartOf, chartPlaces } from './pick';
import { KNOWN } from './known';
import { createSceneChart } from './sceneChart';

const FAR = [[5, 0, -3], [6, 0, -3], [5, 0, -2], [6, 0, -2], [5, 1, -3]];
let loaded; // what lane 2 has round the ship
let answers; // sector key → what the pool sends for it: lane 2's sectorJob, run once
let far; // E:5,-3, a sector it hasn't, as the scene would hold it
beforeAll(() => {
  loaded = new Map([[1, 0, 0], [2, 0, 0], [1, 1, 0]].map(([x, y, z]) => fullSector(UNIVERSE, x, y, z)).map((s) => [s.id, s]));
  answers = new Map(FAR.map(([sx, sy, sz]) => [sectorKey(sx, sy, sz), sectorJob({ type: 'sector', key: 'test', universe: UNIVERSE, sx, sy, sz }).answer]));
  far = withMoons({ ...answers.get('E:5,-3').sector });
});
const mid = sectorCentre(1, 0, 0);
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const flush = () => new Promise((r) => setTimeout(r, 0));
const s0 = () => loaded.get('E:1,0');
// the table's own database, as Task 2's universeStore() makes it
const fresh = () => createStore({ indexedDB: new IDBFactory(), name: 'tp-universe', tables: [KNOWN.table] });
// lane 2's pool, as far as the chart needs it: a far sector as sectorJob
// sends it, a tick later; any other is null, or made on demand with `make`;
// `busy` is how many other expanse jobs it holds (lane 2's loads, a pick's fetch)
function fakePool({ fails = false, make = false, busy = () => 0 } = {}) {
  return {
    stats: () => ({ expanse: { workers: 1, busy: busy(), queued: 0 } }),
    request: vi.fn(async (name, msg) => {
      await flush();
      const key = sectorKey(msg.sx, msg.sy, msg.sz);
      if (make && !answers.has(key)) answers.set(key, sectorJob({ ...msg, universe: UNIVERSE }).answer);
      const a = answers.get(key);
      return fails || !a ? null : { key: msg.key, sector: { ...a.sector } };
    }),
    cancel: vi.fn(),
  };
}
// lane 3's scene places, as far as the chart needs them: what's at hand
// resolves, and its fetch keeps the last four sectors it fetched, as lane 3's does
function fakePlaces() {
  const fetched = new Map();
  const hand = () => new Map([...loaded, ...fetched]);
  const resolve = (id) => resolvePlace(id, { t: 0, sectors: hand(), build: false });
  return {
    resolve,
    missing: (id) => Boolean(parseSpaceId(id)) && !hand().has(parseSpaceId(id).key),
    sector: (key) => hand().get(key),
    fetch: vi.fn(async (id) => {
      const key = parseSpaceId(id)?.key;
      if (key && !hand().has(key) && answers.has(key)) fetched.set(key, withMoons({ ...answers.get(key).sector }));
      while (fetched.size > 4) fetched.delete(fetched.keys().next().value);
      return resolve(id);
    }),
  };
}
function make({ store = fresh(), shared = true, places = fakePlaces(), workers = fakePool(), giants = 0, rim = 0, isGone = null, torn = null } = {}) {
  let now = 0;
  const chart = createSceneChart({ places: () => places, sectors: () => loaded, workers, universe: UNIVERSE, shared, store, t: () => 0, clock: () => now, giants, rim, isGone, torn });
  return { chart, places, workers, store, later: (s) => (now += s) };
}
const ask = (focus, level, range, search = false) => ({ focus, level, range, search, key: `${level}|${focus}|${range}${search ? '|search' : ''}` });
// asks once, then lets the pool answer and the chart go on by itself, the
// clock standing still, till nothing's waiting (a later read moves the clock
// on by CHARTED.every for a fresh answer)
async function settle(chart, q) {
  chart.rows(q);
  for (let i = 0; i < 400 && (chart.debug.asked() || chart.debug.pending().length); i++) await flush();
}

describe('the scene’s chart', () => {
  it('remembers where you arrive and its system, out among the generated places only', async () => {
    const { chart, store, later } = make();
    await chart.ready;
    const sys = s0().systems[0];
    chart.heard({ type: 'place', what: 'arrive', id: sys.planets[0].id, name: sys.planets[0].name });
    for (const e of [{ type: 'place', what: 'leave', id: s0().systems[1].id }, { type: 'place', what: 'arrive', id: 'marvel' }, { type: 'jumped', id: s0().systems[2].id }]) chart.heard(e);
    expect(chart.debug.known().map((k) => [k.id, k.how]).sort()).toEqual([[sys.id, 'visited'], [sys.planets[0].id, 'visited']].sort());
    await chart.debug.flush();
    expect((await store.list(KNOWN.table)).map(([k]) => k).sort()).toEqual([sys.id, sys.planets[0].id].sort());
    later(CHARTED.every);
    expect(chart.rows(ask(sys.at, 'neighbourhood', 50000)).rows.find((r) => r.id === sys.id).how).toBe('visited');
  });
  it('remembers a station’s system when you arrive at the station', async () => {
    const { chart } = make();
    await chart.ready;
    const st = s0().stations[0];
    chart.heard({ type: 'place', what: 'arrive', id: st.id, name: st.name });
    expect(chart.debug.known().map((k) => [k.id, k.how]).sort()).toEqual([[st.id, 'visited'], [st.system, 'visited']].sort());
  });
  // (a dock with no arrival before it: lane 3 says arrive only when the ship was going nowhere or there)
  it('remembers a station you dock at, and its system, as visited too', async () => {
    const { chart } = make();
    await chart.ready;
    const st = s0().stations[1];
    chart.heard({ type: 'place', what: 'dock', id: st.id, name: st.name, open: false });
    expect(chart.debug.known().map((k) => [k.id, k.how]).sort()).toEqual([[st.id, 'visited'], [st.system, 'visited']].sort());
  });
  it('knows a name it showed you when it’s worth knowing, and not a passing rock', async () => {
    const { chart } = make();
    await chart.ready;
    const s = s0();
    // (lattice things by the chart they're drawn with: a rock's under KNOWN.least, a rogue planet's at it)
    const ranked = (keep) => {
      for (let i = 0; i < s.things.count; i++) {
        const r = thingRow(s, i);
        if (keep(chartOf({ place: 'thing', sub: r.kind })?.priority ?? 20)) return r;
      }
      return null;
    };
    const rock = ranked((p) => p < KNOWN.least);
    const notable = ranked((p) => p >= KNOWN.least);
    expect([Boolean(rock), Boolean(notable)]).toEqual([true, true]);
    chart.named([s.systems[3].id, rock.id, notable.id]);
    expect(chart.debug.known().map((k) => k.id).sort()).toEqual([s.systems[3].id, notable.id].sort());
    expect(await chart.debug.know([s.systems[5].id, 'marvel'])).toBe(1); // (the checks' way to fill the table)
  });
  it('lists a view’s places through the scene’s own resolver, systems as stars', () => {
    const { chart } = make();
    const { rows } = chart.rows(ask(mid, 'neighbourhood', 200000));
    expect(rows.map((r) => r.id)).toEqual(chartPlaces(loaded, mid, 0, { level: 'neighbourhood', range: 200000 }).map((r) => r.id));
    for (const r of rows) expect(r.name, r.id).toBe(resolvePlace(r.id, { t: 0, sectors: loaded, build: false }).name);
    expect(rows.filter((r) => r.place === 'system').every((r) => r.chart.shape === 'star')).toBe(true);
    chart.debug.hold(true); // (a check's way to see the chart without them, in the same run)
    expect(chart.rows(ask(mid, 'neighbourhood', 150000))).toEqual({ rows: [], known: [], rim: [], left: 0 });
    chart.debug.hold(false);
    expect(chart.rows(ask(mid, 'neighbourhood', 150000)).rows.length).toBeGreaterThan(0);
  });
  it('leaves out what’s gone for this visitor, and shows it again once it’s back', () => {
    const out = new Set();
    const { chart, later } = make({ isGone: (row) => out.has(parseSpaceId(row.id).system) });
    const q = ask(mid, 'neighbourhood', 200000);
    const all = chart.rows(q).rows;
    const sys = all.find((r) => r.place === 'system');
    const system = parseSpaceId(sys.id).system;
    out.add(system);
    later(CHARTED.every);
    const left = chart.rows(q).rows;
    // (the system and every world and moon in it, and nothing else)
    expect(left.map((r) => r.id)).toEqual(all.filter((r) => parseSpaceId(r.id).system !== system).map((r) => r.id));
    expect(left.length).toBeLessThan(all.length);
    out.clear();
    later(CHARTED.every);
    expect(chart.rows(q).rows.map((r) => r.id)).toEqual(all.map((r) => r.id));
  });

  it('keeps what the Maw has torn up apart, with how long till it re-forms, and draws none of it', () => {
    const out = new Set();
    const isGone = (row) => out.has(parseSpaceId(row.id).system);
    const { chart, later } = make({ isGone, torn: (row) => (isGone(row) ? 3600.4 : 0) });
    const q = ask(mid, 'neighbourhood', 200000);
    const all = chart.rows(q).rows;
    expect(chart.rows(q).torn).toEqual([]);
    const sys = all.find((r) => r.place === 'system');
    out.add(parseSpaceId(sys.id).system);
    later(CHARTED.every);
    const a = chart.rows(q);
    expect(a.rows.some((r) => r.id === sys.id)).toBe(false);
    const torn = a.torn.find((r) => r.id === sys.id);
    expect(torn).toMatchObject({ id: sys.id, name: sys.name, torn: { back: 3600 } });
    expect(new Set(a.torn.map((r) => r.id)).size).toBe(a.torn.length);
  });

  it('previews a remote region’s central systems once without recording a discovery', async () => {
    const { chart, places, workers, store, later } = make();
    await chart.ready;
    const focus = sectorCentre(5, 0, -3);
    const base = ask(focus, 'neighbourhood', SECTOR);
    const q = { ...base, preview: far.id, key: `${base.key}|preview:${far.id}` };
    expect(chart.rows(base).rows).toEqual([]);
    expect(workers.request).not.toHaveBeenCalled();
    expect(chart.rows(q)).toMatchObject({ rows: [], previewing: true });
    await settle(chart, q);
    later(CHARTED.every);
    const result = chart.rows(q);
    expect(result.previewing).toBe(false);
    const near = [...far.systems].sort((a, b) => len(a.at, focus) - len(b.at, focus)).slice(0, 32);
    expect(result.rows.map((r) => [r.id, r.name, r.how])).toEqual(near.map((s) => [s.id, s.name, null]));
    expect(result.known).toEqual([]);
    expect(chart.debug.known()).toEqual([]);
    expect(await store.list(KNOWN.table)).toEqual([]);
    expect(workers.request).toHaveBeenCalledExactlyOnceWith('expanse', expect.objectContaining({ key: `chart|${far.id}`, priority: CHARTED.queue }));
    expect(places.fetch).not.toHaveBeenCalled();
    expect(chart.rows(base).rows).toEqual([]);
    chart.rows(q);
    expect(workers.request).toHaveBeenCalledTimes(1);
  });
  it('shares a preview fetch with an already known system in the same sector', async () => {
    const store = fresh();
    const focus = sectorCentre(5, 0, -3);
    const id = [...far.systems].sort((a, b) => len(a.at, focus) - len(b.at, focus))[0].id;
    await store.set(KNOWN.table, id, { how: 'visited', t: 1 });
    const { chart, workers, later } = make({ store });
    await chart.ready;
    const q = { ...ask(focus, 'neighbourhood', SECTOR), preview: far.id };
    await settle(chart, q);
    later(CHARTED.every);
    const got = chart.rows(q);
    expect(got.rows.filter((r) => r.id === id)).toMatchObject([{ id, how: 'visited' }]);
    expect(got.known.map((r) => r.id)).toEqual([id]);
    expect(workers.request).toHaveBeenCalledTimes(1);
  });
  it('reuses the sector already fetched by a destination selection', async () => {
    const { chart, places, workers, later } = make();
    await chart.ready;
    await places.fetch(far.systems[0].id);
    const focus = sectorCentre(5, 0, -3);
    const q = { ...ask(focus, 'neighbourhood', SECTOR), preview: far.id };
    await settle(chart, q);
    later(CHARTED.every);
    const got = chart.rows(q);
    expect(got.previewing).toBe(false);
    expect(got.rows.map((r) => r.id)).toEqual([...far.systems].sort((a, b) => len(a.at, focus) - len(b.at, focus)).slice(0, 32).map((s) => s.id));
    expect(workers.request).not.toHaveBeenCalled();
  });
  it('requests no preview while the region is outside the view or at universe scale', async () => {
    const { chart, workers } = make();
    await chart.ready;
    const at = sectorCentre(5, 0, -3);
    for (const base of [ask(mid, 'neighbourhood', SECTOR), ask(at, 'universe', 3e6), ask(at, 'neighbourhood', SECTOR)]) {
      const preview = base.focus === at && base.level === 'neighbourhood' ? 'E:99999999999999999,0' : far.id;
      expect(chart.rows({ ...base, preview }).previewing).toBeUndefined();
    }
    expect(workers.request).not.toHaveBeenCalled();
  });
  it('does not submit an out-of-bounds sector preview even if the chart is centred on it', async () => {
    const { chart, workers } = make();
    await chart.ready;
    const cube = [FURTHEST + 1, 0, 0];
    const q = { ...ask(sectorCentre(...cube), 'neighbourhood', SECTOR), preview: sectorKey(...cube) };
    expect(chart.rows(q).previewing).toBeUndefined();
    expect(workers.request).not.toHaveBeenCalled();
  });
  it('keeps only the last four browsed regions in the preview cache', async () => {
    const workers = fakePool({ make: true });
    const { chart, later } = make({ workers });
    await chart.ready;
    const queries = [...FAR.filter(([, y]) => y === 0), [7, 0, -3]].map((cube) => ({
      ...ask(sectorCentre(...cube), 'neighbourhood', SECTOR),
      preview: sectorKey(...cube),
    }));
    for (const q of queries) {
      await settle(chart, q);
      later(CHARTED.every);
    }
    expect(workers.request).toHaveBeenCalledTimes(5);
    expect(chart.rows(queries[1]).previewing).toBe(false);
    expect(chart.rows(queries[0]).previewing).toBe(true);
    await settle(chart, queries[0]);
    expect(workers.request).toHaveBeenCalledTimes(6);
    expect(chart.debug.known()).toEqual([]);
  });
  it('answers the same view from what it had for a second, and after that resolves nothing again', () => {
    const places = fakePlaces();
    places.resolve = vi.fn(places.resolve);
    const { chart, later } = make({ places });
    const a = chart.rows(ask(mid, 'neighbourhood', 200000));
    expect(chart.rows(ask(mid, 'neighbourhood', 200000))).toBe(a);
    const resolved = places.resolve.mock.calls.length;
    later(CHARTED.every);
    const b = chart.rows(ask(mid, 'neighbourhood', 200000));
    expect(b).not.toBe(a);
    expect(b.rows.map((r) => r.id)).toEqual(a.rows.map((r) => r.id));
    expect(places.resolve.mock.calls.length).toBe(resolved);
  });
  it('finds known places in range a sector at a time by its own asks, and lets go of one that isn’t there', async () => {
    const store = fresh();
    const [a, b] = far.systems;
    const none = `E:5,-3:${far.systems.length}`;
    for (const [id, t] of [[a.id, 1], [b.id, 2], [none, 3]]) await store.set(KNOWN.table, id, { how: 'visited', t });
    const { chart, places, workers, later } = make({ store });
    await chart.ready;
    const there = ask(sectorCentre(5, 0, -3), 'universe', 300000);
    expect(chart.rows(there)).toMatchObject({ rows: [], left: 3 });
    expect(workers.request).toHaveBeenCalledTimes(1);
    expect(workers.request.mock.calls[0]).toEqual(['expanse', expect.objectContaining({ type: 'sector', key: 'chart|E:5,-3', priority: CHARTED.queue, sx: 5, sy: 0, sz: -3 })]);
    await workers.request.mock.results[0].value;
    await flush();
    later(CHARTED.every);
    const got = chart.rows(there);
    expect(got.rows.map((r) => [r.id, r.name]).sort()).toEqual([[a.id, a.name], [b.id, b.name]].sort());
    expect(got.known.map((r) => r.id).sort()).toEqual([a.id, b.id].sort());
    expect(got.left).toBe(0);
    expect(chart.debug.known().some((k) => k.id === none)).toBe(false);
    expect(workers.request).toHaveBeenCalledTimes(1);
    expect(places.fetch).not.toHaveBeenCalled();
  });
  it('never fetches a known place whose sector is out of the view’s range', async () => {
    const store = fresh();
    await store.set(KNOWN.table, far.systems[0].id, { how: 'named', t: 1 });
    const { chart, workers, later } = make({ store });
    await chart.ready;
    chart.rows(ask(mid, 'neighbourhood', 200000));
    expect(workers.request).not.toHaveBeenCalled();
    later(CHARTED.every);
    chart.rows(ask(mid, 'universe', 3e6));
    expect(workers.request).toHaveBeenCalledTimes(1);
  });
  it('pulled out to the camera’s reach, fetches what the widest view it was built for holds and no more', async () => {
    const store = fresh();
    const near = spaceId([21, 0, 0], 0); // (20 sectors from the focus: inside the widest ask's 3,750,000)
    const out = spaceId([41, 0, 0], 0); // (40 sectors: past it, though well inside a view 48,000,000 across)
    await store.set(KNOWN.table, near, { how: 'visited', t: 1 });
    await store.set(KNOWN.table, out, { how: 'visited', t: 2 });
    const { chart } = make({ store, workers: fakePool({ busy: () => 1 }) });
    await chart.ready;
    for (const range of [3e6, CAMERA.reach]) {
      const q = chartQuery(stageView({ focus: mid, range }));
      chart.rows(q);
      expect(chart.debug.pending(), `${range}`).toEqual(['E:21,0']);
    }
  });
  // (what it has found is drawn where it is however far the chart pulls out: the cap is on what the pool is
  // asked for, and a place found by a search or an ask before costs the pool nothing to draw)
  it('pulled out to the camera’s reach, draws a place you know it has found far off, asking the pool nothing for it', async () => {
    const store = fresh();
    const key = sectorKey(84, 0, 0); // (about 10,000,000 from the focus: past the widest ask's 3,750,000)
    if (!answers.has(key)) answers.set(key, sectorJob({ type: 'sector', key: 'test', universe: UNIVERSE, sx: 84, sy: 0, sz: 0 }).answer);
    const [s] = answers.get(key).sector.systems;
    await store.set(KNOWN.table, s.id, { how: 'visited', t: 1 });
    const { chart, workers, later } = make({ store, rim: CHARTED.rim });
    await chart.ready;
    await settle(chart, chartQuery(stageView({ focus: mid, range: 3e6 }), { search: true })); // (found by a search)
    expect(workers.request).toHaveBeenCalledTimes(1);
    later(CHARTED.every);
    const got = chart.rows(chartQuery(stageView({ focus: mid, range: CAMERA.reach })));
    expect(got.known.map((r) => r.id)).toEqual([s.id]);
    expect(got.rows.map((r) => r.id)).toContain(s.id);
    expect(got.rim).toEqual([]); // (in the view: drawn where it is, not held at the edge)
    expect(workers.request).toHaveBeenCalledTimes(1);
    expect(chart.debug.pending()).toEqual([]);
  });
  // (spec F: search covers every visited and named place, not only those a view has reached)
  it('finds a known place outside the range by name once a searching ask settles, and draws it only in range', async () => {
    const store = fresh();
    const [a] = far.systems; // (E:5,-3, about 600,000 off: past the open view's reach)
    await store.set(KNOWN.table, a.id, { how: 'visited', t: 1 });
    const { chart, workers, later } = make({ store });
    await chart.ready;
    expect(chart.rows(ask(mid, 'neighbourhood', 150000)).left).toBe(1);
    expect(workers.request).not.toHaveBeenCalled();
    later(CHARTED.every);
    const q = ask(mid, 'neighbourhood', 150000, true);
    await settle(chart, q);
    expect(workers.request).toHaveBeenCalledTimes(1);
    later(CHARTED.every);
    const got = chart.rows(q);
    expect(got.known.map((r) => [r.id, r.name])).toEqual([[a.id, a.name]]);
    expect(got.left).toBe(0);
    expect(got.rows.some((r) => r.id === a.id)).toBe(false);
  });
  // (finding 3: a search's fetches come one after another, not once a second;
  // the clock never moves here, so no second answer is worked out)
  it('goes on by itself while the map asks: a search’s sectors one after another, and every place at hand', async () => {
    const store = fresh();
    const far2 = ['E:5,-3', 'E:6,-3'].map((k) => answers.get(k).sector.systems[0]);
    const hand = s0().systems.slice(0, CHARTED.max + 5); // (two chunks at hand)
    for (const [i, x] of [...far2, ...hand].entries()) await store.set(KNOWN.table, x.id, { how: 'named', t: i + 1 });
    const { chart, workers } = make({ store });
    await chart.ready;
    const q = ask(mid, 'neighbourhood', 150000, true);
    await settle(chart, q);
    expect(chart.debug.answers()).toBe(1);
    expect(workers.request.mock.calls.map(([, m]) => m.key)).toEqual(['chart|E:5,-3', 'chart|E:6,-3']);
    expect(chart.debug.pending()).toEqual([]);
    const { known, left } = chart.rows({ ...q, key: 'again' }); // (another key: a fresh answer, the clock still standing)
    expect(left).toBe(0);
    expect(known.map((r) => r.id).sort()).toEqual([...far2, ...hand].map((x) => x.id).sort());
  });
  it('stops going on once the map stops asking', async () => {
    const store = fresh();
    for (const [i, k] of ['E:5,-3', 'E:6,-3'].entries()) await store.set(KNOWN.table, answers.get(k).sector.systems[0].id, { how: 'named', t: i + 1 });
    const { chart, workers, later } = make({ store });
    await chart.ready;
    chart.rows(ask(mid, 'neighbourhood', 150000, true));
    later(3 * CHARTED.every + 0.1); // (the map closed while the first was in flight)
    for (let i = 0; i < 10; i++) await flush();
    expect(workers.request).toHaveBeenCalledTimes(1);
    expect(chart.debug.pending()).toEqual(['E:6,-3']);
  });
  it('asks only while the pool has nothing else to do, and last in its queue', async () => {
    const store = fresh();
    await store.set(KNOWN.table, far.systems[0].id, { how: 'named', t: 1 });
    let others = 1;
    const workers = fakePool({ busy: () => others });
    const { chart, later } = make({ store, workers });
    await chart.ready;
    const q = ask(mid, 'universe', 3e6);
    chart.rows(q);
    expect(workers.request).not.toHaveBeenCalled();
    expect(chart.debug.pending()).toEqual(['E:5,-3']);
    others = 0;
    later(CHARTED.every);
    chart.rows(q);
    expect(workers.request).toHaveBeenCalledTimes(1);
    expect(workers.request.mock.calls[0][1].priority).toBe(Infinity);
  });
  it('waits on one ask at a time, goes on to the next as one settles, and asks again for a failed sector only later', async () => {
    const store = fresh();
    await store.set(KNOWN.table, 'E:5,-3:0', { how: 'named', t: 1 });
    await store.set(KNOWN.table, 'E:-4,2:0', { how: 'named', t: 2 });
    const { chart, workers, later } = make({ store, workers: fakePool({ fails: true }) });
    await chart.ready;
    const q = ask(mid, 'universe', 3e6);
    chart.rows(q);
    chart.rows({ ...q, key: 'another' });
    expect(workers.request).toHaveBeenCalledTimes(1);
    await workers.request.mock.results[0].value;
    await flush();
    expect(workers.request).toHaveBeenCalledTimes(2); // (the next sector at once, with no new ask of the chart)
    await workers.request.mock.results[1].value;
    await flush();
    later(CHARTED.every);
    chart.rows(q);
    expect(workers.request).toHaveBeenCalledTimes(2);
    expect(chart.debug.known().map((k) => k.id).sort()).toEqual(['E:-4,2:0', 'E:5,-3:0']);
    later(CHARTED.retry);
    chart.rows(q);
    expect(workers.request).toHaveBeenCalledTimes(3);
  });
  it('asks nothing with no pool, and takes a pool that throws as an ask that failed', async () => {
    const store = fresh();
    await store.set(KNOWN.table, 'E:5,-3:0', { how: 'named', t: 1 });
    const bare = make({ store, workers: null });
    await bare.chart.ready;
    const got = bare.chart.rows(ask(mid, 'universe', 3e6));
    expect(got.rows.filter((r) => !r.big)).toEqual([]); // (a real gargantuan of the three at hand may show: lane 4a has one in every 3 × 3 × 3)
    expect([got.left, bare.chart.debug.asked()]).toEqual([0, null]); // (nothing can be found with no pool: nothing is left to look for)
    const workers = { request: vi.fn(() => Promise.reject(new Error('no worker defined for expanse'))), cancel: vi.fn() };
    const { chart, later } = make({ store, workers });
    await chart.ready;
    chart.rows(ask(mid, 'universe', 3e6));
    await flush();
    later(CHARTED.every);
    chart.rows(ask(mid, 'universe', 3e6));
    expect(workers.request).toHaveBeenCalledTimes(1);
    expect(chart.debug.pending()).toEqual([]);
  });
  // (the list says it's still looking while `left` is over 0, and "Nothing by that name" only once it isn't:
  // a place no ask can find now is no place it's looking for)
  it('leaves out of what it’s still looking for the places it can’t fetch now: with no pool, or a sector waiting out a failure', async () => {
    const store = fresh();
    await store.set(KNOWN.table, 'E:5,-3:0', { how: 'named', t: 1 });
    const q = ask(mid, 'neighbourhood', 150000, true);
    const bare = make({ store, workers: null });
    await bare.chart.ready;
    expect(bare.chart.rows(q).left).toBe(0);
    const { chart, workers, later } = make({ store, workers: fakePool({ fails: true }) });
    await chart.ready;
    expect(chart.rows(q).left).toBe(1); // (asked for)
    await workers.request.mock.results[0].value;
    await flush();
    later(CHARTED.every);
    expect(chart.rows(q).left).toBe(0); // (the ask failed: none till it's asked again)
    later(CHARTED.retry);
    expect(chart.rows(q).left).toBe(1); // (asked again)
    expect(workers.request).toHaveBeenCalledTimes(2);
  });
  // (a place at hand is read in the chart's own chunks, pool or no pool: till its chunk comes, the search is still looking)
  it('still looks for a place at hand till it’s read: with no pool, or in a sector whose ask failed that a pick has fetched since', async () => {
    const q = ask(mid, 'neighbourhood', 150000, true);
    const here = s0().systems[0];
    const store = fresh();
    await store.set(KNOWN.table, here.id, { how: 'named', t: 1 });
    const bare = make({ store, workers: null });
    await bare.chart.ready;
    expect(bare.places.missing(here.id)).toBe(false);
    expect(bare.chart.rows(q).left).toBe(1); // (at hand, its chunk not come yet)
    await flush();
    bare.later(CHARTED.every);
    const read = bare.chart.rows(q);
    expect([read.left, read.known.map((r) => r.id)]).toEqual([0, [here.id]]);

    const there = far.systems[0];
    const store2 = fresh();
    await store2.set(KNOWN.table, there.id, { how: 'named', t: 1 });
    const { chart, places, workers, later } = make({ store: store2, workers: fakePool({ fails: true }) });
    await chart.ready;
    chart.rows(q);
    await workers.request.mock.results[0].value;
    await flush();
    later(CHARTED.every);
    expect(chart.rows(q).left).toBe(0); // (the ask failed)
    await places.fetch(there.id); // (a pick's fetch: lane 3's, not the chart's)
    later(CHARTED.every);
    expect(chart.rows(q).left).toBe(1); // (at hand now, though its sector is still waiting out the failure)
    await flush();
    later(CHARTED.every);
    const got = chart.rows(q);
    expect([got.left, got.known.map((r) => r.id)]).toEqual([0, [there.id]]);
    expect(workers.request).toHaveBeenCalledTimes(1);
  });
  // (debug.ms is what an answer costs the page: rows() works it out, then plans the work off it and asks the
  // pool, in the same call on the main thread; the plan's look-ups are timed here on a clock of the test's own)
  it('times the whole of the map’s ask, the plan after the answer too', async () => {
    const store = fresh();
    await store.set(KNOWN.table, far.systems[0].id, { how: 'named', t: 1 });
    const places = fakePlaces();
    const missing = places.missing;
    let ms = 0;
    places.missing = (id) => {
      ms += 5; // (a look-up of 5 ms)
      return missing(id);
    };
    const { chart } = make({ store, places });
    await chart.ready;
    const now = vi.spyOn(performance, 'now').mockImplementation(() => ms);
    try {
      chart.rows(ask(mid, 'universe', 3e6));
      expect(ms).toBeGreaterThan(0);
      expect(chart.debug.ms()).toBe(ms);
    } finally {
      now.mockRestore();
    }
  });
  it('never pushes a picked place’s sector out of lane 3’s fetched four', async () => {
    const store = fresh();
    const others = FAR.slice(1).map((s) => sectorKey(...s)); // (four far sectors of known places)
    let t = 0;
    for (const k of others) for (const s of answers.get(k).sector.systems.slice(0, 2)) await store.set(KNOWN.table, s.id, { how: 'visited', t: ++t });
    const { chart, places, workers } = make({ store });
    await chart.ready;
    const pick = far.systems[0].id; // (picked from a link or the search: the nav map's lookup fetched it through lane 3)
    expect((await places.fetch(pick))?.id).toBe(pick);
    await settle(chart, ask(sectorCentre(5, 0, -3), 'universe', 3e6));
    expect(workers.request).toHaveBeenCalledTimes(others.length);
    expect(places.fetch).toHaveBeenCalledTimes(1);
    expect(places.resolve(pick)?.id).toBe(pick);
    expect(chart.debug.known()).toHaveLength(others.length * 2);
  });
  it('caps its whole answer with a full table in range: gargantuans first, then the newest', async () => {
    const store = createStore({ indexedDB: undefined, name: 'tp-universe', tables: [KNOWN.table] }); // (memory: the cap is the point here, not IndexedDB)
    const systems = [...[...loaded.values()].flatMap((s) => s.systems), ...[...answers.values()].flatMap((a) => a.sector.systems)].slice(0, KNOWN.cap);
    expect(systems).toHaveLength(KNOWN.cap);
    for (const [i, s] of systems.entries()) await store.set(KNOWN.table, s.id, { how: 'visited', t: i });
    const { chart, later } = make({ store });
    await chart.ready;
    const q = ask(mid, 'universe', 3.75e6);
    await settle(chart, q);
    later(CHARTED.every);
    const { rows, known, left } = chart.rows(q);
    expect(known).toHaveLength(KNOWN.cap);
    expect(left).toBe(0);
    expect(rows).toHaveLength(CHARTED.max);
    const big = rows.filter((r) => r.big);
    expect(rows.slice(0, big.length)).toEqual(big);
    expect(rows.filter((r) => !r.big).map((r) => r.id).sort()).toEqual(systems.slice(-(CHARTED.max - big.length)).map((s) => s.id).sort());
  });
  it('shows the nearest gargantuans past the sectors at hand, at the universe level only, and never records them', async () => {
    const workers = fakePool({ make: true });
    const { chart, later } = make({ workers, giants: 2 });
    await chart.ready;
    chart.rows(ask(mid, 'neighbourhood', 200000));
    expect(workers.request).not.toHaveBeenCalled();
    later(CHARTED.every);
    const q = ask(mid, 'universe', 3e6);
    await settle(chart, q);
    later(CHARTED.every);
    const want = gargantuanSectors(UNIVERSE, [1, 0, 0], { n: 2 }).filter((s) => !loaded.has(sectorKey(...s))).map((s) => spaceId(s, { wonder: 3 }));
    const { rows, known } = chart.rows(q);
    for (const id of want) expect(rows.find((r) => r.id === id), id).toMatchObject({ big: true });
    expect(known).toEqual([]);
    expect(chart.debug.known()).toEqual([]);
  });
  // (done item 7, "out to everything you know": past the widest range, the nearest you know go to the rim)
  it('at the universe level, finds the nearest places you know past the range for the rim, and no further', async () => {
    const store = fresh();
    const firsts = FAR.map((s) => answers.get(sectorKey(...s)).sector.systems[0]);
    for (const [i, x] of firsts.entries()) await store.set(KNOWN.table, x.id, { how: 'visited', t: i + 1 });
    const { chart, workers, later } = make({ store, rim: 2 });
    await chart.ready;
    const q = ask(mid, 'universe', 200000); // (every one of them past it)
    await settle(chart, q);
    expect(workers.request.mock.calls.map(([, m]) => m.key)).toEqual(['chart|E:5,-2', 'chart|E:5,-3']); // (the two nearest sectors holding one)
    later(CHARTED.every);
    const { rim, known } = chart.rows(q);
    expect(known).toHaveLength(2);
    expect(rim.map((r) => r.id)).toEqual([...known].sort((a, b) => len(a.at, mid) - len(b.at, mid)).map((r) => r.id));
    for (const r of rim) expect(len(r.at, mid), r.id).toBeGreaterThan(200000);
    later(CHARTED.every);
    expect(chart.rows(ask(mid, 'neighbourhood', 200000)).rim).toEqual([]);
  });
  // (the chart's circle is how far across: a height never takes a place off it. So a place you know far
  // above the focus, inside the range across, is among the view's rows on its stem, not pinned past the rim)
  it('lists a place you know far above inside the range across, and pins it to the rim only past it across', async () => {
    const store = fresh();
    const s = answers.get('E:5,-3,1').sector.systems.reduce((a, b) => (Math.abs(b.at[1]) > Math.abs(a.at[1]) ? b : a));
    await store.set(KNOWN.table, s.id, { how: 'visited', t: 1 });
    const across = Math.hypot(s.at[0] - mid[0], s.at[2] - mid[2]);
    const range = (across + len(s.at, mid)) / 2; // (inside it across, past it by the line)
    const { chart, workers, later } = make({ store, rim: 1 });
    await chart.ready;
    const q = ask(mid, 'universe', range);
    await settle(chart, q);
    expect(workers.request).toHaveBeenCalledTimes(1);
    later(CHARTED.every);
    const got = chart.rows(q);
    expect(got.known.map((r) => r.id)).toEqual([s.id]);
    expect(got.rows.map((r) => r.id)).toContain(s.id);
    expect(got.rim).toEqual([]);
    later(CHARTED.every);
    const past = chart.rows(ask(mid, 'universe', across * 0.99));
    expect(past.rows.map((r) => r.id)).not.toContain(s.id);
    expect(past.rim.map((r) => r.id)).toEqual([s.id]);
  });
  // (and its sectors are fetched by the same circle: one whose column holds the focus is the view's to
  // fetch, with no rim or search to ask for it, however far off its cube is by the line)
  it('fetches for the view the sector of a place you know straight over the focus, its cube far past the range', async () => {
    const store = fresh();
    const [s] = answers.get('E:5,-3,1').sector.systems;
    await store.set(KNOWN.table, s.id, { how: 'visited', t: 1 });
    const focus = [s.at[0], s.at[1] - 300000, s.at[2]];
    const range = 150000;
    expect(len(sectorCentre(5, 1, -3), focus) - (SECTOR * Math.sqrt(3)) / 2).toBeGreaterThan(range); // (its cube, by the line, out of range)
    const { chart, workers, later } = make({ store, rim: 0 });
    await chart.ready;
    const q = ask(focus, 'neighbourhood', range);
    await settle(chart, q);
    expect(workers.request.mock.calls.map(([, m]) => m.key)).toEqual(['chart|E:5,-3,1']);
    later(CHARTED.every);
    const got = chart.rows(q);
    expect(got.rows.map((r) => r.id)).toEqual([s.id]);
    expect(got.known.map((r) => r.id)).toEqual([s.id]);
  });
  it('keeps no known places in a pocket universe', async () => {
    const store = fresh();
    await store.set(KNOWN.table, 'E:1,0:0', { how: 'visited', t: 1 });
    const { chart } = make({ store, shared: false });
    await chart.ready;
    chart.heard({ type: 'place', what: 'arrive', id: s0().systems[2].id });
    chart.named([s0().systems[1].id]);
    expect(chart.debug.known()).toEqual([]);
    expect((await store.list(KNOWN.table)).map(([k]) => k)).toEqual(['E:1,0:0']);
    expect(chart.rows(ask(mid, 'neighbourhood', 200000)).known).toEqual([]);
  });
});
