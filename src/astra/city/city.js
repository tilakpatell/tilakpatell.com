// The one city function: what stands at a direction on a world that has a city.
// The march, the kit, collision and the tests all read this, so they agree.
import { arterialAt, basinAt, districtAt, gridOf, towerRoof, trenchAt, valueAt } from './districts.js';
import { hash, unit } from './hash.js';
import { lotAt } from './lots.js';
import { heightOf, massOf, roofAt } from './massing.js';
import { streetAt } from './streets.js';

export { gridOf };

// The share of a built district's blocks left open, and the share one building
// takes whole.
export const OPEN_BLOCKS = 0.04;
export const WHOLE_BLOCKS = 0.07;

// A road's albedo, worn asphalt.
export const ROAD_TONE = 0.1;

// `g` is `gridOf(profile, radiusKm)`. `ground(direction) → { sea, slope }` is
// the world's own land, when the caller has it. Returns null where there is no
// city, else `{ kind, value, district, street, roof, tone, lot }`: `street` is
// the width in metres of the street the point is on (0 in a lot), `roof` the
// metres of building over the ground there, `tone` the albedo seen from above.
export function cityAt(direction, g, ground) {
  const value = valueAt(direction, g);
  if (value <= 0.02) return null;
  const basin = basinAt(direction, g);
  if (basin) {
    const roof = basin.hub.megatower ? towerRoof(basin.hub, basin.r) : 0;
    return { kind: 'hub', value, district: null, street: roof > 0 ? 0 : 2 * basin.hub.basin, roof, tone: roof > 0 ? 0.2 : 0.09, basin, lot: null };
  }
  const trench = trenchAt(direction, g);
  if (trench) return { kind: 'trench', value, district: null, street: 2 * trench.half, roof: 0, tone: 0.07, trench, lot: null };
  const at = districtAt(direction, g, ground), district = at.district, law = district.law;
  const base = { kind: district.kind, value, district, street: 0, roof: 0, tone: law.tone, lot: null };
  if (district.kind === 'none') return null;
  if (!law.built) return base;
  const arterial = arterialAt(district, at.s, at.t);
  if (arterial) return { ...base, street: arterial, tone: ROAD_TONE };
  const where = streetAt(at.x, at.y, district.pattern);
  if (where.street) return { ...base, street: where.street, tone: ROAD_TONE };
  // A block here and there is left open (a park or a square), and now and then
  // one building takes a whole block.
  const sort = unit(district.id, where.bi, where.bj, 61);
  if (sort < OPEN_BLOCKS) return { ...base, open: sort < OPEN_BLOCKS * 0.6 ? 'park' : 'square', tone: sort < OPEN_BLOCKS * 0.6 ? 0.11 : 0.2 };
  const lot = sort < OPEN_BLOCKS + WHOLE_BLOCKS
    ? { row: 0, index: 0, x0: 0, y0: 0, width: where.w, depth: where.d, x: where.u, y: where.v, back: Math.min(where.v, where.d - where.v), rows: 1, id: hash(district.id, where.bi, where.bj, 62) }
    : lotAt(where.u, where.v, where.w, where.d, law, district.id, where.bi, where.bj);
  const { height, storeys } = heightOf(law, value, g.profile.rise ?? 1, lot.id);
  const tiers = massOf(lot.width, lot.depth, height, where.front, law, lot.id);
  const roof = roofAt(lot.x, lot.y, lot.width, lot.depth, tiers);
  return { ...base, roof, lot: { ...lot, height, storeys, tiers, front: where.front } };
}
