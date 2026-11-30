// What a region makes likelier: the director's events (director.js's
// EVENTS) weighted by the kind of space you're flying in (regionOf.js), so
// a pirate haven is where the hunters and bounty hunters are, a graveyard
// where the mines and the distress calls are, a star nursery where suns
// flare and stars blow, a reef where rifts open and leviathans swim, the
// Rime where the comets and the meteors come, a forge where convoys and
// capital ships pass, and the Quiet quiet. And the more dangerous a region
// (its `danger`, 0 … 1), the likelier anything that comes after you (an
// event with `heat`). Pure numbers, tested in Node.
//
// FLAVOUR: { [region kind]: { [event id]: multiplier } }
// flavourOf(region) → (id, event) → the multiplier on that event's weight
//   (1 with no region, or for the Core's and an event its kind doesn't name)

export const FLAVOUR = Object.freeze({
  haven: Object.freeze({ hunt: 2.2, bounty: 2.5, distress: 1.6, escort: 1.6, minefield: 1.3, comet: 0.6, supernova: 0.6 }),
  grave: Object.freeze({ minefield: 2.4, distress: 1.5, meteors: 1.4, convoy: 0.6 }),
  cradle: Object.freeze({ flare: 2.6, supernova: 2, eclipse: 1.5, hunt: 0.7 }),
  reef: Object.freeze({ rift: 2, leviathan: 2.2, meteors: 0.7 }),
  ice: Object.freeze({ comet: 3, meteors: 2.2, flare: 0.5 }),
  forge: Object.freeze({ convoy: 2.6, destroyer: 1.5, council: 1.5, roadblock: 1.5, escort: 1.3 }),
  deep: Object.freeze({ leviathan: 1.8, convoy: 0.5, hunt: 0.6, distress: 0.6, meteors: 0.6 }),
});

// (a hostile event's weight grows with the region's danger: twice as likely at the most dangerous)
const DANGER = 1;

export function flavourOf(region) {
  const table = region ? FLAVOUR[region.kind] : null;
  const danger = Number.isFinite(region?.danger) ? Math.min(1, Math.max(0, region.danger)) : 0;
  return (id, e) => (table?.[id] ?? 1) * (e?.heat > 0 ? 1 + DANGER * danger : 1);
}
