// Deep space: everything out past the home system (the sun and the stations,
// layout.js). Pure numbers, so it's tested in Node: deepspace.js draws it,
// ship.js flies through it.
//
// The fandoms' planets are out here too, far apart (layout.js), and between
// them it's open: the ship's boost becomes a pulse drive, the ceiling lifts
// from the home system's 100 to DEEP.ceiling, and the edge of the map is
// DEEP.edge away. Near any place (the home system, a planet, a wonder) the
// drive drops back to the boost, so you arrive at flying speed. Among the
// planets are the wonders: a ringed gas giant and an ice giant, two other
// suns with planets of their own, a black hole, two nebulae to fly through,
// and the Citadel of Ricks. Everything but the nebulae is solid: graze it and
// you bounce off, hit it fast and you crash (and crash.js and the scene make
// something of it: the Citadel takes you to its world). The black hole is
// the exception: touch it at any speed and it has you, and you don't come
// back. What's on its far side (`beyond`) is a friend's universe, their own
// site, and the page goes on to it (Universe.jsx).

import { BODIES, HOME_RADIUS, POSITIONS, REACH, SECTORS, SUN, inSector, mapSectorOf } from './layout';
import { SOLAR_SOLIDS } from './solarGoals';
import { byId } from './universes';
import { memberAt } from './neighbourhoods';
import { HOLE_SCALE, SPREAD, STAR_SCALE } from './scale';
import { nebulaRadius } from './nebula/size';

// The nebulae at their true sizes, on the systems' law (nebula/size.js): the Veil a supernova remnant 50 ly in radius
// (the Cygnus Loop's is about 65), Auryn and Vesper inside its broken shell; the Cradle a star-birth cloud 25 ly in
// radius (Orion's is 12 to 15, the Lagoon's 25 to 50), Chorus at its heart. They were 5,500 and 6,000 units, 57 AU
// on the galaxy's scale, things you flew past (the owner: "they are massive"); now each is a place you are inside
// for a long flight, a patch of sky from far, and the sky of the systems in it.
export const VEIL_LY = 50;
export const CRADLE_LY = 25;

export const DEEP = {
  system: HOME_RADIUS + 40, // inside this is the home system: the ceiling is SHIP.ceiling (and the drive opens only between its stations: ship.js driveAt)
  open: HOME_RADIUS + 440, // out past this (and this far from any place), the pulse drive's full speed and the full height
  near: 40, // how far past a place's reach you're still at it (the drive stays down)
  ramp: 400, // and how much further the drive takes to open all the way
  edge: SECTORS.main.edge, // turned back here (the main sector's: the Rick and Morty sector has its own, layout.js)
  ceiling: 1400, // how far above or below the disc it can go out in deep space
};

// kind: what it is (deepspace.js draws each kind its own way); r: its radius
// (a black hole's is its shadow; a pulsar's its tiny star, solid to ten times
// that; a binary's its first sun, its second `pair` { r, color, apart }
// along +x; a wreck field's its white dwarf, the hulls out to `field`);
// colors: its own palette; planets (a sun's):
// each { r, orbit, angle, color, kind } round it, level with it; crew: whose
// universe it's from (it's there for everyone); world: the universe whose
// page a crash into it leads to (and `page`, a page of its own there, if it
// has one); beyond (the black hole's): what's on its
// far side, { name, what, url }, where the page goes when the ship falls in
// The suns out here and their planets (and a binary's second sun) drawn
// STAR_SCALE bigger than their numbers below, and the Maw HOLE_SCALE (its
// shadow and its disk; its pull and its fall are counted in its shadows,
// maw.js): so every sun and the black hole are bigger than any world
// (scale.js, scale.test.js). The orbits, and how far apart a binary's two
// are, stay: the planets still clear their bigger suns, and the systems
// don't spread into the routes between the worlds. A pulsar and a white
// dwarf stay small, as they are.
function grown(w) {
  if (w.kind === 'star') return { ...w, r: w.r * STAR_SCALE, planets: w.planets.map((p) => ({ ...p, r: p.r * STAR_SCALE })) };
  if (w.kind === 'binary') return { ...w, r: w.r * STAR_SCALE, pair: { ...w.pair, r: w.pair.r * STAR_SCALE } };
  if (w.kind === 'black-hole') return { ...w, r: w.r * HOLE_SCALE, disk: w.disk * HOLE_SCALE };
  return w;
}

// beside the Rick and Morty planet: 2.5 of its reaches out, turned a way
// round from the line in from home (so a ship flying in to land isn't
// taken through), a little above its middle
function besideRickAndMorty() {
  const [x, y, z] = POSITIONS.rickmorty;
  const a = Math.atan2(-z, -x) + 1.2;
  const d = REACH.rickmorty * 2.5;
  return [x + Math.cos(a) * d, y + 12, z + Math.sin(a) * d];
}

// (the main sector's wonders spread out with the planets, by scale.js's
// SPREAD, across the disc only: their heights stay, under the ceiling. The
// numbers below are where they were before the spread; their own sizes and
// reaches stay. The Rick and Morty sector's keep their own layout, and the
// portal sits by its planet, already spread.)
// A wonder that's a neighbourhood's landmark (neighbourhoods.js) sits there
// instead, by its fandoms, out in the Expanse; its `at` below is where it
// was in the Core.
const spread = (w) => (memberAt(w.id) ? { ...w, at: memberAt(w.id) } : w.sector || w.kind === 'portal' ? w : { ...w, at: [w.at[0] * SPREAD, w.at[1], w.at[2] * SPREAD] });

// At their true sizes the two nebulae would swallow hand-made worlds where the layout puts them (the Veil Middle-earth,
// Auryn and Vesper; the Cradle Music and Chorus), and the owner's worlds keep their own skies. So each lies in open
// space: the nearest point to its old place, on a 5,000 grid, whose clear ball (the Veil 120,000, the Cradle 65,000)
// misses every laid place by three times its reach, every other wonder by six times its radius, the Sun by ten radii,
// home's 160,000 and the other cloud (the real-galaxy lane's search, 2026-12-16, on main; the layout's
// hand-made places do not move in its relayout). Generated systems lie inside them and have the gas for their sky.
const NEBULA_AT = Object.freeze({ veil: Object.freeze([-390000, -250, 75000]), cradle: Object.freeze([-115000, 175, 290000]) });
const inOpenSpace = (w) => (NEBULA_AT[w.id] ? { ...w, at: [...NEBULA_AT[w.id]] } : w);

export const WONDERS = [
  { id: 'aurelia', kind: 'gas-giant', name: 'Aurelia', at: [-2230, 135, -2835], r: 140, ring: true, colors: ['#e9c592', '#b9814d', '#f5e6c8', '#8f5a35'] },
  // (Glacia laid out past Aurelia, 2026-12-06, 26,500 from the home sun where it was 21,800: the two go round it, and
  // their rings were 400 apart, closer than Aurelia's own rings and Glacia, so at 21,800 they would have passed through;
  // 110 where it was 80, 2026-12-08: the worlds grew half again, scale.js's WORLD_SCALE, and a giant stays a fifth past the biggest)
  { id: 'glacia', kind: 'ice-giant', name: 'Glacia', at: [4265, -235, 1148], r: 110, colors: ['#8fd0ef', '#3f86c2', '#d8f2ff'] },
  {
    id: 'ember',
    kind: 'star',
    name: 'Ember',
    at: [1080, 305, 4320],
    r: 90,
    color: '#ff7a3c',
    planets: [
      { r: 22, orbit: 320, angle: 0.6, color: '#b0623c', kind: 'rock' },
      { r: 30, orbit: 520, angle: 3.4, color: '#6f86a0', kind: 'ocean' },
    ],
  },
  {
    id: 'halcyon',
    kind: 'star',
    name: 'Halcyon',
    at: [-4455, -370, 1890],
    r: 75,
    color: '#9cc4ff',
    planets: [
      { r: 18, orbit: 270, angle: 2.2, color: '#d9d3c4', kind: 'rock' }, // (270, not 260: a ship parked at it is carried round its year, and its park comes round to its star's side, where at 260 it was 1.4 inside the star's heat, starHeat.js)
      { r: 36, orbit: 450, angle: 5.1, color: '#c58fd8', kind: 'gas' },
    ],
  },
  {
    id: 'maw',
    kind: 'black-hole',
    name: 'The Maw',
    at: [4320, 200, -3510],
    r: 30,
    disk: 360, // (twelve shadows out: a supermassive one's disk, wide enough to fill the sky round it close in)
    // on its far side: Shreyaan Pathak's portfolio, the Matrix (where Rick and Morty come out)
    beyond: { name: 'Shreyaan Pathak', what: 'the Matrix', url: 'https://shreyaanpathak.github.io/portfolio' },
  },
  // (a nebula's `r` is its reach, as every place's: where its name, its ramp
  // and the generator's keep-out are reckoned from; `cloud` is how far its gas
  // spreads, a place to fly through for a while, the owner's "vast and big":
  // nebula/ draws it, and its edge stays clear of every other place's reach)
  { id: 'veil', kind: 'nebula', name: 'The Veil', at: [-2230, 505, 4725], r: 700, cloud: nebulaRadius(VEIL_LY), colors: ['#5b3fd1', '#d14f9a', '#3fb7d1'], solid: false },
  { id: 'cradle', kind: 'nebula', name: 'The Cradle', at: [4995, -505, 2230], r: 600, cloud: nebulaRadius(CRADLE_LY), colors: ['#2f9e6b', '#c9d14f', '#2f6e9e'], solid: false },
  // the Rick and Morty sector (layout.js's SECTORS): the Citadel at its middle, and its own sun over it, so the show's
  // worlds, on their spiral round the Citadel, each go round the sun on a ring of their own (2026-12-06: it stood
  // 2,973 off to one side, where their rings would have left the pocket and one swept the Citadel)
  { id: 'citadel', kind: 'citadel', name: 'The Citadel', sector: 'rickmorty', at: inSector('rickmorty', [0, 0, 0]), r: 60, crew: 'rickmorty', world: 'rickmorty', page: '/c-137/citadel' }, // (as big as the biggest world: scale.js)
  { id: 'curvesun', kind: 'star', name: 'The Curve’s Sun', sector: 'rickmorty', at: inSector('rickmorty', [0, 1000, 0]), r: 80, color: '#e4ffb0', planets: [], light: { strength: 1.6, reach: 9000 } }, // (it lights the whole sector, out to its furthest world: lighting.js)
  // the portals between the two (portals.js): one beside the Rick and Morty
  // planet, off to the side of the way in from home, and its other end
  // beside the Citadel. Not solid: flown into, they take the ship through
  // (the Curve Rift's: drawn big and lopsided as the show's are, `show` its radius as drawn, sectorPortals.js; its
  // `r`, where it takes you through, stays: its grab, pull.js, carries you round and into it)
  { id: 'rmportal', kind: 'portal', name: 'The Portal', at: besideRickAndMorty(), r: 10, show: 55, take: 30, color: '#7dff9a', solid: false, leadsTo: { sector: 'rickmorty', exit: 'rmportal-back', curve: true } }, // (`curve`: it opens on the Curve, its own universe at /curve: portals.js's transit; `sector` and `exit` for the trips through it, nav.js)
  { id: 'rmportal-back', kind: 'portal', name: 'The Portal Home', sector: 'rickmorty', at: inSector('rickmorty', [0, 20, 420]), r: 10, color: '#7dff9a', solid: false, leadsTo: { sector: 'main', exit: 'rmportal' } },
  // the suns of the neighbourhoods that had none (the owner's "each planet including our custom planets is in a proper
  // solar system", 2026-12-05): Vesper, a young violet star at the Veil's edge, Middle-earth's and the Wizarding World's; Chorus,
  // a pale gold one out of the Cradle, Music's; Schism, the green sun by the rift, Rick and Morty's world's. Each takes the place of
  // its neighbourhood's glow (neighbourhoods.js places it: its `at` here is never read), a light that came from
  // nowhere before, and lights as far out as its worlds go round (`light.full`, lighting.js), so they are lit as they were
  // (`sun`: given to a neighbourhood whose region was already made: regions.js keeps that region's id and hub without it)
  { id: 'vesper', kind: 'star', name: 'Vesper', at: [0, 0, 0], r: 70, color: '#d9c8ff', planets: [], sun: true, light: { full: 8300 } },
  { id: 'chorus', kind: 'star', name: 'Chorus', at: [0, 0, 0], r: 65, color: '#f0f2c4', planets: [], sun: true, light: { full: 4100 } }, // (4,100: just past Music's distance since it moved in beside it, 4,005, 2026-12-06, so Music is lit as it was)
  { id: 'schism', kind: 'star', name: 'Schism', at: [0, 0, 0], r: 60, color: '#b8ffc8', planets: [], sun: true, light: { full: 7400 } },
  // (and Lodestar, the white sun the Maelstrom's glare came from, the Star Wars gate's, by the owner's word of 2026-12-06 that
  // every world has a sun: it lights the gate as the glare did)
  { id: 'lodestar', kind: 'star', name: 'Lodestar', at: [0, 0, 0], r: 65, color: '#cfe0ff', planets: [], sun: true, light: { full: 7300 } },
  // The rest of each system comes from the sector seed. Only its star
  // belongs to the landmarks, so it stays visible before the sector loads.
  { id: 'brio', kind: 'star', name: 'Brio', at: [0, 0, 0], r: 68, color: '#fff1d9', planets: [], sun: true, light: { full: 4050 } },
  { id: 'volt', kind: 'star', name: 'Volt', at: [0, 0, 0], r: 95, color: '#e4edff', planets: [], sun: true, light: { full: 3100 } },
  { id: 'auryn', kind: 'star', name: 'Auryn', at: [0, 0, 0], r: 66, color: '#ffd09e', planets: [], sun: true, light: { full: 3740 } },
  { id: 'laurel', kind: 'star', name: 'Laurel', at: [0, 0, 0], r: 73, color: '#fff0db', planets: [], sun: true, light: { full: 4190 } },
  { id: 'maris', kind: 'star', name: 'Maris', at: [0, 0, 0], r: 79, color: '#fff8ee', planets: [], sun: true, light: { full: 4360 } },
  { id: 'solano', kind: 'star', name: 'Solano', at: [0, 0, 0], r: 64, color: '#ffce8d', planets: [], sun: true, light: { full: 3910 } },
  { id: 'lantern', kind: 'pulsar', name: 'The Lantern', at: [-6200, 300, 2600], r: 12, color: '#bfe0ff' },
  // (both suns grown when the worlds grew half again, 2026-12-08, the smaller, a 42, to stay a fifth past the biggest world, and
  // the first so the point they go round is still inside it, as it was: a ship flown at the middle meets a sun, not the gap)
  { id: 'twins', kind: 'binary', name: 'The Twins', at: [6100, -220, -1500], r: 66, color: '#ffd27a', pair: { r: 56, color: '#f4f6ff', apart: 270, period: 300 } }, // (at: the point the two go round, once in period seconds)
  // (the Wanderer: a dark world come in from between the stars and caught by the home sun, its farthest, 40,000 out, a year of 49 days;
  // `star` names whose it is, 2026-12-06: it was a rogue of no star's. color: its auroras, for the chart and its name;
  // colors: its rock, its accent, its auroras)
  { id: 'wanderer', kind: 'rogue', name: 'The Wanderer', at: [-900, -700, -6600], r: 55, ring: true, star: 'sun', color: '#7fd8c8', colors: ['#1a2238', '#3a4a70', '#7fd8c8'] },
  // (the Vault: a pocket of space sealed shut, a dark skin bound in three hoops with a phone hung at its middle, its lock
  // (phone.js, vault.js). Solid, as a world is: the ship glances off it, and what is inside is not on this map. Laid
  // 3,600 from the home sun, five of the home system's radius: out of it, and a quarter of a minute's flight on the
  // drive, under a beacon seen from home (it was laid 34,500 out the same day, 2026-12-13, and nobody found it). On the
  // emptiest bearing the Core has, 35° round: 20° off every straight way out from home, so 1,200 clear of each, and
  // inside the 8,000 the generator keeps clear round home, so its keep-out unmakes nothing (phone.test.js holds each).
  // In no region and on no lane: regions.js leaves it out)
  { id: 'vault', kind: 'vault', name: 'The Vault', at: [492, 200, 344], r: 120, color: '#ffb347' },
  { id: 'graveyard', kind: 'graveyard', name: 'The Graveyard', at: [-6400, 160, -1600], r: 14, color: '#dfe8ff', field: 190 },
].map(spread).map(grown).map(inOpenSpace);

// The trench run model (public/models/universe/trench.glb), as measured:
// its trench runs along x, 24.71 long, 6.6 wide (z −15…−8.4) and 7.1 deep
// (the rim at y 5.4, the floor at −1.7). trench.js lays it in the Death
// Star's trench (the Star Wars planet's, universes.js), `segments` sections
// all the way round (or `stretch` of them, if it says, centred on the side
// that faces home). (sunk a little into the surface, so its city blocks
// don't stand proud)
export const TRENCH_MODEL = { x: [-1.75, 22.96], z: [-15.0, -8.4], rim: 5.4, floor: -1.7, sink: 2.6 };

// a place's trench, in map units: how many sections to the ring, how many
// laid, scaled how much, how wide and deep its channel is, and the arc
// (either way round the place's middle from the way home) they cover
export function trenchOf(place) {
  const segments = place.trench.segments;
  const stretch = Math.min(place.trench.stretch ?? segments, segments);
  const scale = (2 * Math.PI * place.r) / segments / (TRENCH_MODEL.x[1] - TRENCH_MODEL.x[0]);
  const home = Math.atan2(-place.at[2], -place.at[0]);
  const arc = (stretch / segments) * Math.PI;
  return { segments, stretch, scale, width: (TRENCH_MODEL.z[1] - TRENCH_MODEL.z[0]) * scale, depth: (TRENCH_MODEL.rim + TRENCH_MODEL.sink - TRENCH_MODEL.floor) * scale, home, arc };
}

// the band a trench lets the ship into (ship.js): how far above and below
// the place's middle, how far in (the floor), and the arc it covers
export function trenchBand(place) {
  if (!place.trench) return null;
  const t = trenchOf(place);
  return { half: t.width / 2 - 0.3, floor: place.r - t.depth + 0.45, home: t.home, arc: t.arc };
}

// A sun's worlds go round it, level with the disc, the inner ones faster:
// Kepler's, the period as the orbit's size to the one and a half, once in
// ORBIT_PERIOD seconds at ORBIT_AT out (a few units a second, as the Twins
// swing). At t 0 each is at its `angle`. planetAt(star, p, t) is where it is
// then, in the map's space; movePlanets(t) puts its solid there. The clock is
// the hand-made worlds' (worldsNow.js's setWorldsTime: the shared one, so
// every pilot has them in the same place at the same moment), and only the
// fraction of a turn is taken, so the angle keeps its precision years on.
export const ORBIT_PERIOD = 600;
const ORBIT_AT = 320;
export const orbitPeriod = (p) => ORBIT_PERIOD * (p.orbit / ORBIT_AT) ** 1.5;
const frac = (x) => x - Math.floor(x);
export function planetAt(star, p, t = 0, out = [0, 0, 0]) {
  const a = p.angle + frac(t / orbitPeriod(p)) * Math.PI * 2;
  out[0] = star.at[0] + Math.cos(a) * p.orbit;
  out[1] = star.at[1];
  out[2] = star.at[2] + Math.sin(a) * p.orbit;
  return out;
}

// How far out a ship parks at the Vault, in its radii: where it fills the
// view, all of it but the crown of its skin. At a wonder's own park (its reach and four parks) the ship
// sat under the hoops, the skin past every edge of the view.
export const VAULT_PARK = 6;
export const PULSAR_GLARE = 10; // (a pulsar's radii: solid to its glare's edge, and hot from there, starHeat.js)

// how far a wonder's things reach out from its middle (its rings, its disk,
// its planets): nothing else is placed inside this
export function reachOf(w) {
  if (w.kind === 'star') return Math.max(w.r, ...w.planets.map((p) => p.orbit + p.r));
  if (w.kind === 'black-hole') return w.disk;
  if (w.kind === 'pulsar') return w.r * 14; // (its glare, and its beams: nobody goes near; the solid's own reach, so the ship parks at it)
  if (w.kind === 'binary') return pairReach(w); // (the further either sun swings from the middle, and its own radius)
  if (w.kind === 'graveyard') return w.field; // (the hulls)
  if (w.ring) return w.r * 2.3;
  if (w.kind === 'citadel') return w.r * 1.9; // (its arms and its crystal: CITADEL_PARTS)
  if (w.kind === 'vault') return w.r * 3; // (its hoops, and room round it: the drive is down from here in, 20 s at the boost to its skin, and a crew sees it from where the ship parks: scene.js's first sight of a wonder is 1.6 reaches and 250, past VAULT_PARK)
  return w.r;
}

// what's solid out here, as ship.js's solids: { id, at, r, reach, swallow }.
// A black hole is solid out past its shadow, where the light bends round
// it, and it swallows: nothing bounces off it, whatever the speed (ship.js)
const solid = (id, at, r, swallow = false) => ({ id, at, r, reach: r * 1.4, deep: true, ...(swallow ? { swallow } : {}) });
// The Citadel reaches past its great dome: its four saucers out on level
// arms a quarter turn apart, the hull under it and the crystal under that,
// as its model is (public/models/c137/rm/citadel-exterior.glb, which
// deepspace.js fits to a radius of 18: the dome 12.5 across its middle, the
// saucers 20.9 out) ([x, y, z, r] in those units). The first four are where
// the siege's generators stand (siege.js).
export const CITADEL_PARTS = [
  [20.25, -0.4, 5.17, 3.2],
  [-5.17, -0.4, 20.25, 3.2],
  [-20.25, -0.4, -5.17, 3.2],
  [5.17, -0.4, -20.25, 3.2],
  [0, -5, 0, 6.5],
  [0, -9.5, 0, 3.6],
  [0, -12.5, 0, 2.4],
  [0, -14.5, 0, 1.2],
];
// Its great dome, as drawn (12.5 across its middle and 5.4 high, on a hull
// 7.6 deep): solid as a core round its middle and a ring of smaller spheres
// round its rim, so it's solid where it's drawn and no further (one sphere
// round all of it had 16 of thin air solid past the rim and 40 over the
// dome: the ship bumped and scraped along nothing)
const CITADEL_DOME = { core: 7.6, ring: 9, r: 3.6, n: 8 };
const RIM = Array.from({ length: CITADEL_DOME.n }, (_, i) => {
  const a = (i / CITADEL_DOME.n) * Math.PI * 2;
  return [Math.cos(a) * CITADEL_DOME.ring, 0, Math.sin(a) * CITADEL_DOME.ring, CITADEL_DOME.r];
});
// (each a part of it: hitting one is hitting the Citadel, and none is
// somewhere of its own to fly to)
const partsOf = (w) => (w.kind === 'citadel' ? [...CITADEL_PARTS, ...RIM].map(([x, y, z, r], i) => ({ ...solid(`${w.id}-part${i + 1}`, [w.at[0] + (x * w.r) / 18, w.at[1] + (y * w.r) / 18, w.at[2] + (z * w.r) / 18], (r * w.r) / 18), part: true })) : []);
// a wonder's own solid: the Citadel's the core of its dome (but parked at,
// and minded by the autopilot, out as far as all of it), a black hole's out
// past its shadow, a pulsar's out into its glare
function bodyOf(w) {
  if (w.kind === 'citadel') return { ...solid(w.id, w.at, (CITADEL_DOME.core * w.r) / 18), reach: w.r * 1.4 };
  if (w.kind === 'vault') return { ...solid(w.id, w.at, w.r), reach: reachOf(w), park: w.r * VAULT_PARK }; // (solid at its skin; parked at further out than its reach, where it fills the view: ship.js's parkAt)
  return solid(w.id, w.at, w.kind === 'black-hole' ? w.r * 1.5 : w.kind === 'pulsar' ? w.r * PULSAR_GLARE : w.r, w.kind === 'black-hole');
}
// (a binary's two suns are two solids: the first is the Twins, the place to
// fly to; the second a part of it, as the Citadel's domes are, so hitting
// either is hitting the Twins; a pulsar is solid to ten radii; a wreck
// field's dwarf alone is solid, its hulls are drifting scenery)
const sunsOf = (w) => (w.kind === 'binary' ? [solid(w.id, binaryAt(w, 0).a, w.r), { ...solid(`${w.id}-2`, binaryAt(w, 0).b, w.pair.r), part: true }] : [bodyOf(w)]);
export const DEEP_SOLIDS = WONDERS.filter((w) => w.solid !== false).flatMap((w) => [...sunsOf(w), ...(w.planets ?? []).map((p, i) => solid(`${w.id}-${i + 1}`, planetAt(w, p), p.r)), ...partsOf(w)]);

// A binary's suns go round each other: round the point their masses balance
// at (as r³, so the bigger one swings round close to the middle and the
// smaller wide of it), `apart` between them all the way round, level with
// the disc, once every `pair.period` seconds. binaryAt(w, t) → { a, b }, each
// [x, y, z]; at t 0 they lie along x, the bigger short of the middle.
// moveBinaries(t) puts their solids there (ship.js's SOLIDS holds the same
// objects), on the hand-made worlds' clock as the suns' planets are: it stands
// still with motion reduced, and so do they.
function swings(w) {
  const ma = w.r ** 3;
  const mb = w.pair.r ** 3;
  return { ra: (w.pair.apart * mb) / (ma + mb), rb: (w.pair.apart * ma) / (ma + mb) };
}
// pairReach(w, k = 1) → how far from a binary's middle either sun reaches, k of
// its radius round it, wherever it is in its swing (k 1: its body; ship.js
// parks the pair out past its heat, starHeat.js's edge)
export function pairReach(w, k = 1) {
  const { ra, rb } = swings(w);
  return Math.max(ra + k * w.r, rb + k * w.pair.r);
}
export function binaryAt(w, t = 0) {
  const { ra, rb } = swings(w);
  const turn = ((t / w.pair.period) % 1) * Math.PI * 2;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return { a: [w.at[0] - c * ra, w.at[1], w.at[2] - s * ra], b: [w.at[0] + c * rb, w.at[1], w.at[2] + s * rb] };
}
const BINARIES = WONDERS.filter((w) => w.kind === 'binary').map((w) => ({ w, one: DEEP_SOLIDS.find((o) => o.id === w.id), two: DEEP_SOLIDS.find((o) => o.id === `${w.id}-2`) }));
export function moveBinaries(t) {
  for (const { w, one, two } of BINARIES) {
    const { a, b } = binaryAt(w, t);
    for (let i = 0; i < 3; i++) {
      one.at[i] = a[i];
      two.at[i] = b[i];
    }
  }
}

// (moved with moveBinaries, on the same clock)
const ORBITERS = WONDERS.filter((w) => w.kind === 'star').flatMap((w) => w.planets.map((p, i) => ({ id: `${w.id}-${i + 1}`, w, p, one: DEEP_SOLIDS.find((o) => o.id === `${w.id}-${i + 1}`) })).filter((o) => o.one));
export function movePlanets(t) {
  for (const { w, p, one } of ORBITERS) planetAt(w, p, t, one.at);
}

// The deep stars' planets as the hand-made worlds that go round are kept (worldsNow.js, worldCarry.js,
// arrival/where.js): DEEP_MOVERS their ids ('ember-1', …); DEEP_LAID where each was laid (t 0);
// deepAt(id, t, out) where one is at t, or null for any other id; moveDeep(t) the Twins and the
// planets together, as setWorldsTime moves them
export const DEEP_MOVERS = ORBITERS.map((o) => o.id);
export const DEEP_LAID = Object.fromEntries(ORBITERS.map(({ id, w, p }) => [id, planetAt(w, p, 0)]));
const ORBITER = new Map(ORBITERS.map((o) => [o.id, o]));
export function deepAt(id, t, out = [0, 0, 0]) {
  const o = ORBITER.get(id);
  return o ? planetAt(o.w, o.p, t, out) : null;
}
export function moveDeep(t) {
  moveBinaries(t);
  movePlanets(t);
}

// The Maw roams (2026-12-12; the owner, 2026-12-08: "the Maw roams too", "like if it's a orbit or moves very
// slowly"): a slow wander on the hand-made worlds' clock, as the Twins and the deep stars' planets go round.
// Its own `at` is moved in place (worldsNow.js, with what rides with it: its ramp), so every holder of that
// array follows by itself: maw.js's MAW, its solid, PLACES, the drive's marks, the waypoints' keep-clear, its
// light (lighting.js), its zone (events/zones.js), the landmark and deepspace.js's drawing.
// It drifts round the home sun, along the shell between Glacia's ring inside it and the Wanderer's outside,
// MAW_ROAM.arc radians either way of where it was laid (25,000 of the way round), in and out by MAW_ROAM.out
// and up and down by MAW_ROAM.rise: two turns laid over each other, a week's and one of MAW_ROAM.second of
// that. That takes it out of the room the generated universe keeps clear round where it was laid
// (expanse/gen/keepOuts.js: three of its reaches, 6,480) and over generated space, where it tears up what it
// passes (mawEats.js); never over a hand-made place's room, the home sphere's or a world's ring
// (mawRoam.test.js). At t 0 it is where it was laid (a pose's picture is the same on any day). At its fastest
// it goes under half a unit a second: its pull, 8 a second at its point of no return, hardly notices.
// MAW_ROAM = { id, arc, out, rise, period, second }; MAW_LAID where it was laid; mawAt(t, out) where it is at
// t; mawSpeed(t) how fast it goes at t, map units a second
export const MAW_ROAM = Object.freeze({ id: 'maw', arc: 0.75, out: 2800, rise: 300, period: 7 * 86400, second: 0.37 });
const HOLE_ROW = WONDERS.find((w) => w.id === MAW_ROAM.id);
export const MAW_LAID = Object.freeze([...HOLE_ROW.at]);
const LAID_ROUND = Math.atan2(MAW_LAID[2], MAW_LAID[0]); // (its angle round the home sun, and how far out, level)
const LAID_OUT = Math.hypot(MAW_LAID[0], MAW_LAID[2]);
const LAID_X = LAID_OUT * Math.cos(LAID_ROUND);
const LAID_Z = LAID_OUT * Math.sin(LAID_ROUND);
export function mawAt(t, out = [0, 0, 0]) {
  const a = (2 * Math.PI * t) / MAW_ROAM.period;
  const b = a / MAW_ROAM.second;
  const round = LAID_ROUND + MAW_ROAM.arc * (0.6 * Math.sin(a) + 0.4 * Math.sin(b));
  const far = LAID_OUT + MAW_ROAM.out * Math.sin(a - b) * Math.cos(b / 3);
  // (as a step from where it was laid, so at t 0 it is there to the last bit)
  out[0] = MAW_LAID[0] + (far * Math.cos(round) - LAID_X);
  out[1] = MAW_LAID[1] + MAW_ROAM.rise * Math.sin(a + b);
  out[2] = MAW_LAID[2] + (far * Math.sin(round) - LAID_Z);
  return out;
}
const ROAM_A = [0, 0, 0];
const ROAM_B = [0, 0, 0];
export function mawSpeed(t) {
  mawAt(t - 0.5, ROAM_A);
  mawAt(t + 0.5, ROAM_B);
  return Math.hypot(ROAM_B[0] - ROAM_A[0], ROAM_B[1] - ROAM_A[1], ROAM_B[2] - ROAM_A[2]);
}

export const wonderById = (id) => WONDERS.find((w) => w.id === id) ?? null;
// Share links and the flat map can also point to a solar body.
const linked = new Set([...WONDERS, ...SOLAR_SOLIDS].map((w) => w.id));
export const parseWonder = (param) => linked.has(param) ? param : null;

// what's on the far side of the thing the ship fell into (the black hole's
// `beyond`: { name, what, url }), or null for anything you come back from
export const beyondOf = (id) => wonderById(id)?.beyond ?? null;

// every place there is to be at, out here and at home: the universes (the
// stations and the planets) and the wonders, each with how far it reaches
export const PLACES = [
  ...BODIES.map((id) => ({ id, at: POSITIONS[id], reach: REACH[id], kind: byId(id).kind === 'core' ? 'station' : 'planet' })),
  ...WONDERS.map((w) => ({ id: w.id, at: w.at, reach: reachOf(w), kind: w.kind })),
];
const far = [...PLACES.filter((p) => p.kind !== 'station'), ...SOLAR_SOLIDS]; // (the stations are the home system)

// every star on the map: the home sun, and the suns out among the wonders
// (each { id, at, r, color }: what a solar flare (director.js) comes from)
export const STARS = [{ id: 'sun', at: SUN.at, r: SUN.r, color: '#ffcf6a' }, ...WONDERS.filter((w) => w.kind === 'star').map((w) => ({ id: w.id, at: w.at, r: w.r, color: w.color, sector: w.sector ?? 'main' }))];

// the star nearest (x, y, z), and how far its middle is
// (a star of the map's own space only where the ship is in it: the Curve's sun is in a walled pocket, another
// universe's, and no star of home's though it lies nearer the stations than the Sun does)
export function nearestStar(x, y, z) {
  const sector = mapSectorOf(x, y, z);
  let star = STARS[0];
  let dist = Infinity;
  for (const s of STARS) {
    if ((s.sector ?? 'main') !== sector) continue;
    const d = Math.hypot(x - s.at[0], y - s.at[1], z - s.at[2]);
    if (d < dist) {
      dist = d;
      star = s;
    }
  }
  return { star, dist };
}

// the place nearest (x, y, z), and how far past its reach it is (negative: inside)
// (it runs a few times a frame: plain square roots, and one answer made)
export function nearestPlace(x, y, z) {
  let place = null;
  let gap = Infinity;
  for (const p of far) {
    const dx = x - p.at[0];
    const dy = y - p.at[1];
    const dz = z - p.at[2];
    const g = Math.sqrt(dx * dx + dy * dy + dz * dz) - p.reach;
    if (g < gap) {
      gap = g;
      place = p;
    }
  }
  // (the home system as a ball round the sun: far above or below it is open space)
  const home = Math.sqrt(x * x + y * y + z * z) - HOME_RADIUS;
  return home < gap ? { place: null, gap: home } : { place, gap };
}

// 0 at a place (the home system, a planet, a wonder: in its space you fly at
// the boost, under the home ceiling), rising smoothly to 1 out in the open
// between them: how far it's opened up at (x, y, z). (What the ship's pulse
// drive does is driveOpen's, below; this is where it's deep space, for the
// crews, the traffic and the hunters.)
export function openness(x, y, z) {
  const { gap } = nearestPlace(x, y, z);
  const k = Math.min(1, Math.max(0, (gap - DEEP.near) / DEEP.ramp));
  return k * k * (3 - 2 * k);
}

// The pulse drive near a place: how it slows the ship coming up on one, so
// that it gets there at the boost without ever hitting a wall. It goes by
// where the ship's going, not just where it is: straight at a place it eases
// down over DRIVE.ramp (gently at first, so at pulse speed it hardly feels
// it begins, and never harder than a couple of hundred a second, a second);
// flying past one, wide of it, it barely slows at all (the gap counts
// DRIVE.wide times over for every unit the line it's on misses the place by);
// and going away from one it opens up again straight away.
export const DRIVE = { ramp: 600, wide: 4 };
// What it slows for: each planet and wonder by its reach, but a sun with
// planets of its own, and a binary, by each of its bodies (so between them,
// inside the system, it's open); not a nebula, where there's nothing to
// hit: fly straight through on the drive; and a black hole by its point of
// no return, not its disk (light, nothing to hit, and wider than its pull:
// the autopilot parks in its pull, maw.js's parkNear, and crawling the disk
// in at the boost would take a minute), HOLE_DRIVE shadows out, a little
// past maw.js's capture (4.65): the drive is down before it has you. Each
// { at, reach } (a binary's are DEEP_SOLIDS' own, moved as its suns go
// round).
const BODIED = new Set(['star', 'binary']);
export const HOLE_DRIVE = 5.5;
// (not Earth, the travel world: it is home's own ground, the middle of the stations' ring, where the drive goes by
// the home system's rules, ship.js's HOME_BODIES, as it did while the home sun stood there)
const MARKS = [
  ...SOLAR_SOLIDS,
  ...far.filter((p) => p.kind === 'planet' && p.id !== 'travel'),
  ...WONDERS.flatMap((w) => {
    if (w.solid === false) return [];
    if (BODIED.has(w.kind)) return DEEP_SOLIDS.filter((o) => o.id === w.id || o.id.startsWith(`${w.id}-`));
    if (w.kind === 'black-hole') return [{ at: w.at, reach: w.r * HOLE_DRIVE }];
    return [{ at: w.at, reach: reachOf(w) }];
  }),
];
// how far past `reach` of `at` (x, y, z) is, as far as the drive's
// concerned, going the way `f` points (a unit vector; none: straight at it)
export function gapAlong(x, y, z, f, at, reach) {
  const cx = at[0] - x;
  const cy = at[1] - y;
  const cz = at[2] - z;
  const d = Math.sqrt(cx * cx + cy * cy + cz * cz);
  if (!f) return d - reach;
  const along = cx * f[0] + cy * f[1] + cz * f[2];
  const miss = along > 0 ? Math.sqrt(Math.max(0, d * d - along * along)) : d; // (going away: all of it)
  return d - reach + DRIVE.wide * Math.max(0, miss - reach);
}
// how open the drive is `gap` past where it's all the way down, 0 … 1, over
// `ramp`: easing out, so it starts to close gently and is quickest near the
// bottom, where the speeds are low
export function easeOpen(gap, ramp) {
  const t = Math.min(1, Math.max(0, gap / ramp));
  return 1 - (1 - t) * (1 - t);
}
// how open deep space's pulse drive is at (x, y, z), going the way `f` points
export function driveOpen(x, y, z, f = null) {
  let gap = Infinity;
  for (const m of MARKS) gap = Math.min(gap, gapAlong(x, y, z, f, m.at, m.reach));
  return easeOpen(gap - DEEP.near, DRIVE.ramp);
}
