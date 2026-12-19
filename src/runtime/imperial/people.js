// The two people the Star Destroyer is walked as: Darth Vader and Admiral
// Piett. The visitor is one of them and switches freely; the other stays
// where he was left, someone to meet, and is found there again. Sizes are
// ./shipPlan.js's PEOPLE (Vader 2.02 m, Piett 1.73 m: each his own eye and
// stride, both a 1.4 m/s walk). Pure.
//
//   WHO: ['vader', 'piett'];  NAMES: what the HUD calls each
//   START: where each stands when the decks open (a room and a place in its own metres, yaw the
//     camera's: 0 looks to the bow): Vader on the bridge's command walk, Piett at its glass
//   RUN: how many times his walk a person runs at
//   createPeople(who = 'vader') → people
//     people.who, people.other: ids;  people.me(): his PEOPLE row (height, eye, stride, walk)
//     people.eye(floor = 0) → the height of his eye over a deck that stands at `floor` in its room's metres
//       (flight control's is 9.4 m over the hangar's, in the hangar's own frame)
//     people.speed(run) → metres a second
//     people.has(power) → bool: the Force is Vader's alone
//     people.leave({ room, x, z, yaw, pitch }): where the one walked now stands
//     people.swap(here) → { who, room, x, z, yaw, pitch }: leaves the one walked at `here` and
//       becomes the other, where he was left
//     people.at(id) → where that one stands (the one walked: where he was last left)

import { PEOPLE } from './shipPlan';
import { PIETT_POST } from './bridgePlan';

export const WHO = Object.freeze(['vader', 'piett']);
export const NAMES = Object.freeze({ vader: 'Darth Vader', piett: 'Admiral Piett' });
export const RUN = 3;
const stand = (room, x, z, yaw) => Object.freeze({ room, x, z, yaw, pitch: 0 });
export const START = Object.freeze({
  vader: stand('bridge', 0, 5.48, 0),
  // (a pace back from the glass, port of the centre line: clear of the helm's own spot)
  // (his post at the glass: ./bridgePlan.js's PIETT_POST)
  piett: stand('bridge', PIETT_POST.x, PIETT_POST.z, 0),
});

export function createPeople(who = 'vader') {
  const places = { ...START };
  const people = {
    who: WHO.includes(who) ? who : 'vader',
    get other() { return WHO.find((id) => id !== people.who); },
    me: () => PEOPLE[people.who],
    eye: (floor = 0) => floor + PEOPLE[people.who].eye,
    speed: (run = false) => PEOPLE[people.who].walk * (run ? RUN : 1),
    has: () => people.who === 'vader',
    at: (id) => places[id] ?? null,
    leave({ room, x, z, yaw = 0, pitch = 0 }) {
      places[people.who] = stand(room, x, z, yaw);
      places[people.who] = Object.freeze({ ...places[people.who], pitch });
    },
    swap(here) {
      if (here) people.leave(here);
      people.who = people.other;
      return { who: people.who, ...places[people.who] };
    },
  };
  return people;
}
