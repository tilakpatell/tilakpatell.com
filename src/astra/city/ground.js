// What the ground under a city needs of it (the terrain lane's city ground,
// src/astra/cityground.js, reads this): the district a direction is in, as a
// pure function of the direction alone, the same in JavaScript and in GLSL
// (far.js's cfDistrictOf). The ground cuts, fills and terraces itself to seat
// the district; the city stands on what it gives back.
import { basinAt, districtAt, trenchAt } from './districts.js';

// The steepest a district's building plates may lean, as rise over run, by
// kind: towers and sheds want flat plates; old towns and low suburbs follow
// their hills; a park keeps its ground; water and open ground are not seated.
export const PLATE_SLOPE = Object.freeze({ core: 0.02, high: 0.03, mid: 0.05, old: 0.12, low: 0.1, works: 0.015, port: 0.01, heat: 0.02, park: 0.25, water: 0, open: 1, none: 1 });

// `{ id, built, kind, centre, plateSlopeMax, on, depth }`: the district's id
// (its hash, an unsigned 32-bit integer), how much of it is built (1 for a
// built kind, 0 for a park, water, open ground or none), its kind, its centre
// (a unit direction), the steepest its plates may lean, and what the direction
// itself is on: 'hub' (a hub's basin, open paving at the surface), 'trench' (a
// trench cut `depth` metres down) or null.
export function districtOf(direction, g, ground) {
  const { district } = districtAt(direction, g, ground);
  const trench = basinAt(direction, g) ? null : trenchAt(direction, g);
  return {
    id: district.id >>> 0,
    built: district.law.built ? 1 : 0,
    kind: district.kind,
    centre: district.centre,
    plateSlopeMax: PLATE_SLOPE[district.kind],
    on: basinAt(direction, g) ? 'hub' : trench ? 'trench' : null,
    depth: trench ? trench.depth : 0,
  };
}
