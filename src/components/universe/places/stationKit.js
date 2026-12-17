// What a generated station looks like: its family, by its area, and its
// archetype, by its trade type (or a pirate haven's or a ship graveyard's own),
// which pick the plan it is built from (stationPlans.js), and how that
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
// SPAN: what a planned model's longest side was drawn at, in its station's sizes, before a plan was in metres
//   (kept for the stations' measure, which reads it, until it reads stationPlans.js's lengthOf)
// mouthIn(model) → a model's hangar mouth in its own frame (metres, about its box's middle): its
//   plan's (stationPlans.js's planMouth), where its hangar is built; every one opens sideways
// mouthOf(kind, at, size) → { at, face, r }: that station's mouth where the map draws it (its
//   at, turned and tipped as stationLook.js turns it, its plan's metres at MAP_METRE: its size sizes
//   nothing of a planned station), face a unit vector out of it; kind null for the built station,
//   whose docking arm's cradle hangs under its pole, `size` across

import { MAP_METRE } from '../../../data/hulls';
import { hash64 } from '../../expanse/shared/gen';
import { STATION_TYPES, stationTypeOf } from '../market/stations';
import { planMouth, planned } from './stationPlans';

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

export const SPAN = 1.7;

const m = (at, face, r) => Object.freeze({ at: Object.freeze(at), face: Object.freeze(face), r });
// (v turned as three.js turns by an Euler in its own order, XYZ: about z, then y, then x)
function turned([x, y, z], [ax, ay, az]) {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(ax), Math.sin(ax), Math.cos(ay), Math.sin(ay), Math.cos(az), Math.sin(az)];
  const x1 = cz * x - sz * y;
  const y1 = sz * x + cz * y;
  const x2 = cy * x1 + sy * z;
  const z2 = -sy * x1 + cy * z;
  return [x2, cx * y1 - sx * z2, sx * y1 + cx * z2];
}

// (the built station's cradle, under its pole: stationLook.js's hull)
const CRADLE = m([0, -0.79, 0], [0, -1, 0], 0.17);
// (a model's mouth in its own frame: its plan's, where its hangar is built)
export const mouthIn = (model) => (planned(model) ? planMouth(model) : null);
export function mouthOf(kind, at, size) {
  const mouth = kind ? mouthIn(kind.model) : CRADLE;
  if (!mouth) return null;
  const k = kind ? MAP_METRE : size;
  const turn = kind ? [kind.tilt[0], kind.yaw, kind.tilt[1]] : [0, 0, 0];
  const p = turned(mouth.at, turn);
  return { at: [at[0] + p[0] * k, at[1] + p[1] * k, at[2] + p[2] * k], face: turned(mouth.face, turn), r: mouth.r * k };
}

