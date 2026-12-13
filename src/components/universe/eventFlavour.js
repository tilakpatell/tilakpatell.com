// What a region makes likelier: the director's events (director.js's
// EVENTS) weighted by the kind of space you're flying in (regionOf.js), so
// a pirate haven is where the hunters, the bounty hunters, the ambushes off a
// jump and the smugglers are, a graveyard where the mines, the distress
// calls, the derelicts, the stranded and the caches are, a star nursery where
// suns flare, stars blow, storms build and blooms drift, a reef where rifts
// open, leviathans swim and the herds migrate, the Rime where the comets and
// the meteors come, a forge where convoys, capital ships, traders and
// battles pass, and the Quiet where the herds go by, wormholes open and black
// holes pull, and little else. Each region has what it keeps away too (the
// Quiet's few traders, the forge's few herds). And the more dangerous a
// region (its `danger`, 0 … 1), the likelier anything that comes after you
// (an event with `heat`). Pure numbers, tested in Node.
//
// FLAVOUR: { [region kind]: { [event id]: multiplier } }
// flavourOf(region) → (id, event) → the multiplier on that event's weight
//   (1 with no region, or for the Core's and an event its kind doesn't name)

export const FLAVOUR = Object.freeze({
  haven: Object.freeze({ hunt: 2.2, bounty: 2.5, distress: 1.6, escort: 1.6, minefield: 1.3, comet: 0.6, supernova: 0.6, waylay: 2, smuggler: 2, stranded: 1.4, remover: 1.3, trader: 0.6, bloom: 0.7 }),
  grave: Object.freeze({ salvage: 2.2, minefield: 2.4, distress: 1.5, meteors: 1.4, convoy: 0.6, derelict: 2.6, stranded: 1.8, treasure: 2, battle: 1.3, bloom: 0.8, migration: 0.5 }),
  cradle: Object.freeze({ flare: 2.6, supernova: 2, eclipse: 1.5, hunt: 0.7, bloom: 2.2, stormfront: 1.6, migration: 1.3, treasure: 0.7, battle: 0.6 }),
  reef: Object.freeze({ rift: 2, leviathan: 2.2, meteors: 0.7, migration: 2.4, bloom: 2, wormhole: 1.6, waylay: 0.7 }),
  ice: Object.freeze({ comet: 3, meteors: 2.2, flare: 0.5, cometpass: 2.6, migration: 1.4, treasure: 1.3, stormfront: 0.6, bloom: 0.6 }),
  forge: Object.freeze({ calibration: 2, convoy: 2.6, destroyer: 1.5, council: 1.5, roadblock: 1.5, escort: 1.3, trader: 2.2, battle: 1.8, smuggler: 1.5, waylay: 1.3, migration: 0.4, bloom: 0.5 }),
  deep: Object.freeze({ leviathan: 1.8, convoy: 0.5, hunt: 0.6, distress: 0.6, meteors: 0.6, migration: 1.8, wormhole: 2, tidal: 1.5, trader: 0.5, battle: 0.5, waylay: 0.6 }),
});

// (a hostile event's weight grows with the region's danger: twice as likely at the most dangerous)
const DANGER = 1;

export function flavourOf(region) {
  const table = region ? FLAVOUR[region.kind] : null;
  const danger = Number.isFinite(region?.danger) ? Math.min(1, Math.max(0, region.danger)) : 0;
  return (id, e) => (table?.[id] ?? 1) * (e?.heat > 0 ? 1 + DANGER * danger : 1);
}
