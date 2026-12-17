// The ship on the universe map, as plain numbers: where it is, which way it
// points, how fast it goes, and one step of flying it. Pure (no three.js),
// so it's tested in Node; the scene copies the numbers onto the model and
// the camera.
//
// It flies like a starfighter (Battlefront's): free all the way round. Which
// way it points is `heading`, `pitch` and `bank` (orient.js: 'YXZ' angles,
// heading 0 the nose down −z, growing turning left; pitch the nose up; bank
// the roll to the right), and it turns about its own three axes: the nose
// left and right (`turn`), up and down (`climb`, nose up +) and the roll
// about it (`roll`, right +), each in the ship's own frame, so it loops,
// rolls and flies upside down, and "up" on the stick is always up on the
// screen. Input is { throttle: −1…1, turn, climb, roll: −1…1, boost, and
// the visitor's sensitivity: turnRate, pitchRate, rollRate and level (1 as
// it comes: controls.js), and `tune`, what the crew's skills and the
// ship's tiers do (outfit.js's statsOf: boost, accel, cruise, agility and level, each 1
// as it comes), and `surge`, a temporary lift to the boost and the pull-up
// on top of those (1 to 2, 1 as it comes: the galaxy's Overcharge pickup),
// after they're held to what a fit can do, so a ship with boosters has it
// too }. Each turn has a little inertia (`rate`,
// `tipRate`, `rollRate`, radians a second, easing toward what the stick
// asks), so it rolls into and out of everything rather than snapping, and
// all of it is slower the faster it goes. Let go of the roll and the nose
// and it rolls itself back upright (as quickly as `level` says; 0, never).
// It flies along its nose, so pointed up it climbs and pointed down it
// dives, faster the faster it goes; turning, it leans into the turn
// (`lean`, for the model and the camera only). It coasts to a stop, can't
// go through a planet (it bounces off) and is turned back at the edge of
// the map; near the ceiling or the floor (SHIP.ceiling above or below the
// disc) the nose comes round level in time for the speed it has, and past
// them it's eased back in. That's the authored map alone (SPACE); the open
// universe (OPEN_SPACE) has no ceiling or floor anywhere, so it flies on up
// or down for ever, and only the Rick and Morty pocket keeps a wall, a ball.
//
// Between the places (deep.js) it opens up: the boost becomes a pulse drive
// (up to SHIP.pulse, easing back as it comes up on any place, so it never
// arrives at a planet at pulse speed, but not for one it's only flying past:
// deep.js's driveOpen; and cut to the boost while hunters have it
// interdicted, `input.interdicted`: true, or how far, 0 … 1, as a battle
// holds it coming in to the fight), the brakes and the
// coasting bite harder to match, the ceiling lifts to DEEP.ceiling out of
// the home system, and the wonders out there are as solid as the planets,
// and places the autopilot can take you (GOALS: every planet and station,
// and every wonder, the nebulae too). All but the black hole, which
// swallows: touch it at any speed and that's a crash, with no bounce (the
// scene plays out the fall, and the page goes on to what's beyond it). The
// Death Star's trench lets the ship down into it, all the way round.
//
// Super speed (the nav map's, nav.js): `input.overdrive` (up to OVERDRIVE)
// pushes the pulse drive past itself, that many times as fast as far as the
// drive is open where the ship is, with the brakes, the coasting and the
// pulse drive's push that many squared as hard, so it stops in the same room
// it would have and still comes up on every place at the boost. The
// autopilot flies it (its `od`); hunters' interdiction cuts it like the rest.
// Past the pulse drive's speed with no overdrive left (the pilot took the
// stick), it falls back as hard as it's over, so it drops out of super speed
// in a second or so rather than sailing on. Over what the drive allows
// anywhere it's eased down onto it (SHIP.settle), never braked at a flat
// rate into a wall.

import { DEEP, DEEP_SOLIDS, WONDERS, driveOpen, easeOpen, gapAlong, openness, pairReach, trenchBand } from './deep';
import { SOLAR_SOLIDS } from './solarGoals';
import { STAR_HEAT } from './starHeat';
import { BODIES, EARTH, HOME_AT, HOME_RADIUS, POSITIONS, REACH, SECTORS, SECTOR_RADIUS, SUN, sectorById, sectorOf, sectorOut } from './layout';
import { MAW } from './maw';
import { SUN_SCALE } from './scale';
import { NOSE, RIGHT, UP, axisAngle, conj, forward, fromAngles, mul, normalize, rotate, toAngles, turnToward } from './orient';
import { byId } from './universes';
import { FOV } from './flight';
import { sunFor } from './lighting';
import { planetHeight } from '../../lib/flight/planetArrival';
import { EARTH_R, eclipticToMap, orbitOf } from '../../lib/space/milkyway';
import { springStep } from '../../lib/spring';
import { MAP_METRE, hullOf, mapLength, mapSpeed, massOf } from '../../data/hulls';
import { HOME_BODY, STAND_OFF } from '../../data/stationSizes';
import { mouthAt, ownBay } from './places/homeBays';
import { GLANCE, STEP, STRAFE, assistOf, coastOf, easeRate, glance, slide, strafeStep, slideOff, stepsFor, stopOf } from './handling';
import { capitalHelm, stepTurns } from './ships/capitalHelm';

// (the speeds as they were till October 2026, cruise 5.5, boost 20 and the
// pulse drive 420, got there in under a second and felt far too fast for a
// ship a quarter of a unit long: about 13 of its own lengths a second at
// cruise now, 46 at the boost)
export const SHIP = {
  cruise: 3.3, // map units a second (the ship is 0.26 long)
  boost: 12,
  pulse: 300, // the boost out in the open
  pulseAccel: 120, // map units a second, a second, getting up to it
  drop: 340, // the hardest it falls back to what the drive allows, when it's well over it (and harder past the pulse drive: out of super speed)
  settle: 8, // and short of that, how quickly it eases down onto it: the speed it's over by, this many times a second (and a little more, so it gets there)
  reverse: 1.5,
  accel: 3.6,
  brake: 10,
  coast: 1.8,
  turn: 2.0, // radians a second the nose swings left or right, at cruise and under
  turnFast: 0.6, // of that (and of the pitch and the roll), at boost speed (and a little less again at pulse speed)
  yawEase: 9, // how quickly the turn gets to the rate asked for (a second, roughly a ninth of one)
  pitch: 2.1, // radians a second the nose comes up or down, the stick all the way (a loop in three seconds)
  pitchEase: 8,
  roll: 3.4, // radians a second it rolls over
  rollEase: 10,
  level: 1.8, // radians a second, at most, it rolls itself back upright, let go
  round: 2.2, // radians a second it rounds out at, coming up on the ceiling or the floor
  radius: 0.15,
  height: 0.3, // above a planet's middle, where it parks
  lift: 7, // how quickly it's eased back in from past the ceiling or the floor
  hover: 1.5, // map units a second the autopilot can nudge it up or down, parking
  ceiling: 100 * SUN_SCALE, // how far above or below the disc it can go in the home system (147: the big ships' lanes start at 154; the sun's 110 leaves room to fly over it)
  crash: 2.4, // flying into something faster than this is a crash, not a bump
  mass: 50, // a bump's force is its speed times this: full on the hit law (lib/impact.js) just under a crash
  approach: 9, // its cruise coming in to a world to land, throttle all the way (approachAt): under what a landing allows, entry.js's ENTRY.fast
};
// How fast everything else flies for the ship's speeds: the hunters, the
// wingmen, the crews' NPCs and the battles' fighters were all tuned against
// a boost of 20, and each is that many times as quick (sides.js, wars.js,
// npcs/), so which you can outrun, and how a fight paces, stays as it was
export const PACE = SHIP.boost / 20;
// a ship's numbers at PACE: its speed and its acceleration (and any of its
// stages'), its turn and the rest as they are (so it turns as tightly for
// its speed as you do for yours)
export function paced(o) {
  const out = { ...o };
  if (typeof o.speed === 'number') out.speed = o.speed * PACE;
  if (typeof o.accel === 'number') out.accel = o.accel * PACE;
  if (Array.isArray(o.stages)) out.stages = o.stages.map(paced);
  return out;
}
export const pacedAll = (table) => Object.fromEntries(Object.entries(table).map(([k, v]) => [k, paced(v)]));

// What the skills and the tiers can do (outfit.js's statsOf: 1 each as it
// comes), held to what any ship flies with: [least, most] of each. The hangar's read-out shows
// these too (tuned), so what it says is what it flies.
// How loud a crash sounds (Comms.jsx's crashSound), 0…1, by how fast it went
// in: just over a bump is a little under half, at the boost and over is all
// of it. A crash with no speed (shot down, the sun) is as loud as it ever was.
export function crashLoud(speed) {
  if (!Number.isFinite(speed)) return 1;
  const k = (speed - SHIP.crash) / (SHIP.boost - SHIP.crash);
  return Math.min(1, Math.max(0, 0.45 + 0.55 * k));
}

// the lean's spring (step's lean, for the eye): stiffness and damping
export const LEAN = { k: 80, c: 11 };

export const TUNE = { boost: [1, 1.6], cruise: [0.9, 1.2], accel: [1, 1.8], agility: [0.6, 1.4], level: [1, 1.8] };
// A hull's own numbers (hullFlight: src/data/hulls.js's row in map units)
// as shares of the map's SHIP, for the step: { cruise, boost, accel, brake,
// turn, roll }, all 1 for none
const SAME = Object.freeze({ cruise: 1, boost: 1, accel: 1, brake: 1, turn: 1, roll: 1 });
export const hullK = (h) => (!h ? SAME : { cruise: h.cruise / SHIP.cruise, boost: h.boost / SHIP.boost, accel: h.accel / SHIP.accel, brake: h.brake / SHIP.brake, turn: h.turn / SHIP.turn, roll: h.roll / SHIP.roll });
// a crew's hull as the step flies it: its row of the table in map units (null for a kind with none)
const FLOWN = new Map();
export const hullFlight = (kind) => {
  if (FLOWN.has(kind)) return FLOWN.get(kind);
  const h = hullOf(kind);
  const out = h && Object.freeze({ capital: massOf(kind) === 'capital', helm: capitalHelm(kind), length: mapLength(kind), cruise: mapSpeed(h.cruise), boost: mapSpeed(h.boost), accel: mapSpeed(h.accel), brake: mapSpeed(h.brake), turn: h.turn, roll: h.roll });
  FLOWN.set(kind, out);
  return out;
};
// A capital ship still has its own engines when the drive opens. It takes a
// smaller share of the extra speed and builds it over a much longer burn.
// The drive helps it stop at a fifth of a fighter's rate under manual control.
const CAPITAL = { pulse: 0.4, push: 0.06, stop: 0.2, stopIn: 3, coastIn: 14 };
export const pulseLimit = (pulse, boost, hull) => hull?.capital ? boost + (pulse - boost) * CAPITAL.pulse : pulse;
export const tuned = (tune) => Object.fromEntries(Object.entries(TUNE).map(([k, [lo, hi]]) => [k, clamp(tune?.[k] ?? 1, lo, hi)]));
// super speed: how many times the pulse drive's speed, at most
export const OVERDRIVE = 3;
// how many times as fast the ship goes at a spot `open` (the drive's
// openness there) with `od` of overdrive on: all of it out in the open, and
// half of it at a place, where the drive's down (so it gets in and out of
// one quicker too); its brakes and its push are this squared, so it stops
// in the same room it would have
export const overdriveAt = (open, od) => (od > 1 ? 1 + (od - 1) * (0.5 + 0.5 * open) : 1);
export const EDGE = DEEP.edge;
const ORBIT_IN = 8; // past a planet's reach: closer than this, you're at it
const ORBIT_OUT = 14; // and you've left once you're this far
const PARK = 4; // where autopilot stops, past the planet's reach
export const PARK_GAP = { near: PARK, deep: PARK * 4, in: ORBIT_IN, out: ORBIT_OUT }; // these, and the deep stop, for a generated place (places/park.js)

export const PLANETS = BODIES.map((id) => {
  const u = byId(id);
  const place = { id, at: POSITIONS[id], r: u.size, reach: REACH[id], trench: u.trench };
  // (Earth, at the middle of the stations' ring: the autopilot goes round it as wide as it went round the home sun
  // that stood there, 110, which keeps a hop across the ring out of the room where the drive is shut)
  if (id === EARTH) place.berth = 75 * SUN_SCALE;
  const band = trenchBand(place);
  return band ? { ...place, band } : place;
});
const PLANET = Object.fromEntries(PLANETS.map((p) => [p.id, p]));

// How much of the approach speed (SHIP.approach) its cruise has at (x, y, z),
// 0 … 1: all of it from where it parks at a world with air to land in, on
// in, fading out a little further off. The worlds are drawn big (scale.js)
// and parked at past their moons, so at its cruise the last of the way in
// took eleven seconds; at the approach it's under six, and flying into the air is
// still a landing.
const LANDS = PLANETS.filter((p) => {
  const u = byId(p.id);
  return u.kind !== 'core' && !u.portal && !u.airless;
});
function approachAt(x, y, z) {
  let k = 0;
  for (const p of LANDS) {
    const d = Math.sqrt((x - p.at[0]) ** 2 + (y - p.at[1]) ** 2 + (z - p.at[2]) ** 2);
    const t = clamp((d - (p.reach + PARK + 6)) / 30, 0, 1);
    k = Math.max(k, 1 - t * t * (3 - 2 * t));
  }
  return k;
}
// what the ship can't fly through: every planet and station, the sun, and
// the wonders out in deep space
export const SOLIDS = [...PLANETS, ...SOLAR_SOLIDS, ...DEEP_SOLIDS];
export const isPlace = (id) => Boolean(PLANET[id]);
// where the autopilot can take you: the planets and stations, and out in
// deep space every wonder (a nebula, which isn't solid, is somewhere to fly
// into: its goal is its middle)
export const GOALS = {
  ...Object.fromEntries(SOLAR_SOLIDS.map((o) => [o.id, o])),
  ...Object.fromEntries(DEEP_SOLIDS.filter((o) => !o.part).map((o) => [o.id, o])),
  ...Object.fromEntries(WONDERS.filter((w) => w.solid === false).map((w) => [w.id, { id: w.id, at: w.at, r: w.r, reach: 0, deep: true }])),
  // (a binary is gone to as a pair: its middle, the point the two go round, and parked at out past either
  // sun's heat wherever it swings, starHeat.js; its suns' own solids still move and are steered round)
  ...Object.fromEntries(WONDERS.filter((w) => w.kind === 'binary').map((w) => [w.id, { id: w.id, at: w.at, r: w.r, reach: pairReach(w, STAR_HEAT.edge), deep: true }])),
  ...PLANET,
};
// (by GOALS' own keys: it's a plain object, and a word a visitor types,
// 'constructor' say, is never its prototype's)
export const goalAt = (id) => (Object.hasOwn(GOALS, id) ? GOALS[id] : null);
export const isGoal = (id) => goalAt(id) !== null;

// How far the pulse drive has opened up at (x, y, z), 0 … 1, going the way
// `f` points (a unit vector; none: as it would be going straight at the
// nearest thing). Out in deep space, deep.js's driveOpen: down coming up on
// any place, so you arrive at the boost, and open between them and past
// them. The home system's stations are close together, so there it opens
// over HOME_RAMP from each station and the sun (and the ceiling or the floor,
// climbing or diving toward one), the same way, and is down again close by
// one: a hop between two is quick, and still comes up on the next at the
// boost. It only ever opens HOME_TOP of the way there (a hop between two
// stations is a hop, not a launch), and that gives way to deep space's once
// well out past the home system (by then deep space's is open all the way
// anyway). (each with how close to its surface the drive's all the way down:
// a station's door, and well clear of the sun, which the autopilot goes round)
const HOME_RAMP = 300; // (the ship's own room to slow in, so not grown with the home system about its sun: scale.js)
const HOME_TOP = 0.4;
const HOME_BODIES = [...PLANETS.filter((p) => byId(p.id).kind === 'core').map((p) => ({ at: p.at, r: p.r, room: 8 })), { at: HOME_AT, r: 75 * SUN_SCALE, room: 20 * SUN_SCALE }]; // (a door's room is the ship's; and what stands at the ring's middle, Earth where the home sun was, keeps the room the sun had, so the drive opens between the stations as it did)
// how much of the home system's own handling there is at (x, z): 1 in it
// and out past it till deep space's drive is open all the way, then easing
// to 0. There the boost gets going harder, and the autopilot comes in to
// park quicker, to match the hops between stations (step, autopilot).
// homeAt measures it level, under the authored map's ceiling; homeAt3 (the
// open universe's, with no ceiling) as a ball round the sun, so far above
// or below home it's open space
function homeFrom(d) {
  const out = (d - DEEP.open) / DEEP.ramp;
  return out <= 0 ? 1 : out >= 1 ? 0 : 1 - out * out * (3 - 2 * out);
}
export function homeAt(x, z) {
  return homeFrom(Math.sqrt(x * x + z * z));
}
export function homeAt3(x, z, y = 0) {
  return homeFrom(Math.sqrt(x * x + y * y + z * z));
}
// (`roof`: whether the home system's ceiling and floor count; `round`: home
// as a ball, homeAt3)
export function driveAlong(x, y, z, f = null, { roof = true, round = false } = {}) {
  const o = driveOpen(x, y, z, f);
  const w = round ? homeAt3(x, z, y) : homeAt(x, z);
  if (w <= 0) return o;
  // (the home system's ceiling and floor count too, going toward one: it
  // can't go faster than it could come level by them; its gap is how far
  // along the way it's going it would reach it)
  const up = f ? f[1] * outOf(bandAt(x, y, z), y) : 1;
  let k = roof && up > 0.02 ? easeOpen((roomIn(bandAt(x, y, z), y) - 8) / up, HOME_RAMP) : 1;
  for (const b of HOME_BODIES) k = Math.min(k, easeOpen(gapAlong(x, y, z, f, b.at, b.r + b.room), HOME_RAMP));
  return Math.min(o, 1 - w * (1 - k * HOME_TOP));
}
export const driveAt = (x, y, z) => driveAlong(x, y, z);

// how high it can go at (x, z): the home system's ceiling, lifting to deep
// space's out past it; how fast its boost goes at (x, y, z): the pulse
// drive as far as it's open there (driveAt), the boost where it's down; how
// hard it brakes and coasts there (harder the more it's open, to match the
// speeds)
export function ceilingAt(x, z) {
  const k = clamp((Math.sqrt(x * x + z * z) - DEEP.system) / (DEEP.open - DEEP.system), 0, 1);
  return SHIP.ceiling + (DEEP.ceiling - SHIP.ceiling) * k * k * (3 - 2 * k);
}
// The band a point flies in: the height of its middle and how far it reaches above and below that. The flyable space
// is the band's, not a slab's, so a system that is not laid in the map's plane can have one of its own (its plane's
// tilt; the three-dimensional ceiling, docs/superpowers/landed/real-galaxy/2026-12-16-the-solar-system-at-the-
// ecliptics-real-tilt.md): the map's own band, and the Solar System's along the ecliptic.
// A band is { mid, half, up }: its middle plane's height straight over (x, z), how far it reaches either side of that
// plane along its own up (a unit vector), and that up. The map's own band is level: up is the map's.
//
// ECLIPTIC_BAND (off): the Solar System's own band besides, along the ecliptic tilted onto the map (lib/space/
// milkyway.js's eclipticToMap: its up is the ecliptic's north), through Earth and the Sun, as thick as deep space's
// and as far out as SOLAR_REACH from the Sun, past the home system's edge. Where a point is in both, it flies in the one it has more room in; in
// neither, the nearer one turns it back. It is switched on with the Solar System's tilt (step 3).
export const ECLIPTIC_BAND = true;
const LEVEL = Object.freeze([0, 1, 0]);
const ECLIPTIC_UP = Object.freeze(eclipticToMap([0, 1, 0]));
export const SOLAR_REACH = orbitOf(31); // (past Neptune's orbit, 30 AU, on the law)
const levelBand = (x, z) => ({ mid: 0, half: ceilingAt(x, z), up: LEVEL });
// (the ecliptic's middle plane goes through Earth, the map's origin: its height straight over (x, z), from its up)
const eclipticBand = (x, z) => ({ mid: -(ECLIPTIC_UP[0] * x + ECLIPTIC_UP[2] * z) / ECLIPTIC_UP[1], half: DEEP.ceiling, up: ECLIPTIC_UP });
export function bandAt(x, y, z, { ecliptic = ECLIPTIC_BAND, sun = SUN.at } = {}) {
  const level = levelBand(x, z);
  // (the home system keeps its own ceiling: the stations and Earth fly level, under SHIP.ceiling. Just past its edge
  // the ecliptic's band, deep space's thickness round a middle that climbs 1.7 a unit toward the Sun, still crosses the
  // map's own, so a ship steps from one into the other there)
  if (!ecliptic || Math.hypot(x, y, z) < DEEP.system || Math.hypot(x - sun[0], y - sun[1], z - sun[2]) > SOLAR_REACH) return level;
  const tilted = eclipticBand(x, z);
  return roomIn(tilted, y) > roomIn(level, y) ? tilted : level;
}
// (how far inside its band a point is, ceiling or floor, whichever is nearer, along the band's up: negative past it;
// and which way is out)
const across = (band, y) => (y - band.mid) * (band.up ?? LEVEL)[1];
export const roomIn = (band, y) => band.half - Math.abs(across(band, y));
export const outOf = (band, y) => (across(band, y) < 0 ? -1 : 1);
// (`boost`, a boost of its own: boosters fitted, which push the boost at home
// harder; the pulse drive out in the open is the same for everyone. `open`,
// how open the drive is, if it's known: the way the ship's going, say)
// In the home system, flying at a station or the sun, the drive opens as it
// always did but only to HOME_PULSE, not the pulse drive's speed: a hop
// between two stations is the hull's boost and a little more, tens of
// seconds (it was the pulse drive's 300 there, a hop in a second or two,
// till 2026-12-15; the owner: “the millennium falcon should not be so fast
// it goes from one planet to another in like a second”). Heading out of the
// system, at nothing of it, the pulse drive is its own: leaving for another
// is what it is for. (`home`: how much of the cap holds, homeAimed's; none
// given, none)
// The ring grew from 286 to 1,600 with the stations (2026-12-17), a hop to the next station from 204 to 1,325: the
// time is what was ruled, not the speed, so the cap is the speed that keeps it: the Falcon to the next station in
// 18.9 to 19.5 s, three along in 48 to 49 (it was 18 to 22 and 35 to 41 at 70 on the old ring), by the flight's own
// step (ship.test.js), to the park 800 m off the mouth (parkAt). 240 kept it to a park at the reach; it is 21 s and
// 54 to 58 to this one, nearer and under the station.
export const HOME_PULSE = 330;
// (how much of it at a distance `d` from the sun: all of it inside the home
// system's edge, none HOME_RAMP past it)
const homeIn = (d) => {
  const k = clamp((d - HOME_RADIUS) / HOME_RAMP, 0, 1);
  return 1 - k * k * (3 - 2 * k);
};
// how much of the home cap holds at (x, y, z) going the way `f` points: a
// station or the sun ahead (its room, and as much again, in the way), in the
// home system; `round`, home as a ball (the open universe's)
export function homeAimed(x, y, z, f, round = false) {
  const w = homeIn(round ? Math.hypot(x, y, z) : Math.hypot(x, z));
  if (w <= 0 || !f) return 0;
  for (const b of HOME_BODIES) {
    const cx = b.at[0] - x;
    const cy = b.at[1] - y;
    const cz = b.at[2] - z;
    const along = cx * f[0] + cy * f[1] + cz * f[2];
    if (along <= 0) continue;
    const miss = Math.sqrt(Math.max(0, cx * cx + cy * cy + cz * cz - along * along));
    if (miss < 2 * (b.r + b.room)) return w;
  }
  return 0;
}
const topAt = (home) => SHIP.pulse - (SHIP.pulse - HOME_PULSE) * home;
export const boostAt = (x, y, z, boost = SHIP.boost, open = driveAt(x, y, z), home = 0) => boost + Math.max(0, topAt(home) - boost) * open;
export const brakeAt = (x, y, z, open = driveAt(x, y, z)) => SHIP.brake * (1 + 14.5 * open);
const coastAt = (x, y, z, open = driveAt(x, y, z)) => SHIP.coast * (1 + 18.5 * open);
// how much of the full turn it has at a speed: all of it up to cruise,
// SHIP.turnFast of it at boost, a little less again at pulse
export const turnAt = (speed) => {
  const v = Math.abs(speed);
  const fast = clamp((v - SHIP.cruise) / (SHIP.boost - SHIP.cruise), 0, 1);
  const pulse = clamp((v - SHIP.boost) / (SHIP.pulse - SHIP.boost), 0, 1);
  return 1 - (1 - SHIP.turnFast) * fast - 0.15 * pulse;
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // to −π…π
export { forward };
// the way the ship's nose points (and so the way it's flying), a unit vector
export const noseOf = (s) => rotate(fromAngles(s.heading, s.pitch || 0, s.bank || 0), NOSE);
// the heading that points along (dx, dz)
export const headingTo = (dx, dz) => Math.atan2(-dx, -dz);

// how far past a trench's band edge a ship down in it is still held at the edge (a step's slide, at most)
const TRENCH_WALL = 1;
// in a place's trench: level with it, and along the stretch of it that's laid
export function inTrench(p, x, y, z) {
  if (!p.band || Math.abs(y - p.at[1]) >= p.band.half) return false;
  if (p.band.arc >= Math.PI) return true; // (all the way round)
  const a = Math.atan2(z - p.at[2], x - p.at[0]);
  return Math.abs(wrap(a - p.band.home)) < p.band.arc;
}

const away = (s, p) => {
  const dx = s.x - p.at[0];
  const dy = (s.y ?? SHIP.height) - p.at[1];
  const dz = s.z - p.at[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
};

// Parked a little way off a planet, facing it: on a side that's clear of
// the other planets (so being parked there is being at this one), on a
// world's day side, and as near as it can be to the side the ship comes
// from (`from`, or the camera's side of the map). A wonder out in deep space the same, further off (they're
// big), level with its middle. Null for anywhere that isn't a goal. `out`: how far from its middle, where
// a place is parked at further off than its reach (the Star Wars gate, out past its beam: nav.js's parkFor)
export function parkAt(id, from = [0, HOME_RADIUS], { out = null } = {}) {
  const p = goalAt(id);
  if (!p) return null;
  const deep = !PLANET[id];
  // a world is parked at on its day side (lighting.js), so it's seen lit,
  // not a black disc: the rim of it, coming from the night side
  const u = byId(id);
  const sun = p.solar && id !== 'sun' ? SUN.at.map((v, i) => v - p.at[i]) : !deep && u.kind !== 'core' && !u.portal ? sunFor(id) : null;
  const sl = sun ? Math.hypot(sun[0], sun[2]) || 1 : 1;
  // (`park`: a place that says how far off it is parked at itself, the Vault: deep.js's VAULT_PARK)
  const distance = out ?? p.park ?? p.reach + (deep ? PARK * 4 : PARK);
  // The ship levels off. As at a planetary jump, park above the equator
  // so the whole globe fits both the chase and the cockpit. Keep the true
  // distance at the one worldCarry.js uses to follow the moving planet.
  const d = p.solar ? distance / Math.hypot(1, planetHeight(1)) : distance;
  const y = p.at[1] + (p.solar ? planetHeight(d) : deep ? 0 : SHIP.height);
  const al = Math.hypot(from[0] - p.at[0], from[1] - p.at[2]) || 1;
  const ax = (from[0] - p.at[0]) / al;
  const az = (from[1] - p.at[2]) / al;
  let best = null;
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const x = p.at[0] + dx * d;
    const z = p.at[2] + dz * d;
    let clear = Infinity;
    for (const o of SOLIDS) if (o !== p) clear = Math.min(clear, Math.sqrt((x - o.at[0]) ** 2 + (z - o.at[2]) ** 2) - o.reach);
    const { sec, out } = sectorOut(x, z);
    const inMap = out < SECTOR_RADIUS[sec.id] + 30;
    // (clear of the others: up to 4, less the less clear it is; a spot not quite clear never outscores one that is)
    const day = sun ? (dx * sun[0] + dz * sun[2]) / sl : 0;
    const score = dx * ax + dz * az + (p.solar ? 2 * day : 0) + (4 * Math.min(clear, ORBIT_IN + 0.2)) / (ORBIT_IN + 0.2) + (inMap ? 2 : 0) + (day >= -1e-9 ? 3 : 0);
    if (!best || score > best.score) best = { score, x, z, a, heading: headingTo(-dx, -dz) };
  }
  if (u?.kind === 'core') return homeParkAt(p.at, u, Math.cos(best.a), Math.sin(best.a));
  return { x: best.x, y, z: best.z, heading: best.heading };
}

// A home station is parked at STAND_OFF clear of its body, nose on its mouth (data/stationSizes.js; the stations
// manager's ruling, 7799935884 §3 on #3001, 2026-12-17), on the side parkAt picks (dx, dz, a unit vector out from the
// station): the bay turned to face that side (homeBay.js turns it toward you), hung at the body's foot STAND_OFF under
// it, and the ship out along the mouth's face, level with it, the least way that is STAND_OFF from the mouth and from
// the body's box (HOME_BODY: `r` of the station's size level from its axis, from `foot` under its middle to `top` over
// it). The mouth is straight ahead of the nose (homeBays.js's mouthAt).
export const bodyGap = (at, u, q) => {
  const b = HOME_BODY[u.id] ?? { r: 1, foot: 1, top: 1 };
  const y = q[1] - at[1];
  const dy = Math.max(0, -b.foot * u.size - y, y - b.top * u.size);
  const dr = Math.max(0, Math.hypot(q[0] - at[0], q[2] - at[2]) - b.r * u.size);
  return Math.hypot(dy, dr);
};
export function homeParkAt(at, u, dx, dz) {
  const mouth = mouthAt(at, u.size, Math.atan2(dx, dz), ownBay(u.id), u.id);
  const clear = STAND_OFF.metres * MAP_METRE;
  const f = mouth.face;
  const q = (k) => [mouth.at[0] + f[0] * k, mouth.at[1], mouth.at[2] + f[2] * k];
  // (the least k ≥ clear whose point is clear of the body: a tenth of a unit at a time, a reach out at most)
  let k = clear;
  while (k < clear + 2 * u.size && bodyGap(at, u, q(k)) < clear) k += 0.1;
  return { x: mouth.at[0] + f[0] * k, y: mouth.at[1], z: mouth.at[2] + f[2] * k, heading: headingTo(-f[0], -f[2]) };
}

// Where a new ship can start with nowhere picked, in the Core. The fandoms are out in their neighbourhoods
// (neighbourhoods.js), a jump away. Each is { id, at, y, d }: what it starts off, the height it starts at, and how
// far from its middle (till 2026-12-17, the home system's edge on a side of its own, facing its middle).
// Since 2026-12-17 (the stations manager's ruling, 7800787589 on #3001), a new pilot starts on Home's side of the
// ring, where Home's body is HOME_START.share of the frame's height through the flight's lens (FOV): its radius over
// tan(FOV · share / 2) beyond Home, out from Earth, turned round Earth by the least that shows Earth's whole disc
// clear of Home's, facing Home. The first prompt of the universe is “Fly to Home”, so the first station in the frame
// is Home. Pilots are spread about that one point, up to HOME_START.turn further round and HOME_START.range in or
// out (homeStart's `turn` and `range`), never to another station's side. The arrival is this start
// (arrival/parks.js reads homeStart).
export const HOME_START = Object.freeze({ id: 'home', share: 0.25, turn: 0.25, range: 30 });
const startD = () => byId(HOME_START.id).size / Math.tan((FOV * Math.PI) / 180 * HOME_START.share / 2);
export const STARTS = [{ id: HOME_START.id, at: POSITIONS[HOME_START.id], y: SHIP.height, d: startD() }];
// (seen from s, how far apart Home's and Earth's middles are, less both their angular radii: over 0, Earth is clear)
function clearOfEarth(s, home, r) {
  const h = [home[0] - s[0], home[1] - s[1], home[2] - s[2]];
  const e = [HOME_AT[0] - s[0], HOME_AT[1] - s[1], HOME_AT[2] - s[2]];
  const hl = Math.hypot(...h);
  const el = Math.hypot(...e);
  const apart = Math.acos(Math.max(-1, Math.min(1, (h[0] * e[0] + h[1] * e[1] + h[2] * e[2]) / (hl * el))));
  return apart - Math.asin(Math.min(1, r / hl)) - Math.asin(Math.min(1, EARTH_R / el));
}
// The start's point: the least turn round Earth that clears Earth's disc of Home's, then `turn` (radians, 0 …
// HOME_START.turn) further round Home the same way, `range` further out from Home. → { x, y, z, heading }, facing
// Home's middle, level.
export function homeStart(turn = 0, range = 0) {
  const s = STARTS[0];
  const home = s.at;
  const r = byId(s.id).size;
  const a0 = Math.atan2(home[2], home[0]);
  const out = Math.hypot(home[0], home[2]) + s.d;
  const at = (a) => [Math.cos(a) * out, s.y, Math.sin(a) * out];
  // (the least turn, a tenth of a degree at a time, on the side away from the ring's next station either way: the
  // same, by symmetry, so the side is the one the turn below goes)
  let least = 0;
  while (least < 0.5 && clearOfEarth(at(a0 + least), home, r) <= 0) least += Math.PI / 1800;
  // (the spread goes round Home, the same way, so Home stays the share of the frame it is: round Earth it would
  // fall off as the start turns away; `range` in or out from Home)
  const s0 = at(a0 + least);
  const off = [s0[0] - home[0], s0[2] - home[2]];
  const k = (Math.hypot(...off) + range) / Math.hypot(...off);
  const c = Math.cos(turn);
  const n = Math.sin(turn);
  const x = home[0] + (off[0] * c - off[1] * n) * k;
  const z = home[2] + (off[0] * n + off[1] * c) * k;
  const y = s.y;
  return { x, y, z, heading: headingTo(home[0] - x, home[2] - z) };
}
// the near edge of the home system, facing its middle: where a ship starts
// unless told otherwise
const HOME_EDGE = { x: 0, y: SHIP.height, z: HOME_RADIUS + 1.5, heading: 0 };

// clear to start at: well inside the edge and the ceiling, out of the Maw's
// pull, and clear of everything solid (and not at any planet or station)
const clearToStart = (x, y, z) =>
  Math.hypot(x, z) < EDGE - 10 &&
  roomIn(bandAt(x, y, z), y) > 1 &&
  Math.hypot(x - MAW.at[0], y - MAW.at[1], z - MAW.at[2]) > MAW.reach + 20 &&
  SOLIDS.every((o) => Math.hypot(x - o.at[0], y - o.at[1], z - o.at[2]) > o.reach + (PLANET[o.id] ? ORBIT_OUT : 2));

// A start for a new ship: one of STARTS (`rand` picks which, and from which
// side), level with it and facing it; round to the next side along should
// that one not be clear.
export function startAt(rand = Math.random) {
  const s = STARTS[Math.min(STARTS.length - 1, Math.floor(rand() * STARTS.length))];
  if (s.id === HOME_START.id) {
    const turn = rand() * HOME_START.turn;
    const range = (2 * rand() - 1) * HOME_START.range;
    for (let i = 0; i < 24; i++) {
      const p = homeStart(turn + (i / 24) * HOME_START.turn, range);
      if (clearToStart(p.x, p.y, p.z)) return p;
    }
    return { ...HOME_EDGE };
  }
  const a0 = rand() * Math.PI * 2;
  // (off a world, on its day side, so the first thing seen is it lit; any
  // side that's clear, should none of those be)
  const u = PLANET[s.id] ? byId(s.id) : null;
  const sun = u && u.kind !== 'core' && !u.portal ? sunFor(s.id) : null;
  for (const lit of sun ? [true, false] : [false]) {
    for (let i = 0; i < 24; i++) {
      const a = a0 + (i / 24) * Math.PI * 2;
      if (lit && Math.cos(a) * sun[0] + Math.sin(a) * sun[2] < 0) continue;
      const x = s.at[0] + Math.cos(a) * s.d;
      const z = s.at[2] + Math.sin(a) * s.d;
      if (clearToStart(x, s.y, z)) return { x, y: s.y, z, heading: headingTo(s.at[0] - x, s.at[2] - z) };
    }
  }
  return { ...HOME_EDGE };
}

// A new ship: parked at a universe, or (nowhere picked) at `start`: the near
// edge of the home system facing its middle, unless it's given one (a new
// pilot's comes from startAt, so everyone starts somewhere different);
// level, and still.
export function spawn(id, start = HOME_EDGE) {
  const at = id && PLANET[id] ? parkAt(id) : start;
  return { ...at, speed: 0, vy: 0, lift: 0, pitch: 0, bank: 0, rate: 0, tipRate: 0, rollRate: 0, lean: 0, leanV: 0, edge: false };
}

// The space the ship flies in: the universe map's, as this file has it
// (its edge, its ceiling and floor, where it's open enough for the pulse
// drive, and how hard the brakes and coasting bite there; what's solid and
// where the autopilot can go). Another map brings its own, the same shape
// (the galaxy's star systems: galaxy/space.js), to step() and autopilot().
// `roof` is what turns it back above and below (none: it flies on up or
// down for ever); a space with no `roof` key has its `ceilingAt` for one
// (the galaxy's), and `ceilingAt` is also where things are placed under it
export const SPACE = { edge: EDGE, ceilingAt, roof: ceilingAt, band: bandAt, openness, driveAt, driveAlong, homeAt, homeAimed, boostAt, brakeAt, coastAt, approachAt, solids: SOLIDS, goals: GOALS };
const roofOf = (space) => ('roof' in space ? space.roof : space.ceilingAt);
// (a space's band at a point: its own, or its roof's, round the map's plane; null where it has no roof)
const bandOf = (space) => {
  const roof = roofOf(space);
  if (!roof) return null; // (a roof of none, the Expanse's: nothing above or below, whatever band it spread in)
  return space.band ?? ((x, y, z) => ({ mid: 0, half: roof(x, z) }));
};
// and the map with the Expanse past its edge (expanse/gen): nothing turns the
// ship back at the main map's edge, it flies on out into the generated
// sectors, and nothing above or below anywhere (home is a ball, homeAt3, and
// its ceiling no longer closes the drive); the Rick and Morty sector stays a
// pocket, its edge a ball and a wall from both sides (in through its
// portal, as ever)
const OPEN = { roof: false, round: true };
export const OPEN_SPACE = {
  ...SPACE,
  expanse: true,
  roof: null,
  homeAt: homeAt3,
  homeAimed: (x, y, z, f) => homeAimed(x, y, z, f, true),
  driveAlong: (x, y, z, f) => driveAlong(x, y, z, f, OPEN),
  driveAt: (x, y, z) => driveAlong(x, y, z, null, OPEN),
};
const POCKET = SECTORS.rickmorty;

// A ship's tiers (ships/profiles.js's coreStats). Its engines and its
// agility come in on the tune (`input.tune.core`: { engines, agility }, 1
// each as it comes), held to CORE_CAP, on top of what the parts do: the
// boost, the cruise and the getting up to them times the engines, the turns
// times the agility. Its pulse drive is the space's (pulsedSpace), so the
// autopilot plans its stops on it too.
// (the floors let the heaviest hull through, ships/profiles.js's Star Destroyer: 0.7 of a fighter's engines, three tenths of its turn)
export const CORE_CAP = { engines: [0.6, 1.5], agility: [0.3, 1.2] };
const cored = (core) => ({
  engines: clamp(Number.isFinite(core?.engines) ? core.engines : 1, ...CORE_CAP.engines),
  agility: clamp(Number.isFinite(core?.agility) ? core.agility : 1, ...CORE_CAP.agility),
});
// the cruise, as the step works it out for what's fitted (`tune`, the input's): the HUD's mark of a throttle set (controls.js's setThrottle)
export const cruiseOf = (tune, hull = null) => SHIP.cruise * hullK(hull).cruise * tuned(tune).cruise * cored(tune?.core).engines;
// and the boost's, as the step works it out (before a surge or the open space's drive): the HUD's top (speedLook.js's readSpeed)
export const boostOf = (tune, hull = null) => SHIP.boost * hullK(hull).boost * tuned(tune).boost * cored(tune?.core).engines;
// The pulse drive a ship's tier gives, `k` times the space's own (its
// `pulse`, SHIP.pulse where it says none: the universe map's; the galaxy's
// systems have theirs), held to PULSE_CAP: a space whose open-space speed is
// that, and whose brakes and coasting out in the open are k squared as hard,
// so it stops in about the room it always did (the overdrive's rule). What
// the tier adds comes in by the openness cubed, so where the drive's easing
// off for a place it's what it always was there, and the ship still comes up
// on every place at the speed it always did. The space itself for 1, or
// anything not a number.
export const PULSE_CAP = [0.9, 4.5];
export function pulsedSpace(space, k = 1) {
  const m = Number.isFinite(k) ? clamp(k, ...PULSE_CAP) : 1;
  if (m === 1) return space;
  const base = space.pulse ?? SHIP.pulse;
  const pulse = base * m;
  const hard = (open) => 1 + (m * m - 1) * open;
  return {
    ...space,
    pulse,
    boostAt: (x, y, z, boost = SHIP.boost, open = space.driveAt(x, y, z), home = 0) => space.boostAt(x, y, z, boost, open, home) + (pulse - base) * open ** 3 * (1 - home),
    brakeAt: (x, y, z, open = space.driveAt(x, y, z)) => space.brakeAt(x, y, z, open) * hard(open),
    coastAt: (x, y, z, open = space.driveAt(x, y, z)) => space.coastAt(x, y, z, open) * hard(open),
  };
}

// How far the ship carries on, boosting straight on, while hunters pull the
// pulse drive down over `ramp` seconds (eased in, as the scene does it), till
// it's down to the boost: where an ambush laid ahead of it has to be to
// still be ahead of it then (hunterRules.js's entryPoint, `lead`)
export function holdReach(s, { ramp = 2, solids = SOLIDS, space = SPACE, dt = 1 / 30 } = {}) {
  let ship = s;
  let gone = 0;
  for (let t = 0; t < ramp + 1; t += dt) {
    const p = Math.min(1, t / ramp);
    ship = step(ship, { throttle: 1, boost: true, interdicted: p * p * (3 - 2 * p) }, dt, solids, space).ship;
    gone += Math.abs(ship.speed) * dt;
    if (p >= 1 && ship.speed <= SHIP.boost * 1.6 + 0.5) break;
  }
  return gone;
}

// One step of `dt` seconds. Returns the new ship and what happened on the
// way: { type: 'bump', id, hard, speed, force, at, normal }, { type: 'crash', id, at: [x, y, z],
// normal: [x, y, z], speed, swallowed? } (into something too fast, or into
// something that swallows at any speed: the scene plays it out) and
// { type: 'edge' } (at the edge, the ceiling or the floor).
// `solids` is what it can bump into (everything on the map, unless a test
// says otherwise; one with `face(dir)`, a lone rock, is met at its drawn face
// inside its ball, nearThings.js's); `space`, where it flies (SPACE, unless
// it's another map's).
// (A frame longer than the runtime's cap, 0.05 s, is flown as that many
// steps, up to handling.js's STEP.most: a slow device's ship keeps the wall
// clock, as the worlds and the stations do.)
export function step(s, input, dt, solids = SOLIDS, space = SPACE) {
  const n = stepsFor(dt);
  if (n === 1) return stepOnce(s, input, clamp(dt, 0, STEP.each), solids, space);
  const each = Math.min(dt, STEP.most) / n;
  let out = stepOnce(s, input, each, solids, space);
  // (and how far its nose came round over them all, `spun`, as its rates had it: controls.js's pointStep takes it off a drag's aim)
  const spun = { yaw: out.ship.rate * each, pitch: out.ship.tipRate * each };
  for (let i = 1; i < n; i++) {
    const next = stepOnce(out.ship, input, each, solids, space);
    out = { ship: next.ship, events: out.events.concat(next.events) };
    spun.yaw += next.ship.rate * each;
    spun.pitch += next.ship.tipRate * each;
  }
  out.ship.spun = spun;
  return out;
}
// the least a worn system leaves of a speed or a turn, whatever the input says (shipDamage.js's floors are above it)
const WORN_LEAST = 0.4;
// a capital helm's share of its turn: the fit's and the crew's agility, what battle damage has left
// of it, and the visitor's sensitivity, against the crew's tier 1 for the hull (capitalHelm.js)
export const helmAgility = (input, helm) => ((tuned(input.tune).agility * cored(input.tune?.core).agility * clamp(input.worn?.turn ?? 1, WORN_LEAST, 1)) / helm.agility) * clamp(input.turnRate ?? 1, 0.25, 3);
function stepOnce(s, input, dt, solids, space) {
  const events = [];
  // (the flight assist, handling.js: all of it unless the input says)
  const assist = assistOf(input);
  const stop = stopOf(input, assist);
  const throttle = clamp(input.throttle || 0, -1, 1);
  const turn = clamp(input.turn || 0, -1, 1);
  const climb = clamp(input.climb || 0, -1, 1);
  const roll = clamp(input.roll || 0, -1, 1);
  // what's fitted (held to what any fit can do)
  const tune = tuned(input.tune);
  const core = cored(input.tune?.core);
  const surge = clamp(input.surge ?? 1, 1, 2);
  // (the hull flown: its own cruise, boost, push, brakes and turns, from
  // the hulls' table, as shares of the map's SHIP; none, SHIP's own)
  const hull = hullK(input.hull);
  const capital = input.hull?.capital;
  // (what battle damage has left of it, lib/combat/flight/shipDamage.js's effectsOf: its speed and push with the
  // engines, its turn and roll with the wings; held to what that rule can ask, so nothing else can stop a ship)
  const worn = input.worn;
  const wornSpeed = clamp(worn?.speed ?? 1, WORN_LEAST, 1);
  const wornAccel = clamp(worn?.accel ?? 1, WORN_LEAST, 1);
  const boost = SHIP.boost * hull.boost * tune.boost * surge * core.engines * wornSpeed;
  const cruise = SHIP.cruise * hull.cruise * tune.cruise * core.engines * wornSpeed;
  const accelK = hull.accel * tune.accel * surge * core.engines * wornAccel;
  const agileK = tune.agility * core.agility * clamp(worn?.turn ?? 1, WORN_LEAST, 1);
  // (the pulse drive's top, its push and its fall back past it: the space's, a tier's)
  const pulse = space.pulse ?? SHIP.pulse;
  const turnK = clamp(input.turnRate ?? 1, 0.25, 3) * agileK * hull.turn;
  const pitchK = clamp(input.pitchRate ?? 1, 0.25, 3) * agileK * hull.turn;
  const rollK = clamp(input.rollRate ?? 1, 0.25, 3) * tune.agility * core.agility * clamp(worn?.roll ?? 1, WORN_LEAST, 1) * hull.roll;
  const levelK = clamp(input.level ?? 1, 0, 3) * tune.level;
  // how far it's held down (hunters' interdiction, a battle), and how open
  // the drive is the way it's going (another map's space: where it is)
  const held = input.interdicted === true ? 1 : clamp(Number(input.interdicted) || 0, 0, 1);
  const f0 = noseOf(s);
  const openAt = (x, y, z) => (space.driveAlong ? space.driveAlong(x, y, z, f0) : space.driveAt(x, y, z)) * (1 - held);
  const open = openAt(s.x, s.y, s.z);
  // (super speed: all of it, times the overdrive here; and the brakes and the push, that squared)
  const od = 1 + (clamp(input.overdrive ?? 1, 1, OVERDRIVE) - 1) * (1 - held);
  const odV = overdriveAt(open, od);
  const odK = odV * odV;
  const aimed = space.homeAimed ? space.homeAimed(s.x, s.y, s.z, f0) : 0; // (at a station or the sun, at home: HOME_PULSE)
  const limit = pulseLimit(space.boostAt(s.x, s.y, s.z, boost, open, aimed), boost, input.hull) * odV;
  // (the approach to a world only with the throttle all the way on: part throttle is the cruise's share, as anywhere)
  const near = !capital && space.approachAt ? space.approachAt(s.x, s.y, s.z) * clamp((throttle - 0.75) / 0.25, 0, 1) : 0;
  const top = input.boost && throttle > 0 ? limit : cruise + Math.max(0, SHIP.approach - cruise) * near;
  const reverse = capital ? Math.min(SHIP.reverse, cruise * STRAFE.share) : SHIP.reverse;
  const want = throttle > 0 ? throttle * top : throttle * reverse;
  // what the drive allows a step ahead, where it's going: never more than
  // that (so it eases onto the limit as it closes, rather than overshooting
  // it and being pulled back)
  const [ax, ay, az] = [s.x + f0[0] * s.speed * dt, s.y + f0[1] * s.speed * dt, s.z + f0[2] * s.speed * dt];
  const ahead = openAt(ax, ay, az);
  const next = pulseLimit(space.boostAt(ax, ay, az, boost, ahead, aimed), boost, input.hull) * overdriveAt(ahead, od);
  const target = Math.min(want, next);
  const faster = Math.abs(target) > Math.abs(s.speed) && Math.sign(target) !== -Math.sign(s.speed);
  let accel;
  // (a capital coming down from past its own speed under the drive's retros: they carry it all the way to what it asked for)
  let retro = false;
  if (faster) {
    // The short hop's extra thrust and early pulse are for small craft.
    // A capital ship needs the whole opening to reach its full push.
    const home = capital ? 0 : space.homeAt(s.x, s.z, s.y);
    const push = capital ? CAPITAL.push * open : Math.min(1, open * 3);
    const drive = want > boost + 1 ? SHIP.pulseAccel * (pulse / SHIP.pulse) * push : 0;
    accel = input.boost ? (SHIP.accel * 1.8 * (1 + home) * accelK + drive) * odK : SHIP.accel * (1 + near) * accelK;
  } else {
    // slowing. What the drive takes off, past what it allows the way it's
    // going (coming up on a place at pulse speed, turning toward one, held
    // down): it eases down onto it, the further over the harder (up to
    // SHIP.drop, and as hard as it ever did past the pulse drive's speed: out
    // of super speed), keeping up with it as it closes ahead. And what the
    // pilot's slowing takes off (the brakes, or coasting): never less, over
    // the limit or not
    const over = Math.max(0, s.speed - limit);
    const past = Math.max(1, s.speed / pulse) ** 2;
    const closing = dt > 0 ? Math.max(0, limit - next) / dt : 0;
    const drive = over > 0 || want >= next ? Math.min(SHIP.drop * past, over * SHIP.settle * past + 20) + closing : 0;
    // The autopilot reserves the map's full stopping power (stopFrom).
    // Under manual control the capital's retros must beat its coasting,
    // even with the assist all the way up and the pulse drive fully open.
    const stopping = capital && !input.autopilot ? CAPITAL.stop : 1;
    const brake = capital ? Math.max(hull.brake, stopping) : hull.brake;
    const own = want >= next ? 0 : (throttle === 0 ? space.coastAt(s.x, s.y, s.z, open) * coastOf(assist) * stopping : space.brakeAt(s.x, s.y, s.z, open) * brake) * odK;
    // A capital at its own speed, flown by hand, uses its own retros and its
    // own coasting wherever it is: out in the open the drive's would stop a
    // hull that takes seconds to gather way in a frame, the hop. Coming down
    // from past its own speed, the drive's retros carry on to the end.
    retro = capital && (Math.abs(s.speed) > boost || !!s.retro);
    const gentle = capital && !input.autopilot && !retro && own > 0;
    accel = Math.max(drive, gentle ? (throttle === 0 ? (boost / CAPITAL.coastIn) * coastOf(assist) : boost / CAPITAL.stopIn) : own);
  }
  const speed = s.speed + clamp(target - s.speed, -accel * dt, accel * dt);
  retro = retro && speed !== target && speed * s.speed > 0;

  // the turns, about the ship's own axes, each toward the rate the stick
  // asks for (less of it the faster it goes), with a little inertia either
  // way. Let go of the roll and the nose and it rolls back upright, by the
  // shorter way round (less the nearer straight up or down the nose is,
  // where upright means nothing)
  const agile = turnAt(speed);
  const ease = (from, to, k) => easeRate(from, to, k, stop, dt); // (braked coming to rest, with the assist)
  const pitch0 = s.pitch || 0;
  const bank0 = s.bank || 0;
  // (a capital's yaw and pitch are its helm's, ships/capitalHelm.js: a few degrees a second at most,
  // built up and wound down over its true seconds, the crew's agility and the visitor's sensitivity
  // a share on top, and no other easing: one inertia; its roll keeps the levelling below. The
  // Destroyer's are the one ship's, given as input.helmMotion: ships/flownHelm.js)
  const helm = input.hull?.helm;
  const turned = helm && stepTurns({ yawRate: s.rate || 0, pitchRate: s.tipRate || 0 }, { yaw: -turn, pitch: climb }, helm, dt, { agility: helmAgility(input, helm), motion: input.helmMotion });
  const rate = turned ? turned.yawRate : ease(s.rate || 0, -turn * SHIP.turn * turnK * agile, SHIP.yawEase * Math.sqrt(turnK));
  const tipRate = turned ? turned.pitchRate : ease(s.tipRate || 0, climb * SHIP.pitch * pitchK * agile, SHIP.pitchEase * Math.sqrt(pitchK));
  const free = (1 - Math.abs(roll)) * (1 - Math.abs(climb)) ** 2;
  const upright = -clamp(bank0 * 2, -1, 1) * SHIP.level * levelK * free * Math.cos(pitch0) ** 2;
  const rollRate = ease(s.rollRate || 0, roll * SHIP.roll * rollK * agile + upright, SHIP.rollEase);
  let q = fromAngles(s.heading, pitch0, bank0);
  const spin = Math.sqrt(tipRate * tipRate + rate * rate + rollRate * rollRate);
  if (spin > 1e-9) q = normalize(mul(q, axisAngle([tipRate / spin, rate / spin, -rollRate / spin], spin * dt)));

  // turned back at the edge: the nose comes round toward the middle (of
  // the sector it's in, by where it is in all three: layout.js's SECTORS,
  // each with an edge of its own; the main one's is space.edge, level, and
  // the Rick and Morty pocket's a ball round its middle, so over or under
  // it is out of it; a position that isn't a number keys no sector, and
  // reads as the main map's rather than throwing)
  const sec = sectorById(sectorOf(s.x, s.y, s.z)) ?? SECTORS.main;
  const [ox, oy, oz] = sec.origin;
  const ball = sec.id === POCKET.id;
  const out = Math.hypot(s.x - ox, ball ? s.y - oy : 0, s.z - oz);
  const edgeR = sec.id === 'main' ? (space.expanse ? Infinity : space.edge) : sec.edge;
  if (out > edgeR - 2) {
    const k = clamp((out - (edgeR - 2)) / 2, 0, 1);
    const f = rotate(q, NOSE);
    const level = Math.hypot(f[0], f[2]);
    // (a ball's: straight back at its middle; a level edge's: level toward
    // it, climbing or diving as it was)
    const to = ball ? [-(s.x - ox) / out, -(s.y - oy) / out, -(s.z - oz) / out] : [(-(s.x - ox) / out) * level, f[1], (-(s.z - oz) / out) * level];
    q = turnToward(q, to, 2.2 * dt * k);
  }

  // the ceiling and the floor, where the space has a roof (none: it flies
  // on up or down for ever): going out toward one, the nose is never
  // steeper than it could still round out from by then at the speed it has
  // (so it comes round level in time), and past one it's pointed back in
  const band = bandOf(space);
  const y0 = s.y;
  const here = band ? band(s.x, y0, s.z) : null;
  const side = here ? outOf(here, y0) : y0 < 0 ? -1 : 1;
  const room = here ? roomIn(here, y0) : Infinity;
  const bandUp = here?.up ?? LEVEL; // (the band's own up: the map's, or a tilted system's)
  // (a vector with its part along the band's up taken out: level, in the band's own plane)
  const inPlane = (v) => {
    const d = v[0] * bandUp[0] + v[1] * bandUp[1] + v[2] * bandUp[2];
    return [v[0] - bandUp[0] * d, v[1] - bandUp[1] * d, v[2] - bandUp[2] * d];
  };
  if (here && speed > 0.05) {
    const f = rotate(q, NOSE);
    const steep = Math.asin(clamp((f[0] * bandUp[0] + f[1] * bandUp[1] + f[2] * bandUp[2]) * side, -1, 1)); // how steeply it's going out
    const most = room <= 0 ? -0.2 : Math.acos(clamp(1 - (room * SHIP.round) / speed, -1, 1));
    if (steep > most) {
      // round out the way it's already pointing (pointed straight out, the
      // way its top faces: the way a pull on the stick would take it), level in the band's plane
      let h = inPlane(f);
      if (Math.hypot(...h) < 0.05) {
        h = inPlane(rotate(q, UP));
        if (Math.hypot(...h) < 1e-6) {
          const [fx, fz] = forward(s.heading);
          h = inPlane([fx, 0, fz]);
        }
      }
      const hl = Math.hypot(...h);
      const c = Math.cos(most);
      const sn = Math.sin(most) * side;
      const to = [(h[0] / hl) * c + bandUp[0] * sn, (h[1] / hl) * c + bandUp[1] * sn, (h[2] / hl) * c + bandUp[2] * sn];
      q = turnToward(q, to, 6 * dt);
    }
  }
  let { heading, pitch, bank } = toAngles(q);
  let f = rotate(q, NOSE);

  // past the ceiling or the floor (coming home from deep space, say, where
  // they're far higher) it's eased back in; parking, the autopilot can nudge
  // it up or down a little
  const lift0 = s.lift || 0;
  const back = room < 0 ? -side * Math.max(1.5, -room * 1.2) : clamp(input.hover || 0, -1, 1) * SHIP.hover;
  const push = SHIP.lift * (room < 0 ? 1 + 3 * open : 1) * dt; // (quicker easing back in from past the ceiling where the drive's open; a parking nudge is a nudge)
  let lift = lift0 + clamp(back - lift0, -push, push);

  // (the way it's going: along the nose, and with less of the assist a slide across it, handling.js; and
  // the strafe asked for, along its own right, kept apart from the slide and reported inside it)
  const right0 = rotate(fromAngles(s.heading, s.pitch || 0, s.bank || 0), RIGHT);
  const side0 = s.side || 0;
  const drift = side0 ? [(s.slip?.[0] || 0) - right0[0] * side0, (s.slip?.[1] || 0) - right0[1] * side0, (s.slip?.[2] || 0) - right0[2] * side0] : s.slip;
  const slip = [0, 0, 0];
  const along = slide(drift, f0, f, speed, assist, dt, slip);
  let strafeV = strafeStep(side0, input.strafe, (capital ? cruise : SHIP.cruise) * STRAFE.share * agile, stop, dt);
  if (capital) {
    const change = SHIP.accel * accelK * dt;
    strafeV = side0 + clamp(strafeV - side0, -change, change);
  }
  if (strafeV) {
    const right = rotate(q, RIGHT);
    for (let i = 0; i < 3; i++) slip[i] += right[i] * strafeV;
  }
  // (the lift, a parking nudge or the ease back in, is along the band's up: the map's, or a tilted system's)
  let x = s.x + (f[0] * along + lift * bandUp[0] + slip[0]) * dt;
  let y = s.y + (f[1] * along + lift * bandUp[1] + slip[1]) * dt;
  let z = s.z + (f[2] * along + lift * bandUp[2] + slip[2]) * dt;
  let v = along;
  const r = Math.hypot(x - ox, ball ? y - oy : 0, z - oz);
  const roomAfter = band ? roomIn(band(x, y, z), y) : Infinity; // (how far inside its band this frame lands)
  // (out in the Expanse, the Rick and Morty pocket's edge is a wall, a ball: how far this frame lands from its middle)
  const pocket = sec.expanse ? [x - POCKET.origin[0], y - POCKET.origin[1], z - POCKET.origin[2]] : null;
  const pr = pocket ? Math.hypot(...pocket) : Infinity;
  const wall = POCKET.edge + 2;
  let edge = s.edge && (r > edgeR - 1 || roomAfter < 1 || pr < wall + 1); // clears once well back inside, or off the pocket's wall
  if (r > edgeR) {
    x = ox + (x - ox) * (edgeR / r);
    if (ball) y = oy + (y - oy) * (edgeR / r);
    z = oz + (z - oz) * (edgeR / r);
  }
  if (r > edgeR) {
    if (!edge) events.push({ type: 'edge' });
    edge = true;
  } else if (roomAfter < 0) edge = true; // (eased back from the ceiling or the floor without a word)
  // (kept off the pocket's wall, out along the line from its middle)
  if (pocket && pr < wall) {
    const [px, py, pz] = pocket;
    x = POCKET.origin[0] + (pr > 1e-9 ? px / pr : 1) * wall;
    y = POCKET.origin[1] + (pr > 1e-9 ? py / pr : 0) * wall;
    z = POCKET.origin[2] + (pr > 1e-9 ? pz / pr : 0) * wall;
    if (!edge) events.push({ type: 'edge' });
    edge = true;
  }

  // off a planet, never through it: out along the line from its middle,
  // whichever way the ship came at it (from the side, from above or below).
  // A solid with a trench round its middle (the Death Star) lets the ship
  // down into it, as far as its floor, along the stretch that's laid
  let touch = null; // (what it's up against this step, if anything: a bump is told as it first meets it)
  for (const p of solids) {
    // (a trench's walls are solid: a ship down in it, below the rim, that slides past the band's edge is held
    // at the edge, not thrown up through the wall onto the hull)
    if (p.band && Math.abs(y - p.at[1]) >= p.band.half && Math.abs(y - p.at[1]) < p.band.half + TRENCH_WALL && Math.hypot(x - p.at[0], y - p.at[1], z - p.at[2]) < p.r && inTrench(p, x, p.at[1], z)) {
      y = p.at[1] + Math.sign(y - p.at[1]) * p.band.half * (1 - 1e-6);
    }
    let min = (p.band && inTrench(p, x, y, z) ? p.band.floor : (p.meet ?? p.r)) + SHIP.radius; // (`meet`: a station that is its own hangar, met by its hull)
    const dx = x - p.at[0];
    const dy = y - p.at[1];
    const dz = z - p.at[2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d >= min) continue;
    // (a lone rock or shard: inside its ball, the face it's drawn with, the way the ship is from its middle,
    // nearThings.js's solid's face(): a ship meets the rock it sees, and parks off it, places/park.js)
    if (p.face && d > 1e-6) {
      min = p.face([dx / d, dy / d, dz / d]) + SHIP.radius;
      if (d >= min) continue;
    }
    const [nx, ny, nz] = d > 1e-6 ? [dx / d, dy / d, dz / d] : [-f[0], -f[1], -f[2]];
    x = p.at[0] + nx * min;
    y = p.at[1] + ny * min;
    z = p.at[2] + nz * min;
    const ahead = f[0] * nx + f[1] * ny + f[2] * nz; // < 0: the nose is into it
    const fwd = -(ahead * v + ny * lift); // speed toward the planet, along the nose
    const into = fwd + Math.max(0, -(slip[0] * nx + slip[1] * ny + slip[2] * nz)); // (and sliding into it)
    if (p.swallow) {
      // the black hole: nothing bounces off it. Touching it at any speed
      // is the fall (the scene takes it from here)
      events.push({ type: 'crash', id: p.id, at: [x, y, z], normal: [nx, ny, nz], speed: Math.max(0, into), swallowed: true });
      continue;
    }
    // (up against it the step before too: pressed into it, not meeting it)
    const pressed = s.touch === p.id;
    touch = p.id;
    if (into > 0) {
      // too fast is a crash (the scene plays it out); otherwise a bump, told
      // once as it meets it: held pressed against it, the throttle on, is
      // neither, however hard the throttle pushes
      if (!pressed && into > SHIP.crash) events.push({ type: 'crash', id: p.id, at: [x, y, z], normal: [nx, ny, nz], speed: into });
      else if (!pressed && into > GLANCE.quiet) events.push({ type: 'bump', id: p.id, hard: into > SHIP.crash * 0.55, speed: into, force: into * SHIP.mass, at: [x, y, z], normal: [nx, ny, nz] });
      // slantwise it glances off along it; steeper, a little bounce back;
      // pressed against it, it's worked round along it (handling.js's glance)
      if (fwd > 0) {
        const g = glance(f, [nx, ny, nz], v, { pressed, dt });
        v = g.speed;
        if (g.to) {
          q = turnToward(q, g.to, g.turn);
          ({ heading, pitch, bank } = toAngles(q));
          f = rotate(q, NOSE);
        }
      }
      if (lift * ny < 0) lift = 0;
      slideOff(slip, [nx, ny, nz]);
      // (strafing into it: the strafe stops there, what's left of the slide bounced as the slide is)
      if (strafeV) {
        const r1 = rotate(q, RIGHT);
        if ((r1[0] * nx + r1[1] * ny + r1[2] * nz) * strafeV < 0) strafeV = 0;
      }
    }
  }

  // it leans into the turn it's actually making (so it rolls in and out
  // with the inertia), more the faster it goes: for the eye, on top of
  // the roll that's really there
  const steer = clamp(-rate / (SHIP.turn * agile), -1, 1);
  // (on a spring, lib/spring.js: a little past and back, as a weight would;
  // LEAN's k and c give the old ease's pace, 1/6 s, with ζ about 0.6)
  const [lean, leanV] = springStep(s.lean || 0, s.leanV || 0, steer * (0.25 + 0.45 * clamp(Math.abs(v) / SHIP.cruise, 0, 1)), LEAN.k, LEAN.c, dt);
  const vy = f[1] * v + lift + slip[1];
  return { ship: { x, y, z, heading, pitch, bank, speed: v, vy, lift, rate, tipRate, rollRate, lean, leanV, edge, slip, side: strafeV, touch, retro }, events };
}

// The universe the ship is at, if any. Once at one, it stays at it until
// it's clearly left, so the panel doesn't flicker at the edge.
export function orbiting(s, current, arrived = null) {
  const jumped = arrived?.orbit && PLANET[arrived.id];
  if (jumped && away(s, jumped) < arrived.orbit + (current === jumped.id ? ORBIT_OUT : ORBIT_IN)) return jumped.id;
  if (current && PLANET[current] && away(s, PLANET[current]) < PLANET[current].reach + ORBIT_OUT) return current;
  let best = null;
  let bd = Infinity;
  for (const p of PLANETS) {
    const d = away(s, p) - p.reach;
    if (d < ORBIT_IN && d < bd) {
      best = p.id;
      bd = d;
    }
  }
  return best;
}

// How fast it can be going and still stop by `park`, `far` away, at 0.7 of
// its brakes: the brakes all the way there count (harder where the drive's
// open, between stations as out in deep space; weaker where something holds
// the drive down, `hold`), not just where it is now
// (`od`, the overdrive: a number, or what it is at (x, z, y) on the way)
function stopFrom(s, park, far, space = SPACE, od = 1, hold = null) {
  const N = 8;
  const py = park.y ?? SHIP.height;
  const step = Math.max(0, far - 0.3) / N;
  let v2 = 0;
  for (let i = 0; i < N; i++) {
    const k = (i + 0.5) / N; // from the stop back toward the ship
    const [x, y, z] = [park.x + (s.x - park.x) * k, py + (s.y - py) * k, park.z + (s.z - park.z) * k];
    const h = hold ? clamp(hold(x, y, z), 0, 1) : 0;
    const o = space.driveAt(x, y, z) * (1 - h);
    const odHere = typeof od === 'function' ? od(x, z, y) : od;
    v2 += 2 * 0.7 * space.brakeAt(x, y, z, o) * (odHere > 1 ? overdriveAt(o, 1 + (odHere - 1) * (1 - h)) ** 2 : 1) * step;
  }
  return Math.sqrt(v2);
}

const NO_SOLIDS = [];

// A stop (`park`) out of the way of the big ships moving through
// (`moving`, solids): one that's come down on it pushes it out level from
// its middle (as wide as it is at the stop's height, as the autopilot reads
// a solid), to a unit past where the autopilot steers clear of it (so it
// can settle there); facing the way it did. The stop itself when none has.
export const clearOf = (r) => r + SHIP.radius + Math.max(1, r * 0.3) + 1; // how far off a moving solid's middle a stop is left be
export function clearPark(park, moving) {
  let p = park;
  for (const o of moving) {
    const py = p.y ?? SHIP.height;
    const need = clearOf(o.r);
    const dy = py - o.at[1];
    const rr = need * need - dy * dy;
    if (rr <= 0) continue;
    const dx = p.x - o.at[0];
    const dz = p.z - o.at[2];
    const d = Math.sqrt(dx * dx + dz * dz);
    const wide = Math.sqrt(rr);
    if (d >= wide) continue;
    const [ux, uz] = d > 1e-6 ? [dx / d, dz / d] : [1, 0];
    p = { ...p, x: o.at[0] + ux * wide, z: o.at[2] + uz * wide };
  }
  return p;
}

// The stick that points the nose along `dir` (a unit vector, the map's
// axes): the turn and the tip it's off by in the ship's own frame (with a
// touch of damping, so their inertia doesn't swing it past), and the roll
// back upright. The autopilot steers with it, and so does anything else
// that flies the ship somewhere for a while (entry.js's descent into a
// planet's air).
function stickToward(s, dir) {
  const q = fromAngles(s.heading, s.pitch || 0, s.bank || 0);
  const b = rotate(conj(q), dir);
  const yaw = Math.atan2(-b[0], -b[2]); // > 0: off to the left
  const tip = Math.atan2(b[1], Math.sqrt(b[0] * b[0] + b[2] * b[2])); // > 0: above the nose
  return {
    turn: clamp(-yaw * 2.5 + (s.rate || 0) * 0.1, -1, 1),
    climb: clamp(tip * 2.5 - (s.tipRate || 0) * 0.1, -1, 1),
    roll: clamp(-(s.bank || 0) * 1.5 * Math.cos(s.pitch || 0), -1, 1),
    stop: 0, // (its own easing, unbraked: what it was tuned on, handling.js)
  };
}

// Flying itself to a universe (or a wonder out in deep space): the input for
// this step, and whether it's there (parked, facing it, level with it,
// upright). It points the nose the way it wants to go with the stick, as a
// pilot would (rolling itself upright as it goes), steers round any planet
// in the way (as if each went all the way up and down: it changes height as
// it goes, so it never cuts across one from above), and never goes faster
// than it can brake from by the time it's there (so a trip out to a wonder
// is on the pulse drive, and the last stretch is gentle). `park` is where
// it's going, worked out once when the trip starts; `space` where it flies
// (SPACE, the universe map's, unless it's another map's: then `park` is
// that map's to give). `od`, super speed: the overdrive it flies on (1, none).
// `hold`, if anything holds the drive down on the way ((x, y, z) → 0 … 1: a
// battle's, as step's input.interdicted has it), so it plans its stop with
// the brakes it will have. `moving`: the big ships moving through (the
// frame's solids past the map's own: a capital that's dropped in, the
// sector fleet, the big traffic, the Interdictor), steered round as the
// planets are, and its stop moved out of any that's come down on it
// (clearPark). A capital ship needs its own length clear of a station
// (holdOff.js) both to steer away from one and to stop at the next.
export function autopilot(s, id, park = GOALS[id] && parkAt(id, [s.x, s.z]), space = SPACE, od = 1, hold = null, moving = NO_SOLIDS, hull = null) {
  const p = space.goals[id];
  if (!p || !park) return { input: { throttle: 0, turn: 0 }, done: true };
  park = clearPark(park, moving);
  const solids = moving.length ? [...space.solids, ...moving] : space.solids;
  // (a hop between two of the home system's stations is no quicker on it:
  // none. Coming home on it, it fades out as the ship comes in to the home
  // system, and the stop is planned for that, not for the overdrive's brakes
  // all the way in)
  const odMax = clamp(od, 1, OVERDRIVE);
  const odFor = space.homeAt(park.x, park.z, park.y ?? SHIP.height) >= 1 ? (x, z, y) => 1 + (odMax - 1) * (1 - space.homeAt(x, z, y)) : () => odMax;
  od = odFor(s.x, s.z, s.y);
  const tx = park.x - s.x;
  const tz = park.z - s.z;
  const dist = Math.sqrt(tx * tx + tz * tz);
  // up or down to the planet's height (and no lower or higher than it can
  // go here, where the space has a roof: the home system's floor and
  // ceiling are near)
  const band = bandOf(space);
  const at = band ? band(s.x, s.y, s.z) : null;
  const ty = (at ? clamp(park.y ?? SHIP.height, at.mid - at.half + 2, at.mid + at.half - 2) : (park.y ?? SHIP.height)) - s.y;
  if (dist < 0.4 && Math.abs(ty) < 0.4) {
    // there: stop, level off and turn to face it (nudged up or down the last little bit)
    const face = wrap(park.heading - s.heading);
    const [fx, fz] = forward(park.heading);
    const done = Math.abs(face) < 0.08 && Math.abs(s.speed) < 0.25 && Math.abs(ty) < 0.25 && Math.abs(s.vy || 0) < 0.3 && Math.abs(s.pitch || 0) < 0.1 && Math.abs(s.bank || 0) < 0.1;
    return { input: { autopilot: true, throttle: 0, ...stickToward(s, [fx, 0, fz]), hover: clamp(ty * 3 - (s.vy || 0), -1, 1) }, done };
  }
  // toward the parking spot, steering round anything the straight line
  // would clip (further ahead the faster it goes, and harder the closer it
  // is), on the side the ship already passes it. What's well above or below
  // the ship's height isn't in the way: a body counts by its width at that
  // height
  const ux = tx / dist;
  const uz = tz / dist;
  let dx = ux;
  let dz = uz;
  const look = 5 + Math.abs(s.speed) * 1;
  const widthAt = (o) => {
    const dy = o.at[1] - s.y;
    const clearance = hull?.capital && !o.ship && o.r > 0 ? hull.length : SHIP.radius;
    const rr = ((o.berth ?? o.r) + clearance + 0.5) ** 2 - dy * dy;
    return rr > 0 ? Math.sqrt(rr) : 0;
  };
  // A solar park is well clear of the target, on its lit side. Coming
  // from the night side, the planet itself can be in the way.
  for (const o of solids) {
    if (o.id === id && !o.solar) continue;
    const r = widthAt(o);
    if (r <= 0) continue;
    const ox = o.at[0] - s.x;
    const oz = o.at[2] - s.z;
    const along = ox * ux + oz * uz;
    // (in its own radii, so a world counts like a moon: within one of it,
    // it's minded however slowly the ship's going, or slowing for it would
    // put it out of mind, and the nose straight back on it)
    const gap = (Math.sqrt(ox * ox + oz * oz) - r) / Math.max(4, r);
    if (along < -r || along > dist + r || (along > look + r && gap > 1)) continue; // behind, past the stop, or not yet
    const cross = ox * uz - oz * ux; // > 0: it's to the left of the line
    const clear = r + SHIP.radius + Math.max(1, r * 0.3);
    if (Math.abs(cross) > clear) continue;
    const k = ((clear - Math.abs(cross)) / clear) * (1.6 + 3 * clamp(1 - gap, 0, 1));
    const side = Math.sign(cross) || 1;
    dx += -side * uz * k;
    dz += side * ux * k;
  }
  // and anything the way it's actually pointing, while it swings round at
  // speed (it turns wide when fast): out to where it could stop, and a bit
  const [hx, hz] = forward(s.heading);
  const held = hold ? clamp(hold(s.x, s.y, s.z), 0, 1) : 0;
  const odHeld = 1 + (od - 1) * (1 - held);
  const here = space.driveAt(s.x, s.y, s.z) * (1 - held);
  const brakes = space.brakeAt(s.x, s.y, s.z, here) * (odHeld > 1 ? overdriveAt(here, odHeld) ** 2 : 1);
  const stopping = (s.speed * s.speed) / (2 * brakes) + 3;
  let danger = false;
  for (const o of solids) {
    if (o.id === id && !o.solar) continue;
    const r = widthAt(o);
    if (r <= 0) continue;
    const ox = o.at[0] - s.x;
    const oz = o.at[2] - s.z;
    const along = ox * hx + oz * hz;
    if (along < 0 || along > stopping + r) continue;
    const cross = ox * hz - oz * hx;
    const clear = r + SHIP.radius + Math.max(0.8, r * 0.2);
    if (Math.abs(cross) > clear || along > stopping + Math.sqrt(clear * clear - cross * cross)) continue; // (where it points comes within that before it could stop: not a giant beside it, ship.giant.test.js)
    danger = true;
    const side = Math.sign(cross) || 1;
    dx += -side * hz * 2.5;
    dz += side * hx * 2.5;
  }
  // the way to go: round what's in the way, and up or down to its height
  // on the way, mostly early (aiming at a point further up or down than it
  // is), easing in. Under a roof, no steeper than 1.2 radians; with none,
  // nearly straight up or down (a stop far above or below is climbed to, not
  // circled under: at 1.2, over it, its nose is never on the way, and it
  // weaves round under it at cruise)
  const hl = Math.hypot(dx, dz) || 1;
  const steepest = band ? 1.2 : 1.5;
  const rise = clamp(Math.atan2(ty * 2.5 - (s.vy || 0) * 0.4, Math.max(dist, 1)), -steepest, steepest);
  const dir = [(dx / hl) * Math.cos(rise), Math.sin(rise), (dz / hl) * Math.cos(rise)];
  const nose = rotate(fromAngles(s.heading, s.pitch || 0, s.bank || 0), NOSE);
  const off = Math.acos(clamp(nose[0] * dir[0] + nose[1] * dir[1] + nose[2] * dir[2], -1, 1));
  // no faster than it can brake from by the stop (gently, over the last
  // bit); slow for sharp turns, and hard for anything dead ahead within
  // stopping distance (something merely in the way of the straight line is
  // steered round at speed)
  const distance = Math.hypot(dist, ty);
  const far = hull?.capital && p.r > 0 ? clamp(away(s, p) - p.r - hull.length, 0, distance) : distance;
  // (the drive the way it's pointing: a place it's only flying past doesn't slow it)
  const open = (space.driveAlong ? space.driveAlong(s.x, s.y, s.z, nose) : space.driveAt(s.x, s.y, s.z)) * (1 - held);
  const odV = overdriveAt(open, odHeld);
  const vmax = Math.min(stopFrom(s, park, far, space, odFor, hold), (0.9 + 1.5 * space.homeAt(s.x, s.z, s.y)) * odV * far + 0.3);
  const brake = (off > 1.1 ? 0.15 : 1) * (danger ? 0.12 : 1);
  const drive = hull?.capital ? hull : SHIP;
  const aimed = hull?.capital && space.homeAimed ? space.homeAimed(s.x, s.y, s.z, nose) : 0;
  const limit = pulseLimit(space.boostAt(s.x, s.y, s.z, drive.boost, open, aimed), drive.boost, hull) * odV;
  const top = Math.min(vmax, limit) * brake;
  // flat out (the pulse drive, out in the open) once it's pointed right and
  // nothing's dead ahead
  const boost = !danger && top > drive.cruise && off < 0.25;
  const throttle = clamp(top / (boost ? limit : drive.cruise), 0.12, 1);
  return { input: { autopilot: true, throttle, ...stickToward(s, dir), boost, ...(od > 1 ? { overdrive: od } : {}) }, done: false };
}
