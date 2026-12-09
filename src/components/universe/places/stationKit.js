// What a generated station looks like: its family, by its area, and its
// archetype, by its trade type (or a pirate haven's or a ship graveyard's own),
// which pick the Meshy model it wears (scripts/meshy-stations.mjs), and how that
// one station is turned and tinted, from its seed, so two of a kind in a system
// aren't the same. Pure, tested.
//
// The families (the docks' design, part B): Rick and Morty's in the Curve and its
// Rift, Star Wars' in the Maelstrom's mouth and the Star Wars galaxy, and the
// universe's own everywhere else. A haven and a graveyard are regions of the
// Expanse, so only the universe's own has those two.
//
// FAMILY_OF: { [area id]: family }; FAMILIES; ARCHETYPES: { [family]: [archetype…] }
// familyOf(area) → 'own' | 'rm' | 'sw'
// archetypeOf(type, area) → an archetype the family has (a type it hasn't: its frontier's)
// stationModelOf(family, archetype) → the model's name, 'st-<family>-<archetype>'
// stationKindOf(station, area) → { family, archetype, model, type, yaw, tilt, tint }
//   station: { id, seed? } (expanse/gen/stations.js's); type: market/stations.js's stationTypeOf, as the
//   market reads it; yaw: 0…2π about the pole; tilt: [x, z], a little off it; tint: [r, g, b] near white, a
//   multiplier on the model's own colours
// stationUrl(model, { light }) → its file (light: the light cut, drawn from further off)

import { hash64 } from '../../expanse/shared/gen';
import { STATION_TYPES, stationTypeOf } from '../market/stations';

export const FAMILY_OF = Object.freeze({ rift: 'rm', curve: 'rm', maelstrom: 'sw', starwars: 'sw' });
export const FAMILIES = Object.freeze(['own', 'rm', 'sw']);
const TYPES = Object.keys(STATION_TYPES);
export const ARCHETYPES = Object.freeze({
  own: Object.freeze([...TYPES, 'haven', 'grave']),
  rm: Object.freeze([...TYPES]),
  sw: Object.freeze([...TYPES]),
});
const OWN_AREAS = new Set(['haven', 'grave']);

export const familyOf = (area) => FAMILY_OF[area?.id] ?? 'own';

export function archetypeOf(type, area) {
  const family = familyOf(area);
  if (family === 'own' && OWN_AREAS.has(area?.id)) return area.id;
  return ARCHETYPES[family].includes(type) ? type : 'frontier';
}

export const stationModelOf = (family, archetype) => `st-${family}-${archetype}`;

// (a number 0…1 from the station's id and a salt: the Expanse's hash, so it's the same in a worker and here)
const unit = (id, salt) => Number(hash64('station-look', salt, String(id)) % 1000003n) / 1000003;

export function stationKindOf(station, area) {
  const id = String(station?.id ?? '');
  const type = stationTypeOf(id, area);
  const family = familyOf(area);
  const archetype = archetypeOf(type, area);
  // (a little off white, each channel its own, so the same model reads as another station's: never darker
  // than 0.82 of its own colours, which the model's lit windows and lamps keep)
  const tint = [0, 1, 2].map((k) => 0.82 + 0.18 * unit(id, `tint${k}`));
  return {
    family,
    archetype,
    model: stationModelOf(family, archetype),
    type,
    yaw: unit(id, 'yaw') * Math.PI * 2,
    tilt: [(unit(id, 'tx') - 0.5) * 0.3, (unit(id, 'tz') - 0.5) * 0.3],
    tint,
  };
}

export const stationUrl = (model, { light = false } = {}) => `/models/universe/stations/${model.replace(/^st-/, '')}${light ? 'lo' : ''}.glb`;
