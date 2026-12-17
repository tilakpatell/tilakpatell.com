// Where each universe sits on the map, and how to step between them. Pure:
// the 3D scene, the SVG mini-map and the world pages' links all use it.
//
// Earth sits in the middle of the disc (x, z) with the site's own pages as
// stations on a ring round it: the home system, HOME_RADIUS across, in the
// Core (sector 0, 0, 0), where every new pilot starts. The fandoms are
// planets out in the Expanse, in neighbourhoods one to three and a half
// sectors away (neighbourhoods.js), each at its neighbourhood's centre plus
// its own offset: getting there is a jump (trips.js), and a fight
// (hunters.js). That is where each is laid. A fandom's world whose ring fits
// goes round its star from there on the shared clock (systems.js,
// worldsNow.js), so POSITIONS is where each is now and LAID where it was put.
//
// The map has sectors: the main one (the Core and everything round it)
// and the Rick and Morty sector, a region of space of its own far past the
// main map's rim (SECTORS.rickmorty.origin), with the Citadel at its middle
// (deep.js) and the show's worlds (universes.js's MOONS) on a spiral of its
// own round it, a thousand and more units apart. Everything stays on plain
// map coordinates (a sector's body is its origin plus where it sits in it),
// so flight, landings and the autopilot work the same anywhere; what's
// per-sector is the edge the ship's turned back at (ship.js) and the chart.

import { MOONS, UNIVERSES, byId } from './universes';
import { memberAt } from './neighbourhoods';
import { HOME_SPREAD, ROCK_SCALE, SPREAD, SUN_SCALE } from './scale';
import { parseSectorKey, sectorAt, sectorCentre, sectorKey } from '../../lib/space/address';
import { EARTH_R, bodyRadius, eclipticToMap, moonOrbitOf, orbitOf, starRadius } from '../../lib/space/milkyway';
import { HOME_GROWTH } from '../../data/stationSizes';

const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // ≈ 137.5°
// the Rick and Morty sector's worlds round its middle, on a golden-angle spiral, each the other side of the plane
// from the one before: drawn at their own worlds' sizes (universes.js's MOONS, 2026-12-16), each keeps three reaches
// clear (worldRings.test.js), about 970 for two neighbours, which a step of 510 out and 920 up or down holds while the
// furthest stays inside the sector's edge
const SECTOR_FIRST = 900;
const SECTOR_STEP = 510;
const SECTOR_HEIGHT = 460;
// the home system's sizes grow together by scale.js's HOME_SPREAD (the
// stations themselves by HOME_SCALE, universes.js); the sun and the ring
// round it more, all of it grown again about the sun by SUN_SCALE, so the sun
// is bigger than any world (2026-12-09). The ring stood 1.87 of the sun's
// radius out till 2026-12-12; the owner: "make it so the home sector is
// further from the sun". It was 2.6 of the sun's radius out (RING_WAS) till
// 2026-12-17, when the stations grew to their true size and the ring went out
// to 1,600 by the sky's rule (SKY_MOST, below); before that, by a rule:
// every station's whole reach, and a ship parked off it on the sun's side,
// out past where the corona starts to fade (CORONA's fade of its reach, 2.2
// radii), and so past the star's hot zone (starHeat.js's 1.3 radii) by 0.9
// of a radius more. With the biggest reach (37) and a park's gap (ship.js's PARK, 4)
// that is 2.57 radii; 2.6 is the next tenth. HOME_OUT is how much further out
// the ring is than it was, and the belt and the system's edge move out by it
// too (scale.test.js and homeRing.test.js hold every rule, proofs/Proofs/
// HomeRing.lean proves them; decisions/2026-12-12-the-home-ring-out-of-the-suns-glow.md)
export const CORONA = Object.freeze({ reach: 4, fade: 0.55 }); // sun.js's corona: its reach in the sun's radii, and the share of it where it starts to fade
// (the home ring's unit: the radius the home sun had while it stood at the ring's middle, 110. The belt and the
// system's edge are still stated in it; the Sun's own size is the law's, below)
const RING_UNIT = 75 * SUN_SCALE;
// the ring of 2026-12-12 to 2026-12-17: 2.6 of the unit (286), laid when the stations were drawn to a ship a quarter
// of a unit long. What stood off it (the belt's band, the system's edge) keeps its distance from the ring in the
// stations' own widths: that distance times HOME_GROWTH, as the stations grew (2026-12-17)
const RING_WAS = 2.6 * RING_UNIT;
// what the ring was laid clear of: the old home sun's glow, 2.2 of its radii (242). It is Earth at the ring's middle
// now, and the same clear room is past all Earth reaches (its air, and where a ship counts as at it) by half again
export const RING_CLEAR = CORONA.fade * CORONA.reach * RING_UNIT;
export const HOME_OUT = RING_WAS / (140 * SUN_SCALE); // how much further out the ring of 2026-12-12 was than that of 2026-12-09 (1.39): the belt's sowing and the far stars' reach are stated by it

export const ORDER = UNIVERSES.map((u) => u.id);

// The sectors: where each one's middle is, and how far out from it the ship
// is turned back. Anything further than SECTOR_SPLIT down -z is the Rick and
// Morty sector's (the main map's edge is 54,000 out, the sector's 6,000 round
// its origin, 66,000 down: the line runs halfway between the two edges). The
// sector keeps its own layout (it's a pocket universe reached by portal);
// only its origin moved out with the main map's spread, keeping the 6,000
// between the two edges.
export const SECTORS = {
  main: { id: 'main', origin: [0, 0, 0], edge: 9000 * SPREAD, name: 'Deep space' },
  rickmorty: { id: 'rickmorty', origin: [0, 0, -66000], edge: 6000, name: 'The Central Finite Curve' },
};
const SECTOR_SPLIT = (-SECTORS.main.edge + SECTORS.rickmorty.origin[2] + SECTORS.rickmorty.edge) / 2;
// Past both edges is the Expanse (expanse/gen): a grid of generated sectors,
// each 'E:sx,sz' on the middle layer, 'E:sx,sz,sy' above or below it
// (lib/space/address.js). Inside an edge it's that edge's sector, as it
// always was; the Rick and Morty sector is its own pocket, walled from the
// Expanse round it (ship.js), so only what's inside its edge (a ball) is its own.
const RM = SECTORS.rickmorty;
export const sectorOf = (x, y, z) => {
  if (z < SECTOR_SPLIT && Math.hypot(x - RM.origin[0], y - RM.origin[1], z - RM.origin[2]) <= RM.edge + 1) return 'rickmorty';
  const at = sectorAt(x, y, z);
  if (at[0] === 0 && at[1] === 0 && at[2] === 0 && Math.hypot(x, z) <= SECTORS.main.edge + 1) return 'main';
  return sectorKey(...at);
};
export const inExpanse = (id) => typeof id === 'string' && id.startsWith('E:');
// the map's own sector for a point: the Rick and Morty pocket, or the main
// map's everywhere else (the Expanse is charted, sided and crewed as the
// main map is: what goes by sector inside the edges reads this)
export const mapSectorOf = (x, y, z) => (sectorOf(x, y, z) === 'rickmorty' ? 'rickmorty' : 'main');
// a sector by id: one of SECTORS, or an Expanse sector (no edge: it goes on);
// null for anything else, an 'E:' key nothing parses among them (ids come
// in off the network too, so junk is no sector rather than the origin's)
export const sectorById = (id) => SECTORS[id] ?? (inExpanse(id) ? expanseSector(id) : null);
function expanseSector(id) {
  const at = parseSectorKey(id);
  return at && { id, origin: sectorCentre(...at), edge: Infinity, name: id, expanse: true };
}
// a point given in a sector's own frame, in the map's
export const inSector = (sector, [x, y, z]) => {
  const o = SECTORS[sector].origin;
  return [o[0] + x, o[1] + y, o[2] + z];
};
// how far (x, z) is out from its sector's middle, level, and that sector
export function sectorOut(x, z) {
  // (sectorOf's keys are all known; only a position that isn't a number
  // keys none, and that reads as the main map's rather than throwing)
  const sec = sectorById(sectorOf(x, 0, z)) ?? SECTORS.main;
  return { sec, out: Math.hypot(x - sec.origin[0], z - sec.origin[2]) };
}

// Home is the centre of the station ring. Solar orbits and illumination
// use SUN.at, while station visits and existing saves keep this origin.
export const HOME_AT = Object.freeze([0, 0, 0]);
// The Sun: Earth's orbit away on the law every system is drawn on (lib/space/milkyway.js: 150,000), and the law's
// size (1,437). In the ring's own plane, which is the ecliptic's.
export const SUN = { at: Object.freeze(eclipticToMap([-orbitOf(1), 0, 0]).map((v) => v + 0)), r: starRadius(1) }; // (one orbit off, the ecliptic tilted onto the map: milkyway.js's eclipticToMap)
// Earth: the `travel` world, at home, the middle of the stations' ring
export const EARTH = 'travel';
// the Moon: its size and its way out from Earth on the same law
export const MOON = Object.freeze({ id: 'moon', name: 'The Moon', r: bodyRadius(0.2727), out: moonOrbitOf(EARTH_R, 60.34) });

// how far a universe's moons, rings and orbiting things reach from its centre
export const REACH = Object.fromEntries([...UNIVERSES, ...MOONS].map((u) => [u.id, u.size * (u.reach ?? (u.kind === 'core' ? 2.0 : 1.9))]));

// The stations' ring, by what the eye reads (the stations manager's ruling, 7799935884 on #3001, 2026-12-17): from
// anywhere a ship parks at a home station, no body of the sky is wider than SKY_MOST, a fist at arm's length, what
// the eye takes for a far body and not a near small one. A ship parked at a station is within its reach and a park's
// gap of its middle (PARK_NEAR, ship.js's PARK), so it is at least RING − that from Earth, and at least RING − that −
// the Moon's orbit from the Moon; a ball of radius r at d is 2·asin(r / d) wide. The ring is the least that holds both,
// rounded up to ten (1,600: the Moon asks for 1,596.5, Earth for 1,129). homeRing.test.js holds it on the real
// constants; proofs/Proofs/HomeRing.lean proves the bound (sky_far).
export const SKY_MOST = (10 * Math.PI) / 180;
export const PARK_NEAR = 4; // (ship.js's PARK: homeRing.test.js holds them equal)
const STATION_REACH = Math.max(...UNIVERSES.filter((u) => u.kind === 'core').map((u) => REACH[u.id]));
const far = (r) => r / Math.sin(SKY_MOST / 2); // (how far off a ball of radius r is SKY_MOST wide)
export const RING_LEAST = Object.freeze({ earth: far(EARTH_R) + STATION_REACH + PARK_NEAR, moon: MOON.out + far(MOON.r) + STATION_REACH + PARK_NEAR });
export const RING = Math.ceil(Math.max(RING_LEAST.earth, RING_LEAST.moon) / 10) * 10; // the stations' ring (1,600: 59 km on the ruler)
export const RING_OUT = RING / RING_UNIT; // (the ring in its old unit: 14.55)
// (a distance that stood `d` from the old ring's middle, kept as far from the ring in the stations' widths)
const offRing = (d) => RING + (d - RING_WAS) * HOME_GROWTH;

// the asteroid belt, round the outside of the stations; `grow`, how much
// bigger its rocks are drawn than a band's are (scale.js's ROCK_SCALE: belt.js
// sows the square of it fewer). Moved out with the ring by HOME_OUT, across
// and all, as thick as it was (scene.js sows HOME_OUT squared more), its
// height as it was: its inside the stations' reach again past theirs
// No belt is drawn round Earth any more (2026-12-16: the main belt is round the Sun, between Mars and Jupiter,
// mainBeltDraw.js). HOME_BAND is the ring the home belt was, kept as a band's shape: the belt code's tests and checks
// sow it (belt.js, beltFines.js, beltCells.js), and the home layout's tests hold the stations clear of where it was.
export const HOME_BAND = { at: HOME_AT, inner: offRing(130 * HOME_SPREAD * SUN_SCALE * HOME_OUT), outer: offRing(185 * HOME_SPREAD * SUN_SCALE * HOME_OUT), height: 16 * HOME_SPREAD * SUN_SCALE, grow: ROCK_SCALE };
// the overview's edge: what it frames round Earth (Earth, the Moon, the stations and room past them), where the home
// belt's edge was, so the frame is as it was (flight.js's overviewPose)
export const OVERVIEW_EDGE = HOME_BAND.outer;
// the local view: Earth, the stations and the belt (what the overview shows)
export const HOME_RADIUS = offRing(230 * HOME_SPREAD * SUN_SCALE * HOME_OUT); // (3,013: it was 678)
// the rim: a wide, thin ring of ice rocks right round the outside of the
// map, out past every world and wonder and short of the edge (belt.js draws
// it as a second belt; nothing's solid out there)
export const RIM = { inner: 8000 * SPREAD, outer: 8600 * SPREAD, height: 60 };


const core = UNIVERSES.filter((u) => u.kind === 'core');
const fandoms = UNIVERSES.filter((u) => u.kind !== 'core');
export const POSITIONS = Object.fromEntries([
  ...core.map((u, i) => {
    const a = (i / core.length) * Math.PI * 2 + Math.PI / 2; // Home nearest the camera
    return [u.id, [RING * Math.cos(a), 3 * SUN_SCALE * Math.sin(i * 2.1), RING * Math.sin(a)]];
  }),
  // (each in its neighbourhood: neighbourhoods.js, which has every one)
  ...fandoms.map((u) => [u.id, u.id === EARTH ? [...HOME_AT] : memberAt(u.id)]),
  // the Rick and Morty sector's worlds, on its own spiral round the Citadel
  ...MOONS.map((m, i) => {
    const r = SECTOR_FIRST + SECTOR_STEP * i;
    const a = i * GOLDEN + 0.9;
    return [m.id, inSector(m.sector, [r * Math.cos(a), SECTOR_HEIGHT * (i % 2 ? 1 : -1), r * Math.sin(a)])];
  }),
]);
// Where each was laid: POSITIONS as it is written above, kept apart and frozen.
// A world that goes round its star (systems.js) has its place in POSITIONS
// moved, in its own array, by the shared clock (worldsNow.js), so whatever
// holds that array holds where the world is now; LAID is where it is at the
// clock's start, the point its ring goes through, for whatever must not move
// with it (the ring itself, the generator's keep-outs, a fixture).
export const LAID = Object.freeze(Object.fromEntries(Object.entries(POSITIONS).map(([id, at]) => [id, Object.freeze([...at])])));
// everything the ship can set down on or dock at: the map's order, then the moons
export const BODIES = [...ORDER, ...MOONS.map((m) => m.id)];

// which sector each body is in
export const SECTOR_OF = Object.fromEntries(BODIES.map((id) => [id, byId(id).sector ?? 'main']));

// The Core's extent: how far out the hand-made map reached before the
// fandoms moved out to their neighbourhoods (the furthest fandom, then).
// Frozen as a number: the Expanse's old middle layer keeps clear of it
// (expanse/gen/sector.js, fingerprinted), and the mini-map, the lanes and
// the chart's home view keep their scale. The wonders left round the Core
// are inside it.
export const MAP_RADIUS = 35862.144;
// and how far out the furthest hand-made place reaches, for what frames them all
export const UNIVERSE_RADIUS = Math.max(...ORDER.map((id) => Math.hypot(POSITIONS[id][0], POSITIONS[id][2]) + REACH[id]));
// and each sector's, round its own middle (the chart's scale in it)
export const SECTOR_RADIUS = Object.fromEntries(
  Object.values(SECTORS).map((sec) => [sec.id, sec.id === 'main' ? MAP_RADIUS : Math.max(...BODIES.filter((id) => SECTOR_OF[id] === sec.id).map((id) => Math.hypot(POSITIONS[id][0] - sec.origin[0], POSITIONS[id][2] - sec.origin[2]) + REACH[id]))]),
);

const step = (id, by) => {
  const i = ORDER.indexOf(id);
  if (i < 0) return by > 0 ? ORDER[0] : ORDER[ORDER.length - 1];
  return ORDER[(i + by + ORDER.length) % ORDER.length];
};
export const next = (id) => step(id, 1);
export const prev = (id) => step(id, -1);

// A route param to a universe id, or null (the overview) for anything else.
export const parseId = (param) => (typeof param === 'string' && byId(param) ? param : null);

// The next universe after `id` that has a world page of its own (after a
// moon of the Rick and Morty sector, the one after its crew's).
export function nextWorld(id) {
  let at = byId(id)?.crew ?? id;
  for (let n = 0; n < ORDER.length; n++) {
    at = next(at);
    if (byId(at).world) return byId(at);
  }
  return byId(ORDER[0]);
}

// A key in the map's focus group → the universe it moves to, or undefined
// when the key isn't one of ours (so it's left alone).
export function keyStep(key, id) {
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowUp':
      return prev(id);
    case 'ArrowRight':
    case 'ArrowDown':
      return next(id);
    case 'Home':
      return ORDER[0];
    case 'End':
      return ORDER[ORDER.length - 1];
    default:
      return undefined;
  }
}
