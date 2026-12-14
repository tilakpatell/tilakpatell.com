// Shared by the orbital paint, the streamed surface and the grass roots.
import { coverOf } from './landmarkTables.js';

// Only these covers use the kit's cut-out leaves. A grass row supplies
// roots for tuftField's light blades, never instances of the opaque kit.
export const TUFT_COVERS = /^(Plant|Fern|Clover)_/;

export function tuftRow(spec) {
  if (!spec?.round || spec.astra?.air === 0 || (spec.type !== 'forest' && spec.type !== 'ocean')) return null;
  const row = spec.clutter?.find((c) => c.kind === 'debris' && c.dry) ?? null;
  const name = row && coverOf(spec)?.name;
  return name && (TUFT_COVERS.test(name) || name.startsWith('Grass_')) ? row : null;
}

// A wooded planet can still have bare sand, vents and submerged shelves.
const BARE = new Set(['desert', 'deep', 'reef', 'shoals', 'dunes', 'volcano']);

export function coverWeight(row, id) {
  if (!row || BARE.has(id)) return 0;
  return row.where?.[id] ?? 1;
}
