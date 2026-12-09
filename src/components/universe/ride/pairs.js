// Who is who in a ship of two (docs/superpowers/specs/2026-12-09-ship-
// interiors-and-crewed-ships-design.md, B1): the pilot is the crew's first,
// the gunner its second, as they stand on foot (footFigures.js's PARTY), and
// the gun station the second sits in. Pure data.
//
//   pairOf(kind) → { pilot, gunner, station, ship, face } or null: the two
//     names, what the gunner's seat is called, the ship as a sentence says it,
//     and the gunner's face (the comms' speaker id, for the HUD)

export const PAIRS = Object.freeze({
  cruiser: Object.freeze({ pilot: 'Rick', gunner: 'Morty', station: 'the belly gun', ship: 'the space cruiser', face: 'morty', pilotFace: 'rick' }),
  falcon: Object.freeze({ pilot: 'Han', gunner: 'Chewie', station: 'the quad-laser well', ship: 'the Millennium Falcon', face: 'chewie', pilotFace: 'han' }),
  xwing: Object.freeze({ pilot: 'Luke', gunner: 'Artoo', station: 'the dome turret', ship: 'the X-wing', face: 'r2', pilotFace: 'luke' }),
  rv: Object.freeze({ pilot: 'Walt', gunner: 'Jesse', station: 'the roof gun', ship: 'the RV', face: 'jesse', pilotFace: 'walt' }),
});

export const pairOf = (kind) => PAIRS[kind] ?? null;
