// Where a crew member of a capital ship stands: the stations a boarding player picks from, where on
// the ship's decks each one puts them (walking, in first person), and the way between two of them.
// Pure, no three.js; a deck is plain data its scene already has (rooms with ids, a lift).
//
//   STATIONS: [{ id, label, does }]   command (the helm, fleet orders, targets), gunnery (one battery
//     taken by hand), hangar (the ship's fighter launched and flown); the words are the site's own
//   stationsOf(deck) → [id]           the stations this deck has a spot for, in STATIONS' order
//   spawnAt(deck, station) → { room, x, z, yaw, station } | null
//     deck: { rooms: [{ id, x, z }], lift: { room, x, z, yaw }, stations: { [id]: { room, x?, z?, yaw? } } }.
//     A station's spot, its room's middle where it names no point; a station the deck lacks starts at the lift.
//   routeBetween(deck, from, to) → [room id]   the rooms walked from one station to another, by the deck's
//     doors ({ doors: [{ a, b }] }) breadth first; where no door joins them they are on two decks, and the
//     way is walked to the lift and ridden to the other; [] when either station has no spot or there is no way

export const STATIONS = Object.freeze([
  Object.freeze({ id: 'command', label: 'Command', does: 'Fly the ship, give the fleet its orders and choose what the batteries fire on' }),
  Object.freeze({ id: 'gunnery', label: 'Gunnery', does: 'Take a battery yourself and lay its fire' }),
  Object.freeze({ id: 'hangar', label: 'Hangar', does: 'Launch in the ship’s fighter; the ship fights on without you' }),
]);
const IDS = new Set(STATIONS.map((s) => s.id));

export const stationsOf = (deck) => STATIONS.map((s) => s.id).filter((id) => deck?.stations?.[id]);

const roomOf = (deck, id) => deck?.rooms?.find((r) => r.id === id) ?? null;

export function spawnAt(deck, station) {
  if (!deck || !IDS.has(station)) return null;
  const spot = deck.stations?.[station];
  if (!spot) return deck.lift ? { room: deck.lift.room, x: deck.lift.x, z: deck.lift.z, yaw: deck.lift.yaw ?? 0, station: null } : null;
  const room = roomOf(deck, spot.room);
  if (!room) return null;
  return { room: room.id, x: spot.x ?? room.x, z: spot.z ?? room.z, yaw: spot.yaw ?? 0, station };
}

export function routeBetween(deck, from, to) {
  const a = deck?.stations?.[from]?.room;
  const b = deck?.stations?.[to]?.room;
  if (!a || !b) return [];
  if (a === b) return [a];
  const next = new Map();
  for (const d of deck.doors ?? []) {
    for (const [p, q] of [[d.a, d.b], [d.b, d.a]]) {
      if (!next.has(p)) next.set(p, []);
      next.get(p).push(q);
    }
  }
  const path = bfs(next, a, b);
  if (path) return path;
  // another deck: walk to the lift and ride it
  const toLift = deck.lift ? bfs(next, a, deck.lift.room) : null;
  return toLift ? [...toLift, b] : [];
}

// the rooms from one to another by the doors, breadth first, or null
function bfs(next, a, b) {
  const back = new Map([[a, null]]);
  const queue = [a];
  while (queue.length) {
    const here = queue.shift();
    if (here === b) break;
    for (const n of next.get(here) ?? []) if (!back.has(n)) back.set(n, here), queue.push(n);
  }
  if (!back.has(b)) return null;
  const path = [];
  for (let r = b; r !== null; r = back.get(r)) path.unshift(r);
  return path;
}
