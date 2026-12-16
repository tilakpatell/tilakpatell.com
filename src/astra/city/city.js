// The one city function: what stands at a direction on a world that has a city.
// The march, the kit, collision and the tests all read this, so they agree.
import { arterialAt, districtAt, gridOf, trenchAt, valueAt } from './districts.js';
import { lotAt } from './lots.js';
import { heightOf, massOf, roofAt } from './massing.js';
import { streetAt } from './streets.js';

export { gridOf };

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
  const lot = lotAt(where.u, where.v, where.w, where.d, law, district.id, where.bi, where.bj);
  const { height, storeys } = heightOf(law, value, g.profile.rise ?? 1, lot.id);
  const tiers = massOf(lot.width, lot.depth, height, where.front, law, lot.id);
  const roof = roofAt(lot.x, lot.y, lot.width, lot.depth, tiers);
  return { ...base, roof, lot: { ...lot, height, storeys, tiers, front: where.front } };
}
