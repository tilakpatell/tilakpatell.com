// Where the capital ship's stations stand on the walked decks: the tour's
// rooms as a deck in src/lib/capital/stations.js's shape, so `spawnAt` and
// `routeBetween` answer for the tour as they do for any deck. A spot's x, z
// and yaw are in its own room's frame (metres; yaw 0 faces the bow, −z, as
// the tour's eye turns), at the place the room was built to be stood in.
//
//   TOUR_DECK: { rooms, doors, lift, stations: { command, gunnery?, hangar } }
//     command: the head of the bridge's command walk, the bow through the glass ahead
//     hangar: the flight line's aft end, the launch aperture ahead
//     gunnery: not listed until its room is built (spawnAt then starts it at the lift)
//   EYE: the height a spawned visitor's eye stands at in each room (metres)

export const EYE = Object.freeze({ bridge: 1.63, corridor: 1.62, hangar: 2.12 });

export const TOUR_DECK = Object.freeze({
  rooms: Object.freeze([
    Object.freeze({ id: 'bridge', x: 0, z: 0 }),
    Object.freeze({ id: 'corridor', x: 0, z: 0 }),
    Object.freeze({ id: 'hangar', x: 0, z: 0 }),
  ]),
  doors: Object.freeze([Object.freeze({ a: 'bridge', b: 'corridor' }), Object.freeze({ a: 'corridor', b: 'hangar' })]),
  lift: Object.freeze({ room: 'corridor', x: 0, z: -14.8, yaw: Math.PI }),
  stations: Object.freeze({
    command: Object.freeze({ room: 'bridge', x: 0, z: -4.4, yaw: 0 }),
    hangar: Object.freeze({ room: 'hangar', x: 0, z: 24, yaw: 0 }),
  }),
});
