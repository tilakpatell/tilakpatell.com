// The universe map's scale against the ship, in one place.
//
// LENGTH: how long a ship is drawn, in map units (shipModels.js builds every
// hull to it; the HUD's ship-lengths are counted in it). SHIP_SIZE, below, is
// how many of it each ship you fly is long.
//
// HOME_SCALE: how much bigger the home system's stations are drawn against
// the ship than they were on 2026-10-05, when Home was 32 ship lengths
// across and read as a toy beside a parked Falcon. At 3 it is 97 across.
// The rest of the home system (the sun, the stations' ring, the belt, its
// edge) grows by the cube root, HOME_SPREAD: a station then takes
// HOME_SCALE^(2/3) more of the view from any spot in the system, the sun
// keeps its place against the ring (so its corona and light fall on the
// stations as before), and the system doesn't stretch so far that the
// stations shrink to specks across it.
//
// The range that works is about 1 to 3.5: a station must stay smaller than
// the smallest world, and the sun under the ship's ceiling (scale.test.js
// checks both). SUN_SCALE, below, grows the whole system again about its sun. Rerun ship.test.js and nav.test.js on any change: the
// autopilot's hops, and the super-speed trip home, fly through this system.
//
// WORLD_SCALE: the same for the fandoms' planets, so the sizes stay in
// order with the stations grown: a ship, a station (84 to 97 ship lengths),
// a world (about six times a station across: 540 to 680 ship lengths), a
// deep-space star bigger again. It was 3 (360 to 450) till 2026-12-08, the
// owner's “increase the size proportionally … we want it big”: half again,
// as far as the deep-space wonders but two (Glacia and the Twins, grown with
// it, deep.js) already stood a fifth past the biggest world; past it most of
// the stars would have to grow too. Only the planets' radius grows: where they
// sit (layout.js), the Star Wars gate (its own size), the people on foot
// (foot.js's METRE) and the ship stay as they were; on foot the ground is
// the planet itself, so it just curves away more gently. A world must stay
// smaller than every deep-space star (scale.test.js).
//
// SPREAD: how much further apart the places are than they were on
// 2026-10-07, when every one sat within 9,000 of the home sun and the camera
// saw all of them from anywhere: the map read as one galaxy seen whole. Four
// (2026-10-07) put the nearest fandom 27 s of free flight from home at the
// pulse drive; six (2026-10-09, the owner's "more distant", 1.5 times that)
// puts it about 40 s out and the far ones minutes away: the jump (nav.js) is
// the way across. Eight made free flight a chore. Six once pushed the far rim
// past what the far impostors handled; the far stars and landmarks
// (farStars.js, landmarks.js) that replaced them draw on the sky by
// direction, so distance costs them nothing. Only the gaps grow: the places
// themselves, the home system and the Rick and Morty sector's own layout stay
// as they are (the sector itself moves out with the edge: layout.js).
//
// (One import, the hulls' table, which imports nothing: everything sized by it imports this, never the other way.
// universes.js writes HOME_SCALE, SUN_SCALE, WORLD_SCALE and SPREAD out as numbers instead, so
// the prerender can load it in Node; scale.test.js keeps them the same.)

import { mapLength } from '../../data/hulls';

export const LENGTH = 0.26;
// SHIP_SIZE: how many of LENGTH each ship you fly is long: its true length
// from the hulls' table (src/data/hulls.js), so every ship is to one scale
// (the orchestrator's ruling, 2026-12-15: one mechanism, true size, no
// exception). Everything sized to the ship reads it (sizeOf): the hull's fit
// (shipModelsCore.js's pivot), the chase camera's distance and its aim
// (flightRig.js), the wake behind the engines (shipExhaust.js), the ball that
// hides a flare behind the hull and where it stands parked (scene.js,
// foot.js). The Falcon is 3.6, the X-wing 1.4, the RV 0.85, the cruiser
// 0.62; the Star Destroyer 166, a 1.6 km ship that docks, lands and threads
// the trench in nothing (it holds off and sends a shuttle: scene.js). It was
// 1 for the four and 3.5 for the Destroyer till then. A garage build is 1.
export const SHIP_SIZE = Object.freeze(Object.fromEntries(['cruiser', 'xwing', 'falcon', 'rv', 'destroyer'].map((k) => [k, mapLength(k) / LENGTH])));
export const LAUNCH_SHIP_SIZE = Object.freeze(Object.fromEntries(['tieadvanced', 'tie', 'interceptor'].map((k) => [k, mapLength(k) / LENGTH])));
export const sizeOf = (kind) => (typeof kind === 'string' && Object.hasOwn(SHIP_SIZE, kind) ? SHIP_SIZE[kind] : typeof kind === 'string' && Object.hasOwn(LAUNCH_SHIP_SIZE, kind) ? LAUNCH_SHIP_SIZE[kind] : 1);
// How the chase camera frames a ship beside what its size alone would set (flightRig.js's chaseViewOf): `reach`
// times as far back, and its aim `rise` times as far over the ship. A fighter is 1 and 1. By its size alone the Star
// Destroyer was framed as a fighter is, four lengths off with the aim well over it: a small dagger low in the view,
// its stern behind the flight panel at 720 px high. The owner, 2026-12-14: “Bring the camera closer for driving
// star destroyer”. So it is flown from 0.62 of that distance, some two and a half lengths, where its stern is
// about 400 px across, and the aim comes down onto the hull itself (no height over it), which lifts the whole
// ship into the middle of the view with its bells clear of the panel (at 0.58 and a little height they still
// stood behind its top edge, seen in a browser).
export const CHASE_FIT = Object.freeze({ destroyer: Object.freeze({ reach: 0.62, rise: 0 }) });
const FIGHTER_FIT = Object.freeze({ reach: 1, rise: 1 });
export const chaseFitOf = (kind) => (typeof kind === 'string' && Object.hasOwn(CHASE_FIT, kind) ? CHASE_FIT[kind] : FIGHTER_FIT);
export const HOME_SCALE = 3;
export const HOME_SPREAD = Math.cbrt(HOME_SCALE);
export const WORLD_SCALE = 4.5;
export const SPREAD = 6;
// SUN_SCALE: the home system grown about its sun, all of it alike: the sun
// (75 to 110), the stations' ring and the stations on it, the belt, the
// system's edge, its ceiling and the big ships' lanes over it (and the phone
// out past the belt, till it went to the Vault, 2026-12-13: phone.js). The worlds grew half again (WORLD_SCALE, 2026-12-08)
// and the home sun, held by its ring and the ceiling, stayed smaller than
// them; the owner, 2026-12-09: “if the home sun needs to be bigger then make
// it bigger and spread out the other worlds”. At 110 it is a fifth past the
// biggest world, as every star is. Grown alike, every proportion inside the
// system holds: the ring 1.87 of the sun out, past its brightest glow; a
// station as big across the gap to the next one; the sun under the ceiling
// by a fifth of it again; and the belt as thick with rocks (scene.js sows
// the square of it more). Only distances and sizes in the home system grow:
// the worlds, the deep-space stars and the ship stay as they were.
export const SUN_SCALE = 110 / 75;
// STAR_SCALE and HOLE_SCALE: deep space's suns (with their planets and
// orbits) and the Maw (its shadow and disk), so each is bigger than any world
// (deep.js). The nebulae, the gas and ice giants and the Star Wars gate
// already are.
export const STAR_SCALE = 2;
export const HOLE_SCALE = 6;
// ROCK_SCALE: the home belt's rocks, against the ship. They were drawn
// about the ship's own size (the belt's middling rock 0.27, one ship
// length), and the owner, 2026-12-08: “asteroids … need
// to make it so they are much larger than the ship”. At 3 the middling rock
// is three ship lengths and a boulder up to 47. The belt holds the square
// of it fewer (layout.js's HOME_BAND.grow, belt.js), so the share of the sky
// they cover, and how often a way across the belt meets one (the autopilot's
// way out of home among them), stay as they were: the ship reads as if it
// were a third the size. Every rock it grows is bigger than the ship, so the
// ship glances off it rather than breaking it (rockHits.js's ROCK_HIT.breaks).
export const ROCK_SCALE = 3;
