// What a scan pulse reaches and what it pays: every system (with its planets
// and its station), and every thing in the loaded sectors' lists, within the
// scanner's reach of the ship (Infinity: the whole sector the ship is in). The
// first scan of each pays into the record's data bank (record.js), by what it
// is, how far from the Core and how rich the region (values.js); a sector
// whose systems are all scanned is Surveyed, once. Pure: the sectors come in
// as the expanse made them, the clock and the area too.
//
// GARGANTUAN_KINDS: the extras kinds a scan reads as a gargantuan
// sweep({ sectors, at, reach, t, record, rowAt, areaOf, left }) → { systems,
//   things, surveyed, paid, survey, ore, stations }: how many of each the pulse scanned for the first
//   time, the data it paid and the local sector’s progress and next contact; ore: the asteroid and
//   ice fields in reach with ore left (`left(id)`, the market's: true unless mined out), each with
//   its grade (market/yields.js's gradeOf: null for an ice field), the rich first (among them a field
//   before a lone rock), then the nearest, ORE_SHOWN at most; and the lattice's lone rocks and ice shards with ore left among them.
//   Fields are found across the whole reach; a lone rock or shard among the LONE_NEAREST nearest of
//   them, walked ungraded and only those graded (at Mk III and up the reach is the whole sector, some
//   5,800 of them: grading every one cost 2.3 ms a pulse). Each { id, name, grade, kind, at }: kind
//   the thing's ('field', 'icefield', 'rock', 'ice'), an ice shard's and an ice field's grade null
//   stations: the generated stations of the systems in reach, scanned before or not, each { id, label,
//   sector } (the market's to know as charted: market/store.js's see). A rich lone rock with ore left the
//   pulse graded is marked in the record (record.js's markRock: never paid), for the nav map across visits
// slotIndex(things) → Int32Array: a sector's lattice slot → its index in the ThingSet, or −1 (made once a set)
// oreName(ore) → how the readout names it: its name, “· rich” for a rich one (never “· lean”), “· ice” for
//   a lone ice shard
// LONE_NEAREST: the lone rocks and shards nearest the ship a pulse grades

import { SECTOR, parseSectorKey, sectorAt, spaceId } from '../../../lib/space/address.js';
import { THING_CELLS, THING_KINDS, thingRow } from '../../expanse/shared/gen';
import { gradeOf } from '../market/yields';
import { THINGS } from '../words';
import { SURVEYED, worthOf } from './values';

export const ORE_SHOWN = 4;
export const LONE_NEAREST = 64;
const FIELDS = new Set(['field', 'icefield']);
const LONE = new Set(['rock', 'ice']);
export const oreName = (f) => `${f.name}${f.grade === 'rich' ? THINGS.graded('rich') : ''}${f.kind === 'ice' ? ' · ice' : ''}`;
const richFirst = (f) => (f.grade === 'rich' ? 0 : 1);
// (among the rich, a field before a lone rock: a field gives five presses a visit, a lone rock two)
const fieldFirst = (f) => (f.grade === 'rich' && LONE.has(f.kind) ? 1 : 0);
export const GARGANTUAN_KINDS = new Set(['hole', 'arc', 'hulk', 'giant', 'dyson']);
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
function distanceSquared(p, q) {
  if (!p) return Infinity;
  return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
}

export function sweep(options) {
  const { record, at } = options;
  const out = { systems: 0, things: 0, surveyed: 0, paid: 0 };
  if (!record || !Array.isArray(at)) return out;
  const ore = [];
  const stations = [];
  // (the sectors read twice, the lists' and the lattice's: the scanner hands an iterator, a Map's values())
  const sectors = [...(options.sectors ?? [])];
  const run = () => {
    const done = scanLoaded({ ...options, sectors }, out, ore, stations);
    loneOre({ ...options, sectors }, ore); // (in the batch: its rich ones marked in the record, one save)
    return done;
  };
  const result = record.batch ? record.batch(run) : run();
  return { ...result, ore: ore.sort((a, b) => richFirst(a) - richFirst(b) || fieldFirst(a) - fieldFirst(b) || a.d - b.d).slice(0, ORE_SHOWN).map(({ id, name, grade, kind, at: p }) => ({ id, name, grade, kind, at: p })), stations };
}

// the lattice's lone rocks and ice shards in reach: the nearest LONE_NEAREST, found by the lattice's cells
// (gen/things.js: 20 a side a sector, 6,000 across, at most one thing each, a rock or shard inside its own),
// shell by shell out from the ship's cell, till the next shell can't hold one nearer than the LONE_NEAREST'th
// (a thing k cells out is at least k − 1 cells off); then only those with ore left named and graded (an ice
// shard has no grade, as an ice field has none)
const CELL = SECTOR / THING_CELLS;
const slots = new WeakMap(); // a sector's ThingSet → slot → its index, or −1
export function slotIndex(th) {
  let index = slots.get(th);
  if (!index) {
    index = new Int32Array(THING_CELLS ** 3).fill(-1);
    for (let i = 0; i < th.count; i++) index[th.slot[i]] = i;
    slots.set(th, index);
  }
  return index;
}
function loneOre({ sectors, at, reach, left = () => true, record }, ore) {
  const here = sectorAt(...at);
  const whole = !Number.isFinite(reach);
  if (reach < 0) return;
  const bySector = new Map();
  for (const s of sectors ?? []) {
    const cube = parseSectorKey(s?.id ?? '');
    if (!cube || !s.things?.count || !s.origin || (whole && !same(cube, here))) continue;
    bySector.set(cube.join(','), s);
  }
  if (!bySector.size) return;
  const c0 = at.map((v) => Math.floor((v + SECTOR / 2) / CELL));
  const most = whole ? THING_CELLS : Math.ceil(reach / CELL) + 1;
  const near = [];
  const visit = (cx, cy, cz) => {
    const cube = [Math.floor(cx / THING_CELLS), Math.floor(cy / THING_CELLS), Math.floor(cz / THING_CELLS)];
    const s = bySector.get(cube.join(','));
    if (!s) return;
    const i = slotIndex(s.things)[cx - cube[0] * THING_CELLS + THING_CELLS * (cy - cube[1] * THING_CELLS + THING_CELLS * (cz - cube[2] * THING_CELLS))];
    if (i < 0 || !LONE.has(THING_KINDS[s.things.kind[i]]?.kind)) return;
    const o = s.origin;
    const d = (o[0] + s.things.at[i * 3] - at[0]) ** 2 + (o[1] + s.things.at[i * 3 + 1] - at[1]) ** 2 + (o[2] + s.things.at[i * 3 + 2] - at[2]) ** 2;
    if (whole || d <= reach * reach) near.push({ s, i, d });
  };
  for (let k = 0; k <= most; k++) {
    for (let dz = -k; dz <= k; dz++)
      for (let dy = -k; dy <= k; dy++)
        for (let dx = -k; dx <= k; dx++) if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) === k) visit(c0[0] + dx, c0[1] + dy, c0[2] + dz);
    if (near.length >= LONE_NEAREST) {
      near.sort((p, q) => p.d - q.d);
      near.length = LONE_NEAREST;
      if (Math.sqrt(near[LONE_NEAREST - 1].d) <= k * CELL) break;
    }
  }
  near.sort((p, q) => p.d - q.d);
  for (const { s, i, d } of near.slice(0, LONE_NEAREST)) {
    const row = thingRow(s, i);
    if (!row?.id || !left(row.id)) continue;
    const kind = THING_KINDS[s.things.kind[i]].kind;
    const p = [s.origin[0] + s.things.at[i * 3], s.origin[1] + s.things.at[i * 3 + 1], s.origin[2] + s.things.at[i * 3 + 2]];
    const grade = kind === 'rock' ? gradeOf('field', row.id) : null;
    ore.push({ id: row.id, name: row.name ?? row.id, grade, kind, at: p, d });
    // (a rich one kept in the record, for the nav map across visits: never paid, record.js's markRock)
    if (grade === 'rich') record?.markRock?.([s.sx, s.sy, s.sz], row.id);
  }
}

function scanLoaded({ sectors, at, reach, t = 0, record, rowAt = (r) => r.at, areaOf, left = () => true }, out, ore, stations = []) {
  const here = sectorAt(...at);
  let local = null;
  const whole = !Number.isFinite(reach);
  const limit = reach < 0 ? -1 : reach * reach;
  for (const s of sectors ?? []) {
    const cube = parseSectorKey(s?.id ?? '');
    if (!cube) continue;
    const present = same(cube, here);
    if (whole && !present) continue;
    const report = present && record.isScanned && record.scannedIn;
    let nearest = null;
    let nearestDistance = Infinity;
    const area = areaOf ? areaOf(cube) : { richness: 0, d: Math.max(...cube.map(Math.abs)) };
    const d = area.d ?? Math.max(...cube.map(Math.abs));
    const rich = area.richness ?? 0;
    for (const sys of s.systems ?? []) {
      const distance = whole ? 0 : distanceSquared(sys.at, at);
      if (!whole && distance > limit) {
        if (report && distance < nearestDistance && !record.isScanned(cube, sys.i)) {
          nearest = sys;
          nearestDistance = distance;
        }
        continue;
      }
      const st = (s.stations ?? []).find((x) => x.i === sys.i);
      const station = Boolean(st);
      if (st?.id) stations.push({ id: st.id, label: st.name ?? null, sector: [...cube] });
      const worth = worthOf('system', d, rich) + (sys.planets?.length ?? 0) * worthOf('planet', d, rich) + (station ? worthOf('station', d, rich) : 0);
      const n = record.scanSystem(cube, sys.i, worth);
      if (n) (out.systems++, (out.paid += n));
    }
    for (const rows of Object.values(s.extras ?? {}))
      for (const r of rows ?? []) {
        if (!r?.id || (!whole && distanceSquared(rowAt(r, t), at) > limit)) continue;
        if (FIELDS.has(r.kind) && left(r.id)) ore.push({ id: r.id, name: r.name ?? r.id, grade: gradeOf(r.kind, r.id), kind: r.kind, at: rowAt(r, t), d: distanceSquared(rowAt(r, t), at) });
        const n = record.scanThing(cube, r.id, worthOf(GARGANTUAN_KINDS.has(r.kind) ? 'gargantuan' : r.kind, d, rich));
        if (n) (out.things++, (out.paid += n));
      }
    const bonus = record.survey(cube, s.systems?.length ?? 0, SURVEYED * worthOf('system', d, rich));
    if (bonus) (out.surveyed++, (out.paid += bonus));
    if (report) {
      const next = nearest && { id: nearest.id ?? spaceId(cube, nearest.i), name: nearest.name ?? nearest.id };
      local = { sector: s.id, scanned: record.scannedIn(cube), total: s.systems?.length ?? 0, next };
    }
  }
  return { ...out, survey: local && { ...local, bank: record.data } };
}
