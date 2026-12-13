// The rich asteroid fields the nav map marks: those the scene knows (a loaded
// sector's), scanned (the record has the field), rich (market/yields.js's
// gradeOf) and with ore left (the market's: not mined out). A lean or common
// field is never marked, and an ice field has no grade. Each row's name is the
// field's with “· rich” after it (words.js's THINGS.graded), the same as its
// tag in flight (./oreLabel.js) and the scan's readout. Pure: the sectors, the
// record and the market come in.
//
// And the rich lone rocks of the lattice the scan has listed this visit (explore/scan.js's ore): a lone
// rock isn't kept as scanned in the record (a pulse at Mk III and up walks the whole sector's, thousands),
// so createHeldOre holds the rich ones a pulse lists, for the visit only, never saved.
//
// RICH_SHOWN: how many at most, the nearest
// richFields(sectors, { record, left, ship, t, rowAt, held }) → [{ id, name, type, at }]: the nearest first,
//   a field's type “Rich asteroid field” (THINGS.richField: the card's kind line says the grade too), a lone
//   rock's “Rich asteroid” (THINGS.richRock); held: createHeldOre's list()
// createHeldOre() → { take(ore): a pulse's ore, its rich lone rocks kept (HELD_MOST, the oldest let go),
//   list() → [{ id, name, at }], clear() }
//   sectors: the expanse's loaded sectors (each { id, extras: { kind: rows } }); record: explore/
//   record.js's (none: no scans, so none); left(id): true while a field has ore; ship: the
//   scene's ({ x, y, z }); rowAt(row, t): where a row is at the clock t

import { parseSectorKey } from '../../../lib/space/address.js';
import { gradeOf } from '../market/yields';
import { THINGS } from '../words';

export const RICH_SHOWN = 12;
export const HELD_MOST = 24;

export function createHeldOre() {
  const held = new Map(); // id → { id, name, at }, oldest first
  return {
    take(ore) {
      for (const f of ore ?? []) {
        if (f?.kind !== 'rock' || f.grade !== 'rich' || !f.id || !Array.isArray(f.at)) continue;
        held.delete(f.id);
        held.set(f.id, { id: f.id, name: f.name ?? f.id, at: [f.at[0], f.at[1], f.at[2]] });
        if (held.size > HELD_MOST) held.delete(held.keys().next().value);
      }
    },
    list: () => [...held.values()],
    clear: () => held.clear(),
  };
}

export function richFields(sectors, { record = null, left = () => true, ship = null, t = 0, rowAt = (r) => r.at, held = [] } = {}) {
  if (!Number.isFinite(ship?.x)) return [];
  const at = [ship.x, ship.y ?? 0, ship.z];
  const found = [];
  // (the rich lone rocks the scan listed this visit, with ore left)
  for (const r of held ?? []) {
    if (!r?.id || !Array.isArray(r.at) || !left(r.id)) continue;
    const d = (r.at[0] - at[0]) ** 2 + (r.at[1] - at[1]) ** 2 + (r.at[2] - at[2]) ** 2;
    found.push({ id: r.id, name: `${r.name}${THINGS.graded('rich')}`, type: THINGS.richRock, at: [r.at[0], r.at[1], r.at[2]], d });
  }
  for (const s of record?.isThingScanned ? (sectors ?? []) : []) {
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
