// The rich asteroid fields the nav map marks: those the scene knows (a loaded
// sector's), scanned (the record has the field), rich (market/yields.js's
// gradeOf) and with ore left (the market's: not mined out). A lean or common
// field is never marked, and an ice field has no grade. Each row's name is the
// field's with “· rich” after it (words.js's THINGS.graded), the same as its
// tag in flight (./oreLabel.js) and the scan's readout. Pure: the sectors, the
// record and the market come in.
//
// RICH_SHOWN: how many at most, the nearest
// richFields(sectors, { record, left, ship, t, rowAt }) → [{ id, name, type, at }]: the nearest first, type
//   “Rich asteroid field” (THINGS.richField: the card's kind line says the grade too)
//   sectors: the expanse's loaded sectors (each { id, extras: { kind: rows } }); record: explore/
//   record.js's (none: no scans, so none); left(id): true while a field has ore; ship: the
//   scene's ({ x, y, z }); rowAt(row, t): where a row is at the clock t

import { parseSectorKey } from '../../../lib/space/address.js';
import { gradeOf } from '../market/yields';
import { THINGS } from '../words';

export const RICH_SHOWN = 12;

export function richFields(sectors, { record = null, left = () => true, ship = null, t = 0, rowAt = (r) => r.at } = {}) {
  if (!record?.isThingScanned || !Number.isFinite(ship?.x)) return [];
  const at = [ship.x, ship.y ?? 0, ship.z];
  const found = [];
  for (const s of sectors ?? []) {
    const cube = parseSectorKey(s?.id ?? '');
    if (!cube) continue;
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
