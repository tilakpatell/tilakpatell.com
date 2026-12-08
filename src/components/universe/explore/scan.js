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
//   things, surveyed, paid, survey, ore }: how many of each the pulse scanned for the first
//   time, the data it paid and the local sector’s progress and next contact; ore: the asteroid and
//   ice fields in reach with ore left (`left(id)`, the market's: true unless mined out), each with
//   its grade (market/yields.js's gradeOf: null for an ice field), the rich first, then the
//   nearest, ORE_SHOWN at most

import { parseSectorKey, sectorAt, spaceId } from '../../../lib/space/address.js';
import { gradeOf } from '../market/yields';
import { SURVEYED, worthOf } from './values';

export const ORE_SHOWN = 4;
const FIELDS = new Set(['field', 'icefield']);
const richFirst = (f) => (f.grade === 'rich' ? 0 : 1);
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
  const run = () => scanLoaded(options, out, ore);
  const result = record.batch ? record.batch(run) : run();
  return { ...result, ore: ore.sort((a, b) => richFirst(a) - richFirst(b) || a.d - b.d).slice(0, ORE_SHOWN).map(({ id, name, grade }) => ({ id, name, grade })) };
}

function scanLoaded({ sectors, at, reach, t = 0, record, rowAt = (r) => r.at, areaOf, left = () => true }, out, ore) {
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
      const station = (s.stations ?? []).some((st) => st.i === sys.i);
      const worth = worthOf('system', d, rich) + (sys.planets?.length ?? 0) * worthOf('planet', d, rich) + (station ? worthOf('station', d, rich) : 0);
      const n = record.scanSystem(cube, sys.i, worth);
      if (n) (out.systems++, (out.paid += n));
    }
    for (const rows of Object.values(s.extras ?? {}))
      for (const r of rows ?? []) {
        if (!r?.id || (!whole && distanceSquared(rowAt(r, t), at) > limit)) continue;
        if (FIELDS.has(r.kind) && left(r.id)) ore.push({ id: r.id, name: r.name ?? r.id, grade: gradeOf(r.kind, r.id), d: distanceSquared(rowAt(r, t), at) });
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
