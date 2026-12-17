// Fixed camera poses on the universe map, for measuring it: the same
// picture before and after a change (scripts/universe-check.mjs takes each
// through scene.js's DEV hook, `window.__universe().pose(name)`).
//
// poseFor(name) works each out in the map's own space:
// - `at`: where the ship is held, and `heading` (ship.js's: forward is
//   (−sin h, −cos h)), level;
// - `eye` and `look`: where the camera is and the point it looks at;
// - `planet` (the one the pose is about), `view: 'map'` (the whole-map
//   overview) or `foot` (landed on that planet).
// A planet pose puts the ship `dist` reaches out on the planet's sun side
// (turned `off` radians round from the line to the sun, so a limb shows
// its terminator), facing the planet, the camera just behind it: the day
// side toward the camera, which is how a visitor should arrive.
// The night side's (NIGHT_POSES, named only) go the other way: a world from
// behind, `off` round from the line to its own star (lighting.js's sunFor
// for a fandom's world), its dark side toward the camera.
// The arrival's pose (FIRST_POSES, named only) is where a new pilot is
// parked on a desktop before the canvas is measured (arrival/parks.js's
// arrivalPark at ARRIVAL_FRAME, under the site's 76 px bar, no turn, its
// distance as made). It is not a flying desktop's under main's quiet HUD,
// whose bar is the flight's 56 px: the first minute makes the park again
// for that once the canvas is measured, a little further down the frame.
// Framed as the chase camera frames it:
// CHASE.dist behind and above the ship, looking CHASE.tilt down along the
// nose. A held pose ends the arrival's crossing (arrival/firstMinute.js), so
// it's measured without one, however long the page took to draw.
import { HOME_RADIUS, ORDER, POSITIONS, REACH, RIM, SUN } from './layout';
import { eclipticToMap, orbitOf } from '../../lib/space/milkyway';
import { UNIVERSE, fullSector, nearestOfKind, orbitAt, stationsOf } from '../expanse/shared/gen';
import { resolvePlace } from './places/resolve';
import { parkPlace } from './places/park';
import { MAW } from './maw';
import { WONDERS } from './deep';
import { SHIP, parkAt } from './ship';
import { byId } from './universes';
import { CHASE, overviewYaw } from './flight';
import { ARRIVAL_FRAME, arrivalPark } from './arrival/parks';
import { HEART } from './sky/place';
import { REGION_SPAN, gasNear, regionGas, regionLook } from '../../lib/space/gas';
import { SECTOR } from '../../lib/space/address';
import { GALAXY_CELL, galaxiesNear } from '../../lib/space/galaxies';
import { sunFor } from './lighting';

// the main belt's poses' distance from the Sun, in AU (2.4: its density fullest, mainBelt.js)
export const BELT_AU = 2.4;

export const POSES = {
  overview: { view: 'map', at: [0, SHIP.height, HOME_RADIUS + 1.5], heading: -overviewYaw(ARRIVAL_FRAME, ARRIVAL_FRAME.rect) },
  // three-quarter on and from a little above, the home sun right behind it:
  // out far enough (in its radii) that the sun's edge is in frame, raised
  // `up` radians, over the belt, so the eye looks down across the ship's top
  // (`up` 0.22: the Sun is the law's size now, 1,437, and 3.8 of its radii out at 0.3 was over deep space's ceiling)
  'falcon-sun': { sunward: SUN.r * 3.8, up: 0.22, back: 1.2, side: 0.2, turn: Math.PI / 4 },
  // home, looking sunward: out from Earth on its night side and a little round, so Earth's limb, the stations
  // and the Sun a whole orbit off are in one frame (what the Sun's size from home is checked against)
  'home-sunward': { planet: 'travel', dist: 2.2, off: 2.3 },
  'middleearth-limb': { planet: 'middleearth', dist: 1.75, off: 0.5 },
  rickmorty: { planet: 'rickmorty', dist: 2.4, off: 0 },
  gaming: { planet: 'gaming', dist: 2.4, off: 0 },
  caribbean: { planet: 'caribbean', dist: 2.4, off: 0 },
  // and the three whose maps were rebaked for parking distance (the near maps, nearMaps.js)
  middleearth: { planet: 'middleearth', dist: 2.4, off: 0 },
  breakingbad: { planet: 'breakingbad', dist: 2.4, off: 0 },
  office: { planet: 'office', dist: 2.4, off: 0 },
  // in the main belt round the Sun, along it, rocks round the ship: `au` from the Sun, where its density is
  // fullest along this line (mainBelt.js's densityField: 0.91 of its most at 2.4 AU), level with its middle
  belt: { au: BELT_AU, angle: 2.2, back: 1.6, rise: 0.35 },
  // as the README's hero: the Maw off to the right, outside its pull
  maw: { out: MAW.reach * 1.35, aside: 0.36, back: 1.6, rise: 0.22 },
  'landing-middleearth': { planet: 'middleearth', dist: 1.6, off: 0, foot: 'middleearth' },
  // parked at the Home station as the autopilot parks, from the overview's
  // side: the home system up close, and how big it is against the ship
  station: { station: 'home', back: 1.6, rise: 0.3 },
  // since the spread (scale.js's SPREAD): at the home system's edge looking
  // out at the furthest world, every world past where it's real a star
  // (farStars.js)
  'far-rim': { rim: 60, back: 1.6, rise: 0.3 },
  // in the Cradle's gas, `inside` of its radius in from its middle on the
  // home side, facing its heart: the fog round the ship (nebula/fog.js)
  'in-nebula': { nebula: 'cradle', inside: 0.45, back: 1.6, rise: 0.3 },
  // the Veil `out` off, on the home side, looking `aside` of it as the
  // Maw's pose does: the cloud a little right of the middle, for the
  // parallax and roll the nebula check measures (scripts/nebula-check.mjs)
  // (`out` in its gas's radii: 3.6, where 20,000 was when the Veil was 5,500 across; nebula/size.js)
  'veil-side': { nebula: 'veil', out: 3.6, aside: 0.105, back: 1.6, rise: 0.3 },
  // falcon-sun from out in the belt, low over its plane: the sun behind the ship, the belt's rocks across
  // it, in the belt's dust (dustLight.js: where the star's glare is strongest)
  'belt-sun': { sunward: orbitOf(BELT_AU), up: 0.04, back: 1.2, side: 0.2, turn: Math.PI / 4 },
};
export const POSE_NAMES = Object.keys(POSES);
// each home station as the autopilot parks at it, the Home one's `station`
// pose for the other five: the stations' look measured on its own
// (scripts/home-stations-look.mjs, universe-check's --poses)
export const HOME_STATION_POSES = Object.fromEntries(['experience', 'projects', 'resume', 'contact', 'terminal'].map((id) => [`station-${id}`, { station: id, back: 1.6, rise: 0.3 }]));
// and the endless space's, measured on their own (scripts/universe-endless-check.mjs,
// universe-check's --poses): past where the rim was, heading out; 50,000 straight
// above the core; parked in the first generated system past it, its orbits at t = 0;
// parked at that sector's first station (lane 3's), its sector made the first time it's asked for
export const ENDLESS_POSES = {
  'old-rim': { out: RIM.outer + 500 },
  'above-core': { up: 50000 },
  'expanse-system': { sector: [1, 0, 0], system: 0, out: 0.8 },
  'expanse-station': { sector: [1, 0, 0], back: 1.6, rise: 0.3 },
};
let stationPose = null; // (made once, when asked: never at import, which every scene load pays for)
export const ENDLESS_POSE_NAMES = Object.keys(ENDLESS_POSES);
// and the first minute's (lane 4c), named only likewise: the arrival, parked for ARRIVAL_FRAME (the frame before the
// canvas is measured, not the quiet HUD's: above)
export const FIRST_POSES = { arrival: { first: true } };
export const FIRST_POSE_NAMES = Object.keys(FIRST_POSES);
// and the sky's (sky/: the band and the heart from where the ship is, the regions' gas), named only
// likewise: half-way to the galaxy's heart and all but at it, nose on it; outside a region's nearest
// body of gas, looking at it; inside that body; and off the first reef's gas, another colour altogether;
// out between the galaxies, half a galaxy's cell from home's, where the deep field is all there is
// (sky/deep.js); and four of its reaches west of the spiral biggest on that sky, level with it, nose on it
export const SKY_POSES = {
  heartward: { toHeart: 0.5 },
  heart: { toHeart: 0.92 },
  'region-edge': { near: [1, 1], off: 60000 },
  'region-in': { near: [1, 1], inside: 0.4 },
  'region-other': { kind: 'reef', off: 60000 },
  between: { between: [0.5, 0.2, 0.5] },
  'galaxy-near': { between: [0.5, 0.2, 0.5], spiral: 4 },
};
export const SKY_POSE_NAMES = Object.keys(SKY_POSES);
// and the light's (systems.js, lighting.js, lib/space/starlight.js), named only likewise: a generated
// system's innermost world and its outermost, each from its sun's side and a way round, so its
// terminator shows (the near one bright, the far one dim, at t = 0); a rogue in the Core's own
// sector and one nine sectors out past the rim, from the side space lights it more; and the
// Wanderer, the hand-made rogue; and a fandom's star's nearest world and its farthest, as a planet's
// pose is taken (Halcyon's Breaking Bad is its nearest, but Marvel's maps load without the bucket)
export const LIGHT_POSES = {
  marvel: { planet: 'marvel', dist: 2.4, off: 0 },
  travel: { planet: 'travel', dist: 2.4, off: 0 },
  // (Earth by its own star's day, a limb's terminator in the picture: what its measured maps are judged by)
  'travel-day': { planet: 'travel', dist: 2.4, off: 0.5, own: true },
  'inner-world': { sector: [1, 0, 0], system: 0, world: 0, dist: 3.2, off: 0.7 },
  'outer-world': { sector: [1, 0, 0], system: 0, world: -1, dist: 3.2, off: 0.7 },
  'rogue-core': { rogue: [0, 0, 0], dist: 3.4 },
  'rogue-rim': { rogue: [9, 0, 0], dist: 3.4 },
  wanderer: { wonder: 'wanderer', dist: 3.6, off: 0.7 },
  // and the three suns given to the neighbourhoods that had none, each from a way off
  vesper: { wonder: 'vesper', dist: 7, off: 0.7 },
  chorus: { wonder: 'chorus', dist: 7, off: 0.7 },
  schism: { wonder: 'schism', dist: 7, off: 0.7 },
};
export const LIGHT_POSE_NAMES = Object.keys(LIGHT_POSES);
// and the night side's: a world seen from its dark side, its star behind it
// a little off the line, as a ship coming round it sees it; a fandom's world
// (planetShading.js) and a generated one (galaxy/bodyShaders.js), each lit by
// the sky there (lib/three/nightSide.js), never a black disc
export const NIGHT_POSES = {
  'middleearth-night': { planet: 'middleearth', dist: 2.4, off: 2.75, own: true },
  'inner-night': { sector: [1, 0, 0], system: 0, world: 0, dist: 3.2, off: 2.75 },
};
export const NIGHT_POSE_NAMES = Object.keys(NIGHT_POSES);
// and the traced light's (lib/three/light/traced.js): the ship parked on the edge of a world's
// shadow from its own star, so the edge crosses the hull, half of it in the shadow and half in the sun
// (`edge`: the turn off the sunward line that puts the ship's middle one radius off the shadow's axis)
export const TRACE_POSES = {
  'middleearth-edge': { planet: 'middleearth', dist: 1, edge: true, own: true, close: { back: 0.9, rise: 0.3 } },
};
export const TRACE_POSE_NAMES = Object.keys(TRACE_POSES);

const sub = (a, b) => a.map((v, i) => v - b[i]);
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((v) => v / l);
};
// level directions: a heading's forward, and the heading of a direction
const ahead = (h) => [-Math.sin(h), 0, -Math.cos(h)];
const headingOf = (d) => Math.atan2(-d[0], -d[2]);
const turnY = (d, a) => [d[0] * Math.cos(a) + d[2] * Math.sin(a), d[1], -d[0] * Math.sin(a) + d[2] * Math.cos(a)];
const UP = [0, 1, 0];

// the camera behind a level ship, a little above, looking past it
const chase = (at, heading, { back = 1.6, rise = 0.3, look = null } = {}) => {
  const f = ahead(heading);
  return { eye: add(add(at, f, -back), UP, rise), look: look ?? add(at, f, 40) };
};

function endlessPose(name, p) {
  if (name === 'old-rim') {
    const at = [p.out, SHIP.height, 0];
    const heading = headingOf([1, 0, 0]);
    return { name, at, heading, ...chase(at, heading) };
  }
  if (name === 'above-core') {
    const at = [0, p.up, 0];
    return { name, at, heading: 0, ...chase(at, 0) };
  }
  if (name === 'expanse-station') {
    if (!stationPose) {
      const st = stationsOf(fullSector(UNIVERSE, ...p.sector, { things: false }))[0];
      const k = parkPlace(resolvePlace(st.id, { t: 0 }), [st.at[0], st.at[2] + 1000], 0);
      const at = [k.x, k.y, k.z];
      stationPose = { name, station: st.id, at, heading: k.heading, ...chase(at, k.heading, { back: p.back, rise: p.rise, look: st.at }) };
    }
    return { ...stationPose, at: [...stationPose.at], eye: [...stationPose.eye], look: [...stationPose.look] };
  }
  const s = fullSector(UNIVERSE, ...p.sector, { things: false }).systems[p.system];
  const at = add(s.at, unit([0.6, 0.15, 0.8]), s.reach * p.out);
  const heading = headingOf(unit(sub([s.at[0], 0, s.at[2]], [at[0], 0, at[2]])));
  return { name, system: s.id, at, heading, ...chase(at, heading, { look: s.at }) };
}

// the sky's: a place found from the space's own numbers when asked (nothing at import), the same each time
function skyPose(name, p) {
  if (p.between) {
    const out = p.between.map((v) => v * GALAXY_CELL * SECTOR);
    if (!p.spiral) return { name, at: out, heading: headingOf([1, 0, 0]), ...chase(out, headingOf([1, 0, 0])) };
    const g = galaxiesNear(out, { most: Infinity }).find((r) => r.kind === 'spiral');
    const at = [g.at[0] - g.reach * p.spiral, g.at[1], g.at[2]];
    const heading = headingOf([1, 0, 0]);
    return { name, galaxy: g.id, at, heading, ...chase(at, heading, { look: g.at }) };
  }
  if (p.toHeart) {
    const at = [HEART[0] * p.toHeart, SHIP.height, HEART[2] * p.toHeart];
    const heading = headingOf(unit([HEART[0], 0, HEART[2]]));
    return { name, at, heading, ...chase(at, heading) };
  }
  let body = null;
  if (p.near) body = gasNear([p.near[0] * REGION_SPAN, 0, p.near[1] * REGION_SPAN], 1)[0];
  else {
    // (the nearest region of the kind that has gas, rings out from home)
    for (let ring = 1; ring < 12 && !body; ring++)
      for (let rz = -ring; rz <= ring && !body; rz++)
        for (let rx = -ring; rx <= ring && !body; rx++) if (Math.max(Math.abs(rx), Math.abs(rz)) === ring && regionLook(rx, rz).kind === p.kind) body = regionGas(rx, rz)[0] ?? null;
  }
  // (west of it, `off` past its edge or `inside` of its radius out from its middle; nose east, on it)
  const at = [body.at[0] - (p.inside ? body.r * p.inside : body.r + p.off), body.at[1], body.at[2]];
  const heading = headingOf([1, 0, 0]);
  return { name, body: body.id, at, heading, ...chase(at, heading) };
}

// the light's: found from the generator's own rows when asked (nothing at import), the same each time
function lightPose(name, p) {
  let c;
  let r;
  let toSun;
  let id;
  if (p.rogue) {
    const sec = fullSector(UNIVERSE, ...p.rogue);
    const row = nearestOfKind([sec], 'rogue', sec.centre ?? p.rogue.map((v) => v * 120000));
    if (!row) return null;
    ({ id } = row);
    c = row.at;
    r = row.size ?? 180; // (a middle-layer wonder's row has no size of its own: the middle of a rogue's range)
    // (no sun: from the side space lights it more, the galaxy's and a little above: rogues.js)
    toSun = unit([-c[0], Math.hypot(...c) * 0.5 + 1 - c[1], -c[2]]);
    toSun = turnY(unit([toSun[0], 0, toSun[2]]), 0.5);
  } else if (p.wonder) {
    const w = WONDERS.find((x) => x.id === p.wonder);
    id = w.id;
    c = w.at;
    r = w.r;
    toSun = turnY(unit([-c[0], 0, -c[2]]), p.off);
  } else {
    const s = fullSector(UNIVERSE, ...p.sector, { things: false }).systems[p.system];
    const row = s.planets.at(p.world);
    id = row.id;
    c = orbitAt(row, 0);
    r = row.radius;
    toSun = turnY(unit([s.at[0] - c[0], 0, s.at[2] - c[2]]), p.off);
  }
  const at = add(c, toSun, p.dist * r);
  const heading = headingOf([-toSun[0], 0, -toSun[2]]);
  return { name, world: id, at, heading, ...chase(at, heading, { back: 2.4, rise: 0.25, look: c }) };
}

// the arrival on a desktop as parked before the canvas is measured, the camera where the chase camera has it at rest: CHASE.dist back along the view,
// which looks CHASE.tilt down along the nose (made when asked: nothing at import)
function firstPose(name) {
  const { ship } = arrivalPark({ view: ARRIVAL_FRAME });
  const at = [ship.x, ship.y, ship.z];
  const f = ahead(ship.heading);
  const tilt = CHASE.tilt - ship.pitch;
  const view = add(f.map((v) => v * Math.cos(tilt)), UP, -Math.sin(tilt));
  const eye = add(at, view, -CHASE.dist);
  return { name, arrival: true, at, heading: ship.heading, eye, look: add(eye, view, 40) };
}

export function poseFor(name, { positions = POSITIONS, sun = SUN.at, reach = REACH } = {}) {
  if (ENDLESS_POSES[name]) return endlessPose(name, ENDLESS_POSES[name]);
  if (FIRST_POSES[name]) return firstPose(name);
  if (SKY_POSES[name]) return skyPose(name, SKY_POSES[name]);
  if (LIGHT_POSES[name] && !LIGHT_POSES[name].planet) return lightPose(name, LIGHT_POSES[name]);
  if (NIGHT_POSES[name] && !NIGHT_POSES[name].planet) return lightPose(name, NIGHT_POSES[name]);
  const p = POSES[name] ?? HOME_STATION_POSES[name] ?? LIGHT_POSES[name] ?? NIGHT_POSES[name] ?? TRACE_POSES[name];
  if (!p) return null;
  if (p.planet) {
    const c = positions[p.planet];
    // along the level line to the sun (a planet's sun is seldom far above
    // or below it; `own`, the star that lights it, else the home sun),
    // turned `off` round
    const way = p.own ? sunFor(p.planet, { positions }) : sub(sun, c);
    // (on a shadow's edge: a radius off its axis, behind the world)
    const off = p.edge ? Math.PI - Math.asin(Math.min(1, byId(p.planet).size / (p.dist * reach[p.planet]))) : p.off;
    const toSun = turnY(unit([way[0], 0, way[2]]), off);
    const at = add(c, toSun, p.dist * reach[p.planet]);
    const heading = headingOf([-toSun[0], 0, -toSun[2]]);
    // (`close`: the camera near the ship and on it, the world behind: a look at the hull itself)
    const eye = p.close ? chase(at, heading, { ...p.close, look: at }) : chase(at, heading, { back: 2.4, rise: 0.25, look: c });
    return { name, planet: p.planet, dist: p.dist, foot: p.foot ?? null, at, heading, ...eye };
  }
  if (p.view === 'map') return { name, view: 'map', at: p.at, heading: p.heading, eye: null, look: null };
  if (p.sunward) {
    // out from the sun a way, the eye further out on the same line (a
    // little aside), so the ship's against the sun
    // (level in the Sun's own plane, the ecliptic tilted onto the map, lib/space/milkyway.js's eclipticToMap: the
    // Solar System's band a ship flies in there, ship.js's bandAt; its up the ecliptic's north)
    const flat = unit([0.6, 0, 0.8]);
    const level = eclipticToMap(flat);
    const up = eclipticToMap(UP);
    const away = add(level.map((v) => v * Math.cos(p.up)), up, Math.sin(p.up));
    const at = add(sun, away, p.sunward);
    const eye = add(add(at, away, p.back), eclipticToMap(turnY(flat, Math.PI / 2)), p.side);
    return { name, at, heading: headingOf(eclipticToMap(turnY(flat, Math.PI + p.turn))), eye, look: at };
  }
  if (p.station) {
    const k = parkAt(p.station, [0, HOME_RADIUS]);
    const at = [k.x, k.y, k.z];
    // (the chase along the nose, which is on the mouth: parked 800 m off it since the stations grew to their true size,
    // 2026-12-17, the body over it fills the frame; it looked at the station's middle till then)
    return { name, station: p.station, at, heading: k.heading, ...chase(at, k.heading, { back: p.back, rise: p.rise }) };
  }
  if (name === 'far-rim') {
    const far = ORDER.filter((id) => byId(id).kind !== 'core').reduce((a, b) => (Math.hypot(positions[a][0], positions[a][2]) > Math.hypot(positions[b][0], positions[b][2]) ? a : b));
    const out = unit([positions[far][0], 0, positions[far][2]]);
    const at = add([0, SHIP.height, 0], out, HOME_RADIUS + p.rim);
    const heading = headingOf(out);
    return { name, toward: far, at, heading, ...chase(at, heading, { back: p.back, rise: p.rise, look: positions[far] }) };
  }
  if (name === 'belt') {
    const R = orbitOf(p.au);
    // (on the ring in the Sun's own plane, the ecliptic tilted onto the map: lib/space/milkyway.js's eclipticToMap)
    const at = add(sun, eclipticToMap([Math.cos(p.angle), 0, Math.sin(p.angle)]), R);
    // along the ring, the way the rocks go round
    const heading = headingOf(eclipticToMap([-Math.sin(p.angle), 0, Math.cos(p.angle)]));
    return { name, at, heading, ...chase(at, heading, p) };
  }
  if (p.nebula) {
    const w = WONDERS.find((x) => x.id === p.nebula);
    const home = unit([sun[0] - w.at[0], 0, sun[2] - w.at[2]]);
    if (p.inside) {
      const at = add(w.at, home, p.inside * (w.cloud ?? w.r)); // (in its gas)
      const heading = headingOf(unit([w.at[0] - at[0], 0, w.at[2] - at[2]]));
      return { name, nebula: w.id, at, heading, ...chase(at, heading, { back: p.back, rise: p.rise, look: w.at }) };
    }
    const out = p.out * (w.cloud ?? w.r);
    const at = add(w.at, home, out);
    const look = add(w.at, turnY(home, -Math.PI / 2), out * p.aside);
    const heading = headingOf(unit(sub(look, at)));
    return { name, nebula: w.id, at, heading, ...chase(at, heading, { back: p.back, rise: p.rise, look }) };
  }
  // the Maw: out on the home side of it, level, facing a point to its left
  const home = unit([sun[0] - MAW.at[0], 0, sun[2] - MAW.at[2]]);
  const at = add(MAW.at, home, p.out);
  const left = turnY(home, -Math.PI / 2);
  const look = add(MAW.at, left, p.out * p.aside);
  const heading = headingOf(unit(sub(look, at)));
  return { name, at, heading, ...chase(at, heading, { back: p.back, rise: p.rise, look }) };
}
