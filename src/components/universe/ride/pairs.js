// Who is who in a ship of two (docs/superpowers/specs/2026-12-09-ship-
// interiors-and-crewed-ships-design.md, B1): the pilot is the crew's first,
// the gunner its second, as they stand on foot (footFigures.js's PARTY), and
// the gun station the second sits in. Pure data.
//
//   pairOf(kind) → { pilot, gunner, station, ship, face } or null: the two
//     names, what the gunner's seat is called, the ship as a sentence says it,
//     and the gunner's face (the comms' speaker id, for the HUD)
//   crewWho(v) → 'rick', 'morty' or null: one of the cruiser's two, or no one
//   crewOf(kind, { pilot, gunner, gunnerKind }) → { driver, mate } or null:
//     who is in a cruiser (null for any other ship, whose two are always the
//     same). At the wheel whoever its pilot played on foot (`pilot`: Rick, or
//     Morty); at its gun whoever its gunner did (`gunner`, as the crew link
//     says it), or, where the gunner says no one (a client from before the
//     link said it, or a gunner whose own ship isn't a cruiser), a second Rick
//     when the gunner flies a cruiser of its own (`gunnerKind`), else the
//     other of the two
//   FACES: every face a pilot or a gunner can have, once each (the HUD draws them all)
//   pairFor(kind, crew) → pairOf(kind) with the crew's names and faces in it,
//     or pairOf(kind) itself where there's no crew
//   hasGunSeat(kind) → whether the gunner's seat is there to sit in: the
//     ships with a turret's mount (lib/flight/turret.js), each of which has
//     its station built (cockpit/stations/). The Star Destroyer has its two
//     (Vader, and Piett at the dorsal battery) and no seat yet: its station
//     is a room of its bridge nobody has built, so the crew pack offers
//     none in it (online/expansions/crew/rules.js) and its gunner is the game's
//   NO_SEAT: what the feed says to a pilot who offers one that isn't there

import { mountOf } from '../../../lib/flight/turret';

export const PAIRS = Object.freeze({
  cruiser: Object.freeze({ pilot: 'Rick', gunner: 'Morty', station: 'the belly gun', ship: 'the space cruiser', face: 'morty', pilotFace: 'rick' }),
  falcon: Object.freeze({ pilot: 'Han', gunner: 'Chewie', station: 'the quad-laser well', ship: 'the Millennium Falcon', face: 'chewie', pilotFace: 'han' }),
  xwing: Object.freeze({ pilot: 'Luke', gunner: 'Artoo', station: 'the dome turret', ship: 'the X-wing', face: 'r2', pilotFace: 'luke' }),
  rv: Object.freeze({ pilot: 'Walt', gunner: 'Jesse', station: 'the roof gun', ship: 'the RV', face: 'jesse', pilotFace: 'walt' }),
  destroyer: Object.freeze({ pilot: 'Vader', gunner: 'Piett', station: 'the dorsal turbolaser battery', ship: 'the Star Destroyer', face: 'piett', pilotFace: 'vader' }),
});

export const pairOf = (kind) => PAIRS[kind] ?? null;
export const hasGunSeat = (kind) => typeof kind === 'string' && Object.hasOwn(PAIRS, kind) && mountOf(kind) !== null;
export const NO_SEAT = 'This ship has no gunner’s seat yet';

export const FACES = Object.freeze([...new Set(Object.values(PAIRS).flatMap((p) => [p.pilotFace, p.face]))]);

const CREW = Object.freeze({ rick: 'Rick', morty: 'Morty' });

export const crewWho = (v) => (v === 'rick' || v === 'morty' ? v : null);

export function crewOf(kind, { pilot = null, gunner = null, gunnerKind = null } = {}) {
  if (kind !== 'cruiser') return null;
  const driver = pilot === 'morty' ? 'morty' : 'rick';
  const mate = crewWho(gunner) ?? (gunnerKind === 'cruiser' ? 'rick' : driver === 'rick' ? 'morty' : 'rick');
  return { driver, mate };
}

export function pairFor(kind, crew = null) {
  const pair = pairOf(kind);
  if (!pair || !crew) return pair;
  return Object.freeze({ ...pair, pilot: CREW[crew.driver], pilotFace: crew.driver, gunner: CREW[crew.mate], face: crew.mate });
}
