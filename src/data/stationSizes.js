// How big a space station is, and how big its parts are, in metres on the one ruler (./hulls.js's MAP_METRE),
// in one table that the map, the dock, the inside and the stations' measure read. The owner, 2026-12-17: “these
// are not in scale at all they are so small”, “Especially if space stations are supposed to be with a bunch of
// aliens and atuff”, and “Grow stations now”; of everything made, “make sure … that things are to scale”.
//
// The rule (the stations lane's design, comment 7799185835 on #3001; the decision,
// docs/decisions/2026-12-17-a-station-is-the-size-of-who-it-holds.md):
//   a station's size is declared from who it holds (CLASSES, HOME, KIND_CLASS);
//   its parts are true and never scale (PARTS, MOUTH, HANGAR): a bigger station has more parts, never bigger ones;
//   what is walked is sized for a crowd (CROWD, holds).
// Pure data: imports nothing but ./hulls.js. Held by stationSizes.test.js, which also holds the code's hangars to it.
//
//   CLASSES → { outpost | station | hub: { range: [lo, hi] m, the longest side; holds: [lo, hi] people; source } }
//   HOME → { [home station id]: { metres, share } }: universes.js's six core stations at their declared size
//   HOME_GROWTH, HOME_RANGE, homeMetres(drawn) → the rule that made HOME's metres, and the range it states
//   KIND_CLASS → { [generated kind]: class }, classOf(kind) → its class, or null
//   PARTS → { storey, door, plate }: { metres | range, source }
//   MOUTH → { [BAY class]: { width, height, source } }, mouthFor(hull id) → its mouth by hulls.js's bayOf, or null
//   HANGAR → { freighter: { width, depth, height, pads: [r…], source } }: the room behind a freighter's mouth
//   STAND_OFF → { metres, source }: how far clear of a station's body a ship parks; HOME_BODY → { [home id]: { r, foot, top } }:
//     each home station's body, its box in its stated radius: { r, foot, top }
//   CROWD → { busy: m² a person, source }, holds(m²) → how many people a floor holds at it

import { BAY, bayOf } from './hulls';

// ── who it holds, and so how long it is ──
// Lengths against what is known: a Star Destroyer is 1,600 m (./hulls.js); the International Space Station 109 m
// holds 7; a supercarrier 333 m holds about 5,000; a town of tens of thousands stands a few kilometres across
// (Mont-Saint-Michel's island, 960 m, held 3,000 at its height; a walkable town of 30,000 is about 3 km). The ranges
// are the design's first proposal, for the owner's eye on a true-size sheet.
export const CLASSES = Object.freeze({
  outpost: Object.freeze({ range: Object.freeze([800, 1500]), holds: Object.freeze([200, 5000]), source: 'a mine, a lab, a farm, a hide-out: hundreds to a few thousand, a supercarrier’s crew to a village (the lane’s design, 7799185835)' }),
  station: Object.freeze({ range: Object.freeze([2500, 4000]), holds: Object.freeze([10000, 100000]), source: 'a trading town, a works, a garrison: tens of thousands, a market town a few kilometres across (7799185835)' }),
  hub: Object.freeze({ range: Object.freeze([6000, 10000]), holds: Object.freeze([100000, 10000000]), source: 'a port city: hundreds of thousands and more, four to six Star Destroyers long (7799185835)' }),
});

// ── the six home stations ──
// universes.js draws each at its size number times STATION (7 × HOME_SCALE × SUN_SCALE) map units in radius,
// written when every ship was scale.js's LENGTH, 0.26 units (9.6 m on today's ruler): “117 to 142 ship lengths”
// across. On 2026-12-15 the ships were made their true size (the Falcon 34.75 m, 3.6 of that ship) and the stations
// were not. A home station's declared size is the proportion to the Falcon it was drawn at to the ship: its size
// across today times mapLength('falcon') / LENGTH = (34.75 × 0.027) / 0.26. Each keeps its present share.
export const HOME_GROWTH = (34.75 * 0.027) / 0.26; // 3.6087: the Falcon over the ship the stations were drawn to
export const homeMetres = (drawn) => drawn * HOME_GROWTH;
const home = (metres, share) => Object.freeze({ metres, share });
export const HOME = Object.freeze({
  home: home(4940, 1), //       size 0.60: 1,369 m across today
  projects: home(4940, 1), //   size 0.60: 1,369 m
  experience: home(4775, 0.58 / 0.6), // size 0.58: 1,323 m
  contact: home(4611, 0.56 / 0.6), //    size 0.56: 1,278 m
  resume: home(4281, 0.52 / 0.6), //     size 0.52: 1,186 m
  terminal: home(4281, 0.52 / 0.6), //   size 0.52: 1,186 m
});
export const HOME_RANGE = Object.freeze([4250, 4950]); // metres: every home station, a town each, the system's own

// ── each generated kind (places/stationKit.js's ARCHETYPES; the plans in places/stationPlans*.js) ──
// The class goes by what the kind is, the same in every family. A mine, a farm, a lab, a pirates' rock and a
// graveyard hold a crew; a works or a yard, a garrison and a trading post hold a town.
// Ruled by the lane's manager (7799544472 on #3001): frontier a station at the top of its band, having the most
// traffic; farming an outpost, its glass up to the top of the outpost's band; no generated kind is a hub yet.
export const KIND_CLASS = Object.freeze({
  mining: 'outpost',
  farming: 'outpost',
  research: 'outpost',
  haven: 'outpost',
  grave: 'outpost',
  industry: 'station',
  military: 'station',
  frontier: 'station',
});
export const classOf = (kind) => (Object.hasOwn(KIND_CLASS, kind) ? KIND_CLASS[kind] : null);

// ── the true parts: the same on every station, whatever its size ──
export const PARTS = Object.freeze({
  storey: Object.freeze({ metres: 3.5, source: 'floor to floor in an office or a ship’s deck, 3 to 4 m (CTBUH, “Height of a storey”: 3.9 m an office, 3.1 m a home); a window row a storey apart' }),
  door: Object.freeze({ metres: 2.1, source: 'a person’s door, 2,040 to 2,100 mm (BS 4787, and IBC 2021 §1010.1.1’s 80 in, 2.03 m, at the least)' }),
  plate: Object.freeze({ range: Object.freeze([2, 3]), source: 'a plate of hull, 2 to 3 m across: a ship’s steel plate is rolled 2 to 3 m wide' }),
});

// ── a hangar's mouth, by the class of ship it takes (hulls.js's BAY: the longest hull each pad takes) ──
// A freighter's is Home's and Projects', 50 by 16 m, round the Falcon's box (34.8 × 24.8 × 6.7 m: twice its beam
// across, at an aspect of 50 : 16). A fighter's is the same rule on the X-wing's box at its true 13.4 m (13.4 × 12.0
// × 2.3 m, from public/models/galaxy/hero/xwing.glb, as the stations' measure reads it): twice its span is 24 m,
// and 24 at the freighter's aspect is 7.7, so 8 m high, 5.7 m over the fighter, which its S-foils opened stand under.
// A capital ship berths at an open arm, never a mouth: bayOf gives it 'none'.
export const MOUTH = Object.freeze({
  fighter: Object.freeze({ width: 24, height: 8, from: Object.freeze({ hull: 'xwing', span: 12.0, high: 2.3 }), source: 'twice the X-wing’s span, at the freighter mouth’s aspect' }),
  freighter: Object.freeze({ width: 50, height: 16, from: Object.freeze({ hull: 'falcon', span: 24.8, high: 6.7 }), source: 'places/home/station/home/plan.js and projects/plan.js: HANGAR.door, round the Falcon' }),
});
export const mouthFor = (id) => {
  const cls = bayOf(id);
  return Object.hasOwn(BAY, cls) ? MOUTH[cls] : null;
};

// ── the approach: where a ship parks at a station ──
// A parked ship stands STAND_OFF clear of the nearest part of the station's body, nose on its mouth (the stations
// manager's ruling, 7799935884 §3 on #3001, 2026-12-17): a true distance, never a multiple of the radius, so a
// station nine times the volume fills the frame when you arrive at it, its plates countable and its mouth in sight.
// The body is HOME_BODY's: its box as stations.js builds it (scripts/lib/stations-measure/bodies.mjs, headless,
// 2026-12-17), in its stated radius (u.size): `r` the most it reaches out level from its axis, `foot` how far its
// lowest part is under its middle, `top` how far its highest is over it (under it, negative: the Résumé's projector
// hangs below its middle). Its bay or its own hull hangs at its foot (places/homeBays.js's dropOf). A body grows with
// its station, so the shares hold at any size.
export const STAND_OFF = Object.freeze({ metres: 800, source: 'the stations manager, 7799935884 §3: a parked ship 800 m clear of the body (21.6 map units)' });
export const HOME_BODY = Object.freeze({
  home: Object.freeze({ r: 1.446, foot: 1.135, top: 1.582 }),
  experience: Object.freeze({ r: 1.021, foot: 0.334, top: 0.732 }),
  projects: Object.freeze({ r: 1.035, foot: 0.638, top: 0.777 }),
  resume: Object.freeze({ r: 0.635, foot: 0.964, top: -0.515 }),
  contact: Object.freeze({ r: 0.799, foot: 0.913, top: 0.691 }),
  terminal: Object.freeze({ r: 0.64, foot: 0.94, top: 1.104 }),
});

// ── the room behind a freighter's mouth ──
// Home's and Projects' bay (their plan.js's HANGAR, the owner 2026-12-14: “Scale the ship correctly in the
// hangars”): 72 m across, 104 m deep, 24 m high, pad 01 of 21 m radius for a freighter, 02 and 03 of 9 m for a
// fighter (places/hangarRun.js's padFor: a pad takes a hull up to its radius over FIT, 0.55, long). So pad 01 takes
// a hull of up to 38.2 m: the Falcon's 34.75 and not the Ghost's 43.9, though hulls.js's BAY.freighter is 44 (its
// test says so; the lane is told, and the code's numbers are kept).
export const HANGAR = Object.freeze({
  freighter: Object.freeze({ width: 72, depth: 104, height: 24, pads: Object.freeze([21, 9, 9]), takes: 38.2, source: 'places/home/station/home/plan.js and projects/plan.js: HANGAR' }),
});

// ── a crowd ──
// The floor a person takes in a busy concourse: the top of Fruin's walkway Level of Service C, 15 to 25 ft² a person
// (1.4 to 2.3 m²): a busy flow, speed and passing restricted. J. J. Fruin, Pedestrian Planning and Design (1971). The
// one figure for “holds” in the stations lane (its manager, 7799544472 on #3001).
export const CROWD = Object.freeze({ busy: 2.3, source: 'Fruin, Pedestrian Planning and Design (1971): walkway Level of Service C, 1.4 to 2.3 m² a person' });
export const holds = (m2) => Math.floor(m2 / CROWD.busy);
