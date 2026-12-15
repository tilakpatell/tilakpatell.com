// Where the Star Destroyer tour's stations stand: the tour's rooms as lib/capital/stations.js's deck,
// so `spawnAt` puts a boarding player at a station, and the rule that says when someone standing in
// a room is at one. Pure. A station is a spot in a room the deck lane builds; taking it is a view of
// this folder's (./rooms.js): the helm's over the bow, a battery's own, the fighter's.
//
//   TOUR_DECK: the deck (rooms, doors, the lift, the stations' spots; metres in each room's own
//     frame, yaw the camera's: 0 looks forward, −z)
//   VIEW_OF: { command: 'helm', gunnery: 'battery', hangar: 'sortie' } and STATION_OF_VIEW its inverse
//   IN_PLACE: the stations taken without leaving their room: the helm is the bridge itself, the bow
//     through its own windows ('helm' takes it, 'helm-off' gives it up)
//   STATION_NAMES: the views' names; STATION_VERBS: what the tour's prompt says at each
//   stationNear(room, x, z, yaw, deck = TOUR_DECK) → a view's id | null
//     within REACH of a station's spot and facing within FACING of its yaw
//   spotOf(view, deck) → { room, x, z, yaw } | null   where leaving a view puts you back

export const TOUR_DECK = Object.freeze({
  rooms: [{ id: 'bridge', x: 0, z: 0 }, { id: 'corridor', x: 0, z: 0 }, { id: 'hangar', x: 0, z: 0 }],
  doors: [{ a: 'bridge', b: 'corridor' }, { a: 'corridor', b: 'hangar' }],
  lift: { room: 'corridor', x: 0, z: 0, yaw: 0 },
  stations: {
    // the forward end of the command walk, before the windows
    command: { room: 'bridge', x: 0, z: -6.3, yaw: 0 },
    // the rail over the port crew pit, until the decks have a gunnery room
    gunnery: { room: 'bridge', x: -0.8, z: 1.2, yaw: Math.PI / 2 },
    // the centre aisle, before the launch aperture
    hangar: { room: 'hangar', x: 0, z: -24, yaw: 0 },
  },
});

export const VIEW_OF = Object.freeze({ command: 'helm', gunnery: 'battery', hangar: 'sortie' });
export const STATION_OF_VIEW = Object.freeze({ helm: 'command', battery: 'gunnery', sortie: 'hangar' });
export const IN_PLACE = Object.freeze({ helm: 'command' });
export const STATION_NAMES = Object.freeze({ sortie: 'TIE Advanced', landing: 'Bay', battery: 'Battery' });
export const STATION_VERBS = Object.freeze({ helm: 'Take the helm', 'helm-off': 'Leave the helm', sortie: 'Launch in the TIE Advanced', landing: 'Land in the bay', battery: 'Take a battery' });
// the world the tour's ship stands off, as the bridge's windows have always shown it (a unit way, in
// space, with the ship on its first heading): what an orbital strike falls on
export const TOUR_WORLD = Object.freeze({ dir: Object.freeze([0.2455, -0.5591, -0.7919]) });
export const REACH = 1.3;
export const FACING = Math.PI / 3;

const TAU = Math.PI * 2;
const wrap = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;

export function stationNear(room, x, z, yaw, deck = TOUR_DECK) {
  for (const [id, s] of Object.entries(deck.stations ?? {})) {
    if (s.room !== room || !VIEW_OF[id]) continue;
    if (Math.hypot(x - s.x, z - s.z) <= REACH && Math.abs(wrap(yaw - (s.yaw ?? 0))) <= FACING) return VIEW_OF[id];
  }
  return null;
}

export function spotOf(view, deck = TOUR_DECK) {
  const s = deck.stations?.[STATION_OF_VIEW[view]];
  return s ? { room: s.room, x: s.x, z: s.z, yaw: s.yaw ?? 0 } : null;
}
