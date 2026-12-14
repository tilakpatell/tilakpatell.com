// The rich asteroid fields the nav map marks: those the scene knows (a loaded
// sector's), scanned (the record has the field), rich (market/yields.js's
// gradeOf) and with ore left (the market's: not mined out). A lean or common
// field is never marked, and an ice field has no grade. Each row's name is the
// field's with “· rich” after it (words.js's THINGS.graded), the same as its
// tag in flight (./oreLabel.js) and the scan's readout. Pure: the sectors, the
// record and the market come in.
//
// And the rich lone rocks of the lattice a scan graded (explore/scan.js's sweep marks them in the record,
// record.js's markRock), found in the loaded sectors' lattices by their wonder index, with ore left: kept
// across visits and reloads as a scanned field is, for the LONE_KEEP sectors last marked.
//
// RICH_SHOWN: how many at most, the nearest
// richFields(sectors, { record, left, ship, t, rowAt }) → [{ id, name, type, at }]: the nearest first,
//   a field's type “Rich asteroid field” (THINGS.richField: the card's kind line says the grade too), a lone
//   rock's “Rich asteroid” (THINGS.richRock)
//   sectors: the expanse's loaded sectors (each { id, extras: { kind: rows }, things, origin }); record:
//   explore/record.js's (none: no scans, so none); left(id): true while a field or rock has ore; ship: the
//   scene's ({ x, y, z }); rowAt(row, t): where a row is at the clock t

import { parseSectorKey } from '../../../lib/space/address.js';
import { THING_BASE, thingRow } from '../../expanse/shared/gen';
import { slotIndex } from '../explore/scan';
import { gradeOf } from '../market/yields';
import { THINGS } from '../words';

export const RICH_SHOWN = 12;

export function richFields(sectors, { record = null, left = () => true, ship = null, t = 0, rowAt = (r) => r.at } = {}) {
  if (!Number.isFinite(ship?.x)) return [];
  const at = [ship.x, ship.y ?? 0, ship.z];
  const found = [];
  for (const s of record?.isThingScanned ? (sectors ?? []) : []) {
    const cube = parseSectorKey(s?.id ?? '');
    if (!cube) continue;
    // (the rich lone rocks a scan marked here, found in the lattice by their wonder index, with ore left)
    const marked = s.things?.count && s.origin ? (record.rocksIn?.(cube) ?? []) : [];
    const index = marked.length ? slotIndex(s.things) : null;
    for (const n of marked) {
      const slot = n - THING_BASE;
      const i = slot >= 0 && slot < index.length ? index[slot] : -1;
      if (i < 0) continue;
      const r = thingRow(s, i);
      if (!left(r.id)) continue;
      const d = (r.at[0] - at[0]) ** 2 + (r.at[1] - at[1]) ** 2 + (r.at[2] - at[2]) ** 2;
      found.push({ id: r.id, name: `${r.name}${THINGS.graded('rich')}`, type: THINGS.richRock, at: r.at, d });
    }
    for (const r of s.extras?.field ?? []) {
      if (!r?.id || r.kind !== 'field' || gradeOf('field', r.id) !== 'rich' || !record.isThingScanned(cube, r.id) || !left(r.id)) continue;
      const p = rowAt(r, t);
      if (!Array.isArray(p)) continue;
      const d = (p[0] - at[0]) ** 2 + (p[1] - at[1]) ** 2 + (p[2] - at[2]) ** 2;
      found.push({ id: r.id, name: `${r.name ?? r.id}${THINGS.graded('rich')}`, type: THINGS.richField, at: [p[0], p[1], p[2]], d });
    }
  }
  return found
    .sort((a, b) => a.d - b.d)
    .slice(0, RICH_SHOWN)
    .map(({ id, name, type, at: p }) => ({ id, name, type, at: p }));
}
