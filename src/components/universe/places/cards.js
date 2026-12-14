// A generated place's card: what a star system, planet, moon, station or
// thing out in the endless universe is called, what it is, a line about it
// and its facts, in the glossary's words (words.js's PLACE), and the numbers
// it's parked and shown by. It reads the generator's rows and changes and
// stores nothing, so a card is made afresh each time it's asked for. Pure (no
// React, DOM or three.js). It is on the generator's side: a page that loads
// the nav takes places/ids.js, never this.
//
// THING_CARDS: { [kind]: { type, about, color, solid, far, move? } }, a row
//   for each kind of thing the generator makes (the lattice's and the legacy
//   wonders') and a default. far is how far off it's listed round the ship:
//   the far plane, since the far layer draws every kind as a disc out to
//   there. move(row, t) → [x, y, z] is for a kind that moves on the shared
//   clock (none yet). It's `move`, not `at`, because a destination's `at` is
//   where it is. A new kind gets a row here (cards.test.js fails without one).
// placeCard(found) → Card | null. found is placeIn's { kind, row, sector },
//   with the system for a planet, moon or station and the planet for a moon
//   (each found from the sector by the row's id when it isn't given).
// Card: { kind: 'star' | 'world' | 'station' | 'wonder', sub (the star's
//   class, the body's type, or the thing's kind), name, type, about, facts:
//   [[label, value]…], color, r (its size), reach (how far from its middle
//   it reaches), deep (parked further off), solid, dock, land, faction ({ id,
//   name } | null), system (its system's id, a system's own; null for a
//   thing), span (a system's reach, else null), move (the thing's card's, else
//   null), stand ({ at, reach } | null: what of it a ship parks at where that
//   isn't its middle, a ringworld's band: gargantuans.js's gargantuanStand) }
// placeLook(kind, row) → { kind, sub, name, r, reach, deep, solid, color, move, stand? }:
//   the card's own, from the row alone (kind is placeIn's), with no words
//   made and no system looked for, for a row round the ship (around.js)
// placeReach(kind, row) → the card's reach, from the row alone, making nothing
// planetTraits(row, sys) → a planet's traits (lib/space/traits.js) at its sector's distance out;
//   a planet's card carries them as `traits`, and its facts say them (traitFacts(traits, moonName))
// thingCardOf(kind) → THING_CARDS' row for a thing's kind, or the default's

import { parseSpaceId } from '../../../lib/space/address.js';
import { systemAtNumber } from '../../../lib/space/families';
import { KINDS, THING_KINDS, WONDER_DRAWN, companionsOf, companionsReach, gargantuanStand } from '../../expanse/shared/gen';
import { CATALOGUE_CARDS } from '../things/cards';
import { PLACE } from '../words';
import { goodById } from '../market/goods';
import { STAR_HEAT } from '../starHeat';
import { planetRowOf } from '../../../lib/space/planetLook.js';
import { traitsOfPlanet } from '../../../lib/space/traits.js';
import { REGION_KINDS } from '../../../lib/space/regions.js';
import { regionOf } from '../regionOf';

// a planet's traits (lib/space/traits.js), at its sector's distance out
export function planetTraits(row, sys) {
  const a = parseSpaceId(row.id);
  const d = a ? Math.max(Math.abs(a.sx), Math.abs(a.sy ?? 0), Math.abs(a.sz)) : 0;
  // (a generated region leans its planets: the Core's and the neighbourhoods' don't)
  const r = a ? regionOf([a.sx, a.sy ?? 0, a.sz]) : null;
  const region = r && REGION_KINDS.some((k) => k.id === r.kind) ? r : null;
  return traitsOfPlanet({ ...planetRowOf(row), system: { hazard: sys?.hazard ?? null } }, { d, region });
}
const goodName = (id) => goodById(id)?.name ?? PLACE.good[id] ?? id;
// what a planet's traits add to its card's facts, in their order
export function traitFacts(t, moonName = (k) => String(k + 1)) {
  const f = [[PLACE.facts.resources, t.resources.map((r) => goodName(r.id)).join(', ')]];
  if (t.rare) f.push([PLACE.facts.rare, goodName(t.rare.id)]);
  if (t.anomaly) f.push([PLACE.facts.anomaly, PLACE.anomaly[t.anomaly.id]]);
  if (t.ruins) f.push([PLACE.facts.ruins, PLACE.yes]);
  if (t.secret) f.push([PLACE.facts.secret, PLACE.secret(moonName(t.secret.moon), t.secret.kind)]);
  if (t.station) f.push([PLACE.facts.station, PLACE.yes]);
  if (t.hazard) f.push([PLACE.facts.danger, PLACE.danger(t.hazard.id, t.hazard.level)]);
  return f;
}

// The universe camera's far plane (scene.js's 45,000). Lane 2's levels.js
// exports the same FAR once it's on main; around.js lists by it too.
export const FAR = 45000;

const GIANTS = new Set(['gas', 'ringed']); // no ground to land on
const MOON_COLOR = { rocky: '#8a8178', icy: '#cfe3ee' };
const STATION_COLOR = '#9fd8ff'; // the nav map's blue

const look = (kind) => THING_KINDS.find((k) => k.kind === kind)?.look.color;
const thing = (kind, color, more = {}) => ({ type: PLACE.thing[kind], about: PLACE.about[kind], color, solid: true, far: FAR, ...more });

// (the legacy wonders' colours, as the Expanse's sectors drew them)
export const THING_CARDS = {
  rock: thing('rock', look('rock')),
  ice: thing('ice', look('ice')),
  derelict: thing('derelict', look('derelict')),
  rogue: thing('rogue', look('rogue')),
  nebula: thing('nebula', '#b48cff', { solid: false }),
  pulsar: thing('pulsar', '#b8f4ff'),
  default: thing('default', '#b8c2d0'),
  // (lane 4a's kinds, listed out to the far plane unless their card says otherwise)
  ...Object.fromEntries(Object.entries(CATALOGUE_CARDS).map(([k, c]) => [k, { far: FAR, ...c }])),
};

const NONE = { facts: [], solid: true, dock: false, land: false, faction: null, system: null, span: null, move: null, stand: null };

function systemOf({ kind, row, sector, system }) {
  if (system) return system;
  if (kind === 'station') return sector?.systems?.[row.i];
  return systemAtNumber(sector, parseSpaceId(row.id)?.system);
}

// (a lattice thing, a sector's extra or a legacy wonder; a kind with no row
// of its own, or one named like an object's own key, takes the default's)
export const thingCardOf = (kind) => (Object.hasOwn(THING_CARDS, kind) ? THING_CARDS[kind] : THING_CARDS.default);

// (a middle-layer wonder is drawn, and solid, at a share of its size: WONDER_DRAWN. Its card's size is that, and it
// is parked by twice that, so a pulsar or a derelict fills the view as a rogue world always has, whose share is half)
// A lone rock or ice shard is drawn, and solid, at the catalogue's body (twice its size: expanse/scene/nearThings.js's
// drawnScale), and parked by that, just off the skin it shows)
const LUMPS = new Set(['rock', 'ice']);
const drawn = (kind, row) => (kind === 'wonder' && WONDER_DRAWN[row.kind] ? row.size * WONDER_DRAWN[row.kind] : LUMPS.has(row.kind) ? row.size * KINDS[row.kind].body : row.size);
const berth = (kind, row) => (kind === 'wonder' && WONDER_DRAWN[row.kind] ? 2 * drawn(kind, row) : LUMPS.has(row.kind) ? drawn(kind, row) : row.size);

// (a system reaches out past its companions' heat, wherever they are on their way round, so a ship parked at it
// is never in a star's: starHeat.js. A bound from the planets' orbits, so no planet's moons are made for it; a row
// with no planets or seed is a size alone)
const companionHeat = (row) => (row.planets && row.seed !== undefined ? companionsReach(row, STAR_HEAT.edge) : 0);

export function placeReach(kind, row) {
  if (kind === 'system') return Math.max(row.star.size * 2, companionHeat(row));
  if (kind === 'planet') return Math.max(1.9 * row.radius, row.ringBand?.outer ?? 0);
  if (kind === 'moon') return 1.9 * row.radius;
  if (kind === 'station') return 1.5 * row.size;
  return thingCardOf(row.kind).solid ? 1.2 * berth(kind, row) : 0;
}

export function placeLook(kind, row) {
  const reach = placeReach(kind, row);
  if (kind === 'system') return { kind: 'star', sub: row.star.class, name: row.name, r: row.star.size, reach, deep: true, solid: true, color: row.star.color, move: null };
  if (kind === 'planet') return { kind: 'world', sub: row.type, name: row.name, r: row.radius, reach, deep: false, solid: true, color: row.color, move: null };
  if (kind === 'moon') return { kind: 'world', sub: row.type, name: row.name, r: row.radius, reach, deep: false, solid: true, color: MOON_COLOR[row.type], move: null };
  if (kind === 'station') return { kind: 'station', sub: 'station', name: row.name, r: row.size, reach, deep: false, solid: true, color: STATION_COLOR, move: null };
  const c = thingCardOf(row.kind);
  return { kind: 'wonder', sub: row.kind, name: row.name ?? c.type, r: c.solid ? drawn(kind, row) : 0, reach, deep: true, solid: c.solid, color: c.color, move: c.move ?? null, stand: row.gargantuan ? gargantuanStand(row) : null };
}

function systemCard(row, sector) {
  const star = PLACE.star[row.star.class];
  const station = Boolean(sector?.stations?.some((st) => st.i === row.i));
  const facts = [
    [PLACE.facts.planets, String(row.planets.length)],
    [PLACE.facts.held, row.faction.name],
    [PLACE.facts.traffic, PLACE.traffic(row.traffic)],
  ];
  if (row.hazard) facts.push([PLACE.facts.hazard, PLACE.hazard[row.hazard]]);
  return {
    ...NONE,
    ...placeLook('system', row),
    type: PLACE.system(star),
    about: PLACE.about.system({ star, planets: row.planets.length, station, held: PLACE.held(row.faction.name), companions: companionsOf(row).map((c) => PLACE.star[c.class].toLowerCase()) }),
    facts,
    faction: row.faction,
    system: row.id,
    span: row.reach,
  };
}

function planetCard(row, sys) {
  const type = PLACE.planet[row.type];
  const moons = row.moonList?.length ?? row.moons;
  const rings = Boolean(row.rings);
  const facts = [
    [PLACE.facts.system, sys.name],
    [PLACE.facts.moons, String(moons)],
  ];
  if (rings) facts.push([PLACE.facts.rings, PLACE.yes]);
  const traits = planetTraits(row, sys);
  facts.push(...traitFacts(traits, (k) => row.moonList?.[k]?.name ?? `${row.name} ${k + 1}`));
  return {
    ...NONE,
    ...placeLook('planet', row),
    traits,
    type,
    about: PLACE.about.planet({ type, system: sys.name, moons, rings }),
    facts,
    land: !GIANTS.has(row.type),
    faction: sys.faction ?? null,
    system: sys.id,
  };
}

function moonCard(row, planet, sys) {
  const type = PLACE.moon[row.type];
  return {
    ...NONE,
    ...placeLook('moon', row),
    type,
    about: row.mined ? PLACE.about.mined({ planet: planet.name }) : PLACE.about.moon({ type, planet: planet.name, system: sys.name }),
    facts: [
      [PLACE.facts.planet, planet.name],
      [PLACE.facts.system, sys.name],
      ...(row.mined ? [[PLACE.facts.mined, PLACE.mined]] : []),
    ],
    land: true,
    faction: sys.faction ?? null,
    system: sys.id,
  };
}

function stationCard(row, sys) {
  const faction = row.faction ?? sys.faction;
  return {
    ...NONE,
    ...placeLook('station', row),
    type: PLACE.station,
    about: PLACE.about.station({ system: sys.name, held: PLACE.held(faction.name) }),
    facts: [
      [PLACE.facts.system, sys.name],
      [PLACE.facts.held, faction.name],
      [PLACE.facts.traffic, PLACE.traffic(sys.traffic)],
    ],
    dock: true,
    faction,
    system: row.system ?? sys.id,
  };
}

function thingCard(kind, row) {
  const c = thingCardOf(row.kind);
  return {
    ...NONE,
    ...placeLook(kind, row),
    type: c.type,
    about: c.about,
    land: c.land?.(row) ?? false,
    faction: row.faction ?? null,
  };
}

export function placeCard(found) {
  if (!found?.row) return null;
  const { kind, row } = found;
  if (kind === 'system') return systemCard(row, found.sector);
  if (kind !== 'planet' && kind !== 'moon' && kind !== 'station') return thingCard(kind, row);
  const sys = systemOf(found);
  if (!sys) return null;
  if (kind === 'planet') return planetCard(row, sys);
  if (kind === 'station') return stationCard(row, sys);
  const planet = found.planet ?? sys.planets[parseSpaceId(row.id)?.planet];
  return planet ? moonCard(row, planet, sys) : null;
}
