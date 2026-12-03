// What a region makes of a sector's whole-sector lists: the Expanse's
// regions (lib/space/regions.js) each shape what's made in their sectors,
// more of what the kind is and less of what it isn't. A reef is thick with
// nebula pockets, storms and the herds that graze them; a graveyard is
// battle debris and the shells of dead stars; a star nursery is forming
// stars in their clouds; the Rime is comets and ice fields; a forge is rigs
// on its fields, fleets and shipyards; a pirate haven is wreckage and
// storms, its stations' fleets and yards few; and the Quiet is quiet, less
// of everything but its dwarfs, its quasars and its wormholes. Pure, tested.
//
// The core makes none of the lists (as ever), and the old middle layer
// (sector.js's systems and wonders, fingerprinted) is untouched: only how
// many of each list a sector makes, never past a list's own most (its ids'
// room), and how likely each per-system or per-station list is.
//
// SHAPE: { [region kind]: { [list]: multiplier, _all?: the rest's } }
// regionFor(sx, sy, sz) → the sector's region (lib/space/regions.js's generatedRegion), or null for the core
// shapeOf(ctx, list) → the multiplier on that list in ctx's region (1 with none)
// shapeCount(ctx, list, n, most) → n scaled, rounded, held to 0 … most
// shapeShare(ctx, list, p) → a chance scaled, held to 0 … 1

import { generatedRegion } from '../../../../lib/space/regions';

export const SHAPE = Object.freeze({
  reef: Object.freeze({ pocket: 2, storm: 1.5, herd: 1.7, swarm: 1.5, remnant: 0.7 }),
  grave: Object.freeze({ debris: 2.6, remnant: 1.8, field: 0.7, protostar: 0.4 }),
  cradle: Object.freeze({ protostar: 2.6, pocket: 1.6, remnant: 0.4, dwarf: 0.5 }),
  ice: Object.freeze({ comet: 1.45, field: 1.25, ice: 2.2, storm: 0.5, protostar: 0.5, debris: 0.5, pocket: 0.6 }),
  forge: Object.freeze({ rig: 2.2, fleet: 1.7, shipyard: 2, field: 1.1, comet: 0.7, pocket: 0.6 }),
  haven: Object.freeze({ debris: 1.7, storm: 1.3, fleet: 0.4, shipyard: 0.4 }),
  deep: Object.freeze({ _all: 0.45, quasar: 2.5, dwarf: 1.5, wormhole: 1.5 }),
});

export const regionFor = (sx, sy, sz) => (!sx && !sy && !sz ? null : generatedRegion([sx, sy, sz]));

export function shapeOf(ctx, list) {
  const t = SHAPE[ctx?.region?.kind];
  if (!t) return 1;
  return t[list] ?? t._all ?? 1;
}
export const shapeCount = (ctx, list, n, most) => Math.max(0, Math.min(most, Math.round(n * shapeOf(ctx, list))));
export const shapeShare = (ctx, list, p) => Math.max(0, Math.min(1, p * shapeOf(ctx, list)));
