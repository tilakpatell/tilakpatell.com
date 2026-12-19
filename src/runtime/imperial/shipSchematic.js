// The Star Destroyer's sections as a schematic, for the plan opened on a key (M): each deck the
// lift serves a row, top deck first, its rooms in the order they are walked, the doorways walked
// between them, and the lift's car beside them all. Where the one walked stands, where the other
// of the two people was left, and the deck the car stands at or is bound for are marked. Not to
// scale: a plan to find the way by, drawn by the tour's HUD (./Interior.jsx). Pure.
//
//   DECK_ROWS: [{ deck, name, rooms: [id, …], lift }]   the decks top down (./liftCar.js's DECKS),
//     each with its rooms in walking order and the one whose door the car stands at
//   ROOM_NAMES: { [id]: name }   what the plan calls each room
//   schematicOf({ here, other, otherName, car }) → { rows: [{ deck, name, lift, car, rooms: [{ id, name,
//     here, other, door }] }], away }
//     here: the room walked; other: where the other person stands (a room id or null); car: the
//     car's deck; door: the room is walked into from the one before it (a doorway, ./shipWalk.js);
//     away: the room walked when it is in none of the rows (the hull seen from outside, a seat)

import { DECKS } from './liftCar';
import { walked } from './shipWalk';

export const ROOM_NAMES = Object.freeze({
  bridge: 'Bridge', corridor: 'Command passage', training: 'Training room', holocomm: 'Holocomm chamber',
  gunnery: 'Gunnery', batteryway: 'Battery deck passage', control: 'Flight control', flightway: 'Flight deck passage', hangar: 'Hangar',
});

// (each deck's rooms in the order they are walked from its far end to the lift's door; a room off
// the passage's side, the training room and the holocomm chamber, after it)
const WALKED = Object.freeze({
  command: Object.freeze(['bridge', 'corridor', 'training', 'holocomm']),
  battery: Object.freeze(['gunnery', 'batteryway']),
  control: Object.freeze(['control']),
  flight: Object.freeze(['hangar', 'flightway']),
});

export const DECK_ROWS = Object.freeze(DECKS.map(({ deck, room, name }) => Object.freeze({ deck, name, rooms: WALKED[deck] ?? Object.freeze([room]), lift: room })));

export function schematicOf({ here = null, other = null, car = null } = {}) {
  let seen = false;
  const rows = DECK_ROWS.map(({ deck, name, rooms, lift }) => ({
    deck, name, lift, car: car === deck,
    rooms: rooms.map((id, i) => {
      if (id === here) seen = true;
      return { id, name: ROOM_NAMES[id] ?? id, here: id === here, other: id === other, door: rooms.slice(0, i).some((before) => walked(before, id)) };
    }),
  }));
  return { rows, away: here && !seen && here !== 'lift' ? here : null, riding: here === 'lift' };
}
