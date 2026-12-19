// The Star Destroyer as one ship to walk: where every room of the tour sits
// inside the real hull, the people who walk it at their true sizes, and the
// lifts that make its distances walkable. Pure: plain numbers in the hull's
// own frame (lib/three/destroyer's model: metres, +y up, bow at −z 800,
// stern at +z 800). The rooms the owner made are placed whole, never resized.
//
//   PEOPLE: { vader, piett, crew } → { height, eye, stride, walk }   metres, metres a second
//   SIZES: what a person meets: a door's clear height and width, a rail's height, a seat's,
//     a console's, a stair's rise, a lift car's floor
//   ROOMS: { [id]: { at: [x, y, z], size: [w, h, d], deck, made, turn } }
//     at: the room's own origin (its floor's middle, as its builder draws it) in the hull's frame;
//     turn: how far the room's own frame is turned about the vertical against the hull's (radians,
//     three's sense; 0 for every room but the training room, whose door is in an angled wall);
//     size and off are along the hull's own axes, whatever the turn;
//     size: its width, height and depth in metres; off: where its box's middle lies from its
//     origin, on z (the bridge's origin is forward of its middle); deck: the lift stop that serves it;
//     made: 'owner' for a room he built, 'site' for one added since; sink: how far its lowest floor
//     lies under its origin (the holocomm chamber's pit, 0.9 m under its landing; 0 elsewhere)
//   HULL: the hull's box, and halfBeam(z): its half width at a station (the wedge's plan)
//   turned([x, z], turn) → [x, z]   a point of a turned room's own deck in the hull's directions
//   inHull(point) → bool; roomInHull(id) → bool: all eight corners inside the wedge's plan and the box
//   LIFTS: { [id]: { stops: [{ deck, at }], speed } }; rideSeconds(lift, from, to): a car that runs
//     down the tower and along the spine, a lobby at each room's door
//   wayBetween(a, b) → { walk: metres, ride: seconds, seconds }   by the corridors and the lifts
//   PLANNED: { portHall, starboardHall, wellGallery, visitorBay }   the bay round the hangar, as rows
//     of ROOMS' shape, planned and not built: kept out of ROOMS, which the walk, the schematic and
//     the streamer read whole, until each is drawn (docs/superpowers/specs/2026-12-17-the-bay-round-
//     the-hangar-design.md)
//   BAY: { rows, apertureZ, apertures, wellMiddle, joins, berths, player }   the bay's numbers: his
//     racks' rows, the sections' apertures onto the well, its middle, the two side doors, the 24 berths
//   launchPath(berth, mouth) → [berth, aperture, well, mouth, 400 m out] | null   hull metres; mouth is
//     the engagement's MOUTH ({ at, axis }), passed in, never copied here
//   VISITOR: { stands, faces, steps, door, row }   a visiting ship's place on the bay's pad
//   visitorPath(mouth) → [400 m out, mouth, over the well, the pad]
//   UNPLACED: rooms that are not yet at a true place, each with why (the walkable ship's open work)

import { BRIDGE_AT, GUNNERY_AT } from './bow';
import { BRIDGE_ROOM } from './bridgePlan';
import { DOOR as HOLOCOMM_DOOR, HOLOCOMM_ROOM } from './holocommPlan';

const person = (height) => Object.freeze({ height, eye: Math.round(height * 0.935 * 100) / 100, stride: Math.round(height * 0.415 * 100) / 100, walk: 1.4 });
export const PEOPLE = Object.freeze({ vader: person(2.02), piett: person(1.73), crew: person(1.8) });

export const SIZES = Object.freeze({
  door: Object.freeze({ clear: 2.1, width: 1.0 }),
  rail: 1.1,
  seat: 0.5,
  console: 0.78,
  stair: 0.18,
  lift: Object.freeze([2.4, 2.4]),
});

// The model's own box, and its plan: a wedge from the bow's point to its full beam at the stern.
export const HULL = Object.freeze({ min: Object.freeze([-485, -140.7, -800]), max: Object.freeze([485, 346.9, 800]), length: 1600 });
export const halfBeam = (z) => Math.max(0, Math.min(1, (z - HULL.min[2]) / HULL.length)) * HULL.max[0];
export const inHull = ([x, y, z]) => y >= HULL.min[1] && y <= HULL.max[1] && z >= HULL.min[2] && z <= HULL.max[2] && Math.abs(x) <= halfBeam(z);

const room = (at, size, deck, made, off = 0, turn = 0) => Object.freeze({ at: Object.freeze(at), size: Object.freeze(size), deck, made, off, turn });
export const turned = ([x, z], turn = 0) => [x * Math.cos(turn) + z * Math.sin(turn), -x * Math.sin(turn) + z * Math.cos(turn)];
// a room's box in the hull's frame: its middle on the deck's plan, its lowest floor's height, its size
export const boxOf = (r) => ({ x: r.at[0], y: r.at[1] - (r.sink ?? 0), z: r.at[2] + r.off, w: r.size[0], h: r.size[1], d: r.size[2] });
// The bridge's deck is the tower head's; the passage runs aft from its door at the same height;
// the gunnery room is in the foremost port turret's stack; the hangar's flight deck lies over the
// hull's ventral bay (the model's aperture runs z −200 … −25, its lip at y −60), flight control
// behind its aft wall.
const HANGAR_AT = [0, -52, -112];
// (the flight deck's passage stands door to door behind the hangar: the airlock's plane at 31.36 and the
// passage's forward plane, 17.99 short of its middle, a wall's depth apart)
const FLIGHTWAY_FROM = 31.36 + 0.66 + 17.99;
// (and the battery deck's behind the gunnery room's aft hatch, its plane at 6.56, the same way)
const BATTERYWAY_FROM = 6.56 + 0.66 + 17.99;
// The training room (./training.js: an eight-sided chamber, its walls' outer faces 8.71 m from its
// middle, its door in the wall that faces 3π/8 from its middle) beside the passage, through its C6
// hatch on the port wall, 4.5 m aft of the passage's middle: turned by 3π/8 so its door looks along
// the hull's +x onto the hatch (its walls then square to the hull), its door wall against the
// passage's port wall, on the passage's deck.
const TRAINING_TURN = (3 * Math.PI) / 8;
const TRAINING_OUTER = 8.71;
const CORRIDOR_AT = [BRIDGE_AT[0], BRIDGE_AT[1], BRIDGE_AT[2] + 9.5 + 18.25];
// The Emperor's holocomm chamber (./holocomm.js, the Blender export: its door in its west wall) off
// the passage's starboard wall, through its hatch 4.5 m aft of the passage's middle, opposite the
// training room's: unturned, its door looking along the hull's −x onto the hatch, the outer face of
// its vestibule (0.14 m behind its leaves' plane) against the passage's starboard wall, its landing
// on the passage's deck and its pit 0.9 m under it.
const HOLOCOMM_OUTER = -HOLOCOMM_DOOR.plane + 0.14;
export const HOLOCOMM_AT = Object.freeze([CORRIDOR_AT[0] + 2.4 + HOLOCOMM_OUTER, CORRIDOR_AT[1], CORRIDOR_AT[2] + 4.5]);
export const ROOMS = Object.freeze({
  // (the bridge runs from its windows at −12 to its door at +9.5 of its own origin)
  bridge: room([...BRIDGE_AT], [...BRIDGE_ROOM.size], 'command', 'owner', BRIDGE_ROOM.z),
  corridor: room(CORRIDOR_AT, [4.8, 3.6, 36.5], 'command', 'owner'),
  training: room([CORRIDOR_AT[0] - 2.4 - TRAINING_OUTER, CORRIDOR_AT[1], CORRIDOR_AT[2] + 4.5], [2 * TRAINING_OUTER, 11, 2 * TRAINING_OUTER], 'command', 'owner', 0, TRAINING_TURN),
  holocomm: Object.freeze({ ...room([...HOLOCOMM_AT], [...HOLOCOMM_ROOM.size], 'command', 'site'), sink: HOLOCOMM_ROOM.sink }),
  gunnery: room([...GUNNERY_AT], [11.2, 3.3, 11.2], 'battery', 'site'),
  hangar: room(HANGAR_AT, [36.8, 21.5, 60.3], 'flight', 'owner'),
  control: room([HANGAR_AT[0], HANGAR_AT[1] + 9.4, HANGAR_AT[2] + 30.7 + 3.35], [15, 3.2, 6.7], 'control', 'site'),
  // the flight deck's passage: the owner's passage placed whole again (./corridor.js's `flightway`),
  // its forward door against the hangar's aft airlock (its plane at 31.36), the deck's lift at its aft end
  flightway: room([HANGAR_AT[0], HANGAR_AT[1], HANGAR_AT[2] + FLIGHTWAY_FROM], [4.8, 3.6, 36.5], 'flight', 'owner'),
  // the battery deck's passage, the owner's placed whole again, its forward door against the gunnery
  // room's aft hatch, the deck's lift at its aft end
  batteryway: room([GUNNERY_AT[0], GUNNERY_AT[1], GUNNERY_AT[2] + BATTERYWAY_FROM], [4.8, 3.6, 36.5], 'battery', 'owner'),
});
export function roomInHull(id) {
  const r = ROOMS[id] ?? PLANNED[id];
  if (!r) return false;
  const b = boxOf(r);
  for (const sx of [-1, 1]) for (const sy of [0, 1]) for (const sz of [-1, 1]) {
    if (!inHull([b.x + (sx * b.w) / 2, b.y + sy * b.h, b.z + (sz * b.d) / 2])) return false;
  }
  return true;
}

// Rooms with no true place yet, and why: the walkable ship's open work.
export const UNPLACED = Object.freeze({
  deck: 'the command deck of the corridor kit (components/universe/aboard): a deck of its own, below the bridge',
  cockpit: 'a fighter’s own seat: it moves with its fighter, in the hangar',
});

// The lifts: a car ridden between decks, and along them. A capital ship's lift runs its shafts
// both ways, down the tower and forward along the spine, so one car goes from the passage behind
// the bridge to the turret's stack or to the hangar's own lift door. Each stop is a lobby at its
// room's door: the passage's aft end, the hatch of the gunnery room, flight control's hatch, the
// hangar's aft lift.
const stop = (deck, at) => Object.freeze({ deck, at: Object.freeze(at) });
export const LIFTS = Object.freeze({
  tower: Object.freeze({
    speed: 18,
    stops: Object.freeze([
      stop('command', [0, ROOMS.corridor.at[1], ROOMS.corridor.at[2] + 18.25]),
      // (the battery deck's lobby is at its passage's aft door)
      stop('battery', [GUNNERY_AT[0], GUNNERY_AT[1], GUNNERY_AT[2] + BATTERYWAY_FROM + 18.25]),
      // (flight control's hatch is in the booth's aft wall, 9.4 m over the flight deck: its own lobby)
      stop('control', [0, HANGAR_AT[1] + 9.4, HANGAR_AT[2] + 38.1]),
      // (the flight deck's lobby is at its passage's aft door, 36.5 m on from the hangar's airlock)
      stop('flight', [0, HANGAR_AT[1], HANGAR_AT[2] + FLIGHTWAY_FROM + 18.25]),
    ]),
  }),
});
const stopOf = (lift, deck) => LIFTS[lift]?.stops.find((s) => s.deck === deck) ?? null;
const square = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]);
// a car runs its shafts square to the hull (down, across, along), and gathers and sheds its
// speed over two seconds each: a ride is never under four
export function rideSeconds(lift, from, to) {
  const a = stopOf(lift, from), b = stopOf(lift, to);
  if (!a || !b) return Infinity;
  if (from === to) return 0;
  return square(a.at, b.at) / LIFTS[lift].speed + 4;
}

// From one room's origin to another's by the quick way: on foot to the room's own lift lobby, the
// ride, and on foot from the far lobby (a deck's passages run square to the hull). Two rooms on
// one deck are walked.
export function wayBetween(a, b, who = PEOPLE.crew) {
  const A = ROOMS[a], B = ROOMS[b];
  if (!A || !B) return null;
  const level = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[2] - q[2]);
  if (A.deck === B.deck) {
    const walk = level(A.at, B.at);
    return { walk, ride: 0, seconds: walk / who.walk };
  }
  const walk = level(A.at, stopOf('tower', A.deck).at) + level(stopOf('tower', B.deck).at, B.at);
  const ride = rideSeconds('tower', A.deck, B.deck);
  return { walk, ride, seconds: walk / who.walk + ride };
}

// The bay round the hangar, as a plan (docs/superpowers/specs/2026-12-17-the-bay-round-the-hangar-design.md,
// ruled 17 December: #3001, 7801614720, ruling 5). Nothing here is drawn: these rows stay out of ROOMS
// until each is built. On the owner's deck (y −52): a hall each side of his room, a wall's metre past his
// side walls, its fore end flush with the plane of his aperture (hangar.js's portal at room z −33); the
// well's gallery fore of the apertures; a visitor's bay fore of the well.
const APERTURE_Z = HANGAR_AT[2] - 33;
const HALL = [40.6, 22, 60];
const HALL_X = 18.4 + 1 + HALL[0] / 2;
export const PLANNED = Object.freeze({
  portHall: room([-HALL_X, HANGAR_AT[1], APERTURE_Z + HALL[2] / 2], HALL, 'flight', 'site'),
  starboardHall: room([HALL_X, HANGAR_AT[1], APERTURE_Z + HALL[2] / 2], HALL, 'flight', 'site'),
  wellGallery: room([0, HANGAR_AT[1], (APERTURE_Z - 200) / 2], [80, 22, APERTURE_Z + 200], 'flight', 'site'),
  visitorBay: room([0, HANGAR_AT[1], -225], [60, 22, 50], 'flight', 'site'),
});

// His racks' rows along his room (hangar.js's `rows`), their berths 9.78 m either side of his middle
// line; a hall's two racks stand the same 8.62 m in from its own side walls, at his pitch (12.8 m),
// its rows shifted with the hall's middle. A berth's `turn` mirrors his racks' (atan2(0.66, 0.752),
// the turn walkable() keeps round each). Her 24 are four squadrons of six; the player's craft takes the
// rack nearest the aperture (his room, port, the row at −22.2), so the squadrons read 6, 6, 6 and 5.
const ROWS = Object.freeze([-22.2, -9.4, 3.4, 16.2]);
const RACK_TURN = Math.atan2(0.66, 0.752);
const IN_FROM_WALL = 18.4 - 9.78;
const berth = (id, room, x, z, side, squadron) => Object.freeze({ id, room, at: Object.freeze([Math.round(x * 100) / 100, HANGAR_AT[1], Math.round(z * 100) / 100]), turn: side * RACK_TURN, squadron });
// Her squadrons by rack: his port rack and the halls' aftmost two berths to the port hall's side are
// the fourth (the player's craft its sixth, so it reads 5), his starboard rack and the starboard hall's
// aftmost two the first, each hall's other six the second and third.
const SQUADRONS = Object.freeze({ hangar: [3, 0], portHall: [1, 1], starboardHall: [2, 2] });
const AFT_SQUADRON = Object.freeze({ portHall: 3, starboardHall: 0 });
const SECTION_BERTHS = [
  ['hangar', HANGAR_AT[0], HANGAR_AT[2], [-9.78, 9.78]],
  ['portHall', -HALL_X, PLANNED.portHall.at[2], [-HALL[0] / 2 + IN_FROM_WALL, HALL[0] / 2 - IN_FROM_WALL]],
  ['starboardHall', HALL_X, PLANNED.starboardHall.at[2], [-HALL[0] / 2 + IN_FROM_WALL, HALL[0] / 2 - IN_FROM_WALL]],
].flatMap(([room, x0, z0, xs]) => xs.flatMap((dx, k) => ROWS.map((row, n) =>
  berth(`${room}-${k ? 'starboard' : 'port'}-${n}`, room, x0 + dx, z0 + row, k ? 1 : -1, n === ROWS.length - 1 && room in AFT_SQUADRON ? AFT_SQUADRON[room] : SQUADRONS[room][k]))));
const PLAYER = 'hangar-port-0';
export const BAY = Object.freeze({
  rows: ROWS,
  apertureZ: APERTURE_Z,
  // each section's aperture onto the well: its middle at deck height and its opening (the halls' 30 × 14 m)
  apertures: Object.freeze({
    hangar: Object.freeze({ at: Object.freeze([HANGAR_AT[0], HANGAR_AT[1], APERTURE_Z]), width: 30, height: 14 }),
    portHall: Object.freeze({ at: Object.freeze([-HALL_X, HANGAR_AT[1], APERTURE_Z]), width: 30, height: 14 }),
    starboardHall: Object.freeze({ at: Object.freeze([HALL_X, HANGAR_AT[1], APERTURE_Z]), width: 30, height: 14 }),
  }),
  wellMiddle: Object.freeze([0, HANGAR_AT[1], (APERTURE_Z - 200) / 2]),
  // a personnel door in each of his side walls, a door's size, halfway between his racks' rows at −9.4
  // and 3.4 (clear of his chests at 24 and −18): its middle in the metre of wall between his room and the hall
  joins: Object.freeze([-1, 1].map((s) => Object.freeze({
    id: s < 0 ? 'hangar-port-hall' : 'hangar-starboard-hall',
    rooms: Object.freeze(['hangar', s < 0 ? 'portHall' : 'starboardHall']),
    at: Object.freeze([s * 18.9, HANGAR_AT[1], HANGAR_AT[2] - 3]),
    out: Object.freeze([s, 0, 0]),
    half: SIZES.door.width / 2,
    clear: SIZES.door.clear,
  }))),
  berths: Object.freeze(SECTION_BERTHS),
  player: PLAYER,
});
export function launchPath(id, mouth) {
  const b = BAY.berths.find((q) => q.id === id);
  if (!b) return null;
  const out = mouth.at.map((v, i) => v + 400 * mouth.axis[i]);
  return [[...b.at], [...BAY.apertures[b.room].at], [...BAY.wellMiddle], [...mouth.at], out];
}

// A visitor's berth (ruling 5, for the characters in the open world lane): the largest HULLS row the
// bay's 44 m pad takes, standing middle on the pad facing aft (+z, towards the well), its keel on the
// deck; its crew steps out on its port side, 6 m clear of the largest hull's side, and faces the
// personnel door in the bay's aft wall onto the gallery's rim walkway.
export const VISITOR = Object.freeze({
  stands: Object.freeze([0, HANGAR_AT[1], -226]),
  faces: Object.freeze([0, 0, 1]),
  steps: Object.freeze([-14, HANGAR_AT[1], -226]),
  door: Object.freeze([-27, HANGAR_AT[1], -200]),
  row: 'ghost',
});
// It comes up through the mouth along its axis, turns over the well to face aft, and moves fore
// along the middle line, stern first, onto the pad.
export function visitorPath(mouth) {
  const out = mouth.at.map((v, i) => v + 400 * mouth.axis[i]);
  return [out, [...mouth.at], [0, HANGAR_AT[1], mouth.at[2]], [...VISITOR.stands]];
}
