// V, flying: inside your ship, and back out behind it. Pure, tested (insideOf.test.js).
//
// A ship big enough to stand up in is walked: V puts you on your feet inside it (the Falcon's rooms, aboard/
// falconWalk.js), or takes you down to its decks by turbolift (the Star Destroyer's, aboard/index.js and the dock).
// A ship too small to stand in has its cockpit, as V always gave. Which is which goes by the ship's true size and
// cabin (src/data/hulls.js, universe/scale.js's SHIP_SIZE): the Falcon (34.75 m, two decks) and the Destroyer
// (1.6 km) are walked; the X-wing and Rick's cruiser are a seat each. The RV's coach stands a man up but has no
// rooms built yet: it keeps its cockpit until a walk plan is given for it (aboard/rooms/, the rooms lane's).
//
//   INSIDE: { [kind]: 'walk' | 'decks' | 'cockpit' }
//   insideOf(kind) → 'walk' | 'decks' | 'cockpit' | null (a ship with no inside of any kind)
//   vPress({ kind, seat, aboard }) → what V does now:
//     'out'      walking aboard, or down on the decks: back to the chase view, behind the ship
//     'chase'    in the cockpit: back behind the ship
//     'walk'     behind a ship you can walk: up on your feet inside it
//     'decks'    behind a ship with decks: down by turbolift
//     'cockpit'  behind a ship too small to walk: into its seat
//     null       nothing (a ship with no inside)

export const INSIDE = Object.freeze({
  falcon: 'walk',
  destroyer: 'decks',
  rv: 'cockpit',
  xwing: 'cockpit',
  cruiser: 'cockpit',
});

export const insideOf = (kind) => (typeof kind === 'string' && Object.hasOwn(INSIDE, kind) ? INSIDE[kind] : null);

export function vPress({ kind, seat = 'chase', aboard = false } = {}) {
  if (aboard) return 'out';
  const inside = insideOf(kind);
  if (seat === 'cockpit') return 'chase';
  return inside;
}

// the words V's chip says, by what it would do
export const V_WORDS = Object.freeze({
  walk: 'Go inside',
  decks: 'Go below',
  cockpit: 'Cockpit',
  chase: 'Chase view',
  out: 'Back outside',
});
