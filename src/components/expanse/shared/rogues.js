// A rogue's drawing, air and flight route need the same type, radius and seed.
// The lattice lends a row with the body's radius. A middle-layer wonder
// reserves more room than it draws, and has its own seeded type.
import { traitsOf } from '../gen/catalogue.js';
import { WONDER_DRAWN } from '../gen/tables.js';
import { rogueTypeOf } from '../../../lib/space/planetLook.js';
import { ASTRA_WORLDS } from '../../../lib/space/astraWorlds.js';
import { rogueOfOld } from '../../../lib/space/oldIds.js';
import { worldOf } from '../../../lib/space/world.js';
import { typeOf } from '../gen/astraBodies.js';

// Near entries are rebuilt as the camera moves. Only the immutable source row
// stays, so key by that row and let the context go with its sector.
const contexts = new WeakMap();
export function rogueContext(entry) {
  const source = entry?.row ?? entry?.wonder;
  if (source?.kind !== 'rogue' || source.seed == null || typeof source.id !== 'string') return null;
  let of = contexts.get(source);
  if (!of) {
    const base = entry.row ?? { ...source, size: source.size * WONDER_DRAWN.rogue };
    // (Astra's world, since 2026-12-15: planet 0 of the numbered system its old id opens, lib/space/oldIds.js's
    // rogueOfOld, of Astra's kind. Its size stays the one it always had, at the scale of the things it stands among,
    // which its drawing, its dive and its landing all read)
    const astra = ASTRA_WORLDS ? rogueOfOld(base.id) : null;
    const world = astra ? worldOf(astra) : null;
    const row = world ? { ...base, astra } : base;
    const type = world ? typeOf(world) : entry.row ? traitsOf(row).type : rogueTypeOf(row.seed);
    of = { id: row.id, row, rogue: true, type, ...(world ? { astra } : {}) };
    contexts.set(source, of);
  }
  return of;
}
