// The Doomsday clock's rules, for the Marvel world: how near midnight the
// hand stands, and how far apart the two Earths are. Pure, and the one place
// either number comes from: the page's masthead reads it now, and the
// Citadel's study, its clock and the city's sky read it when they are built
// (docs/superpowers/specs/2026-12-13-marvel-citadel-design.md, §4.5).
//
// A front is one thing to hold: a deed done, a place steadied. The clock
// moves only by what the visitor does. Nothing here reads the time of day.
//
//   FRONTS → [{ id, wing, name }]: a list that only grows
//   stoneDeeds(stones) → the front ids the compound's stones hold
//   reading(deeds, fronts?) → { held, total }
//   minutes(state) → 1 … 12, how far the hand stands from midnight
//   separation(state) → 0 … 1, how far apart the two Earths stand
//   handAngle(state) → degrees from twelve, anticlockwise, on a dial of sixty
//   spoken(state) → 'Seven minutes to midnight'

// The compound's six: a stone won back from a building's game is a front
// held (src/components/avengers/hq/stones.js keeps them, in this order).
const STONE_FRONTS = [
  ['space', 'The Space Stone'],
  ['mind', 'The Mind Stone'],
  ['reality', 'The Reality Stone'],
  ['power', 'The Power Stone'],
  ['time', 'The Time Stone'],
  ['soul', 'The Soul Stone'],
];

export const FRONTS = Object.freeze(STONE_FRONTS.map(([stone, name]) => Object.freeze({ id: `stone-${stone}`, wing: 'compound', name })));

export const NEAREST = 1; // minutes to midnight with nothing held
export const FURTHEST = 12; // and with everything held

// The fronts a list of won stones holds: 'space' → 'stone-space'.
export const stoneDeeds = (stones) => (Array.isArray(stones) ? stones.map((s) => `stone-${s}`) : []);

// How many fronts are held of how many. A deed that names no front, or names
// one twice, counts for nothing.
export function reading(deeds, fronts = FRONTS) {
  const done = new Set(Array.isArray(deeds) ? deeds : []);
  return { held: fronts.filter((f) => done.has(f.id)).length, total: fronts.length };
}

const share = ({ held = 0, total = 0 } = {}) => (total > 0 ? Math.min(1, Math.max(0, held / total)) : 0);

export const minutes = (state) => NEAREST + (FURTHEST - NEAREST) * share(state);

export const separation = (state) => share(state);

// The hand on a dial of sixty minutes, twelve at the top: six degrees a
// minute, back from midnight.
export const handAngle = (state) => -6 * minutes(state);

const NUMBERS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];

// The clock, said: whole minutes, rounded toward midnight (a front half held
// is not held).
export function spoken(state) {
  const n = Math.floor(minutes(state) + 1e-9);
  return `${NUMBERS[n]} ${n === 1 ? 'minute' : 'minutes'} to midnight`;
}
