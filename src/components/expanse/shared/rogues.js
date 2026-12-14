// A rogue's drawing, air and flight route need the same type, radius and seed.
// The lattice lends a row with the body's radius. A middle-layer wonder
// reserves more room than it draws, and has its own seeded type.
import { traitsOf } from '../gen/catalogue.js';
import { WONDER_DRAWN } from '../gen/tables.js';
import { rogueTypeOf } from '../../../lib/space/planetLook.js';

// Near entries are rebuilt as the camera moves. Only the immutable source row
// stays, so key by that row and let the context go with its sector.
const contexts = new WeakMap();
export function rogueContext(entry) {
  const source = entry?.row ?? entry?.wonder;
  if (source?.kind !== 'rogue' || source.seed == null || typeof source.id !== 'string') return null;
  let of = contexts.get(source);
  if (!of) {
    const row = entry.row ?? { ...source, size: source.size * WONDER_DRAWN.rogue };
    const type = entry.row ? traitsOf(row).type : rogueTypeOf(row.seed);
    of = { id: row.id, row, rogue: true, type };
    contexts.set(source, of);
  }
  return of;
}
