// The one city function: what stands at a direction on a world that has a city.
// The march, the kit, collision and the tests all read this, so they agree.
import { shaftOf, stackOf } from './decks.js';
import { arterialAt, basinAt, ceilingAt, districtAt, forecourtAt, gridOf, towerRoof, trenchAt, valueAt } from './districts.js';
import { hash, unit } from './hash.js';
import { lotAt } from './lots.js';
import { buildingOn, massOf, roofAt } from './massing.js';
import { streetAt } from './streets.js';

export { gridOf };

// The share of a built district's blocks left open, and the share one building
// takes whole.
export const OPEN_BLOCKS = 0.04;
export const WHOLE_BLOCKS = 0.07;

// A road's albedo, worn asphalt.
export const ROAD_TONE = 0.1;

// A district's shaft, when it has one that lies wholly on its own ground. A
// district's borders wander, so a shaft drawn from its lattice cell could reach
// into a neighbour, whose lots would then stand in it: such a district has no
// shaft. Remembered on the district.
export function shaftIn(district, g, ground) {
  if (district.shaft !== undefined) return district.shaft;
  let shaft = shaftOf(district, g.profile);
  for (let k = 0; shaft && k < 9; k++) {
    const a = k * Math.PI / 4, r = k === 8 ? 0 : shaft.radius + 20, x = shaft.x + Math.cos(a) * r, y = shaft.y + Math.sin(a) * r;
    const v = [0, 1, 2].map((n) => district.centre[n] + (x * district.e1[n] + y * district.e2[n]) / g.radius), l = Math.hypot(v[0], v[1], v[2]);
    if (districtAt([v[0] / l, v[1] / l, v[2] / l], g, ground).district !== district) shaft = null;
  }
  district.shaft = shaft;
  return shaft;
}

// Whether a lot whose middle is at (x, y) of a district's flat frame stands:
// the middle is in that district, on none of its arterials, off a monument's
// forecourt, outside a hub's basin and out of a trench (where `cityAt` says
// 'hub' or 'trench'). Returns 0 when it does not, else the most it may rise
// there (Infinity where nothing holds it down).
export function lotStands(district, g, x, y, ground) {
  const v = [0, 1, 2].map((k) => district.centre[k] + (x * district.e1[k] + y * district.e2[k]) / g.radius), l = Math.hypot(v[0], v[1], v[2]);
  const d = [v[0] / l, v[1] / l, v[2] / l], at = districtAt(d, g, ground);
  if (at.district !== district || arterialAt(district, at.s, at.t) !== 0 || forecourtAt(d, g)) return 0;
  if (basinAt(d, g) || trenchAt(d, g)) return 0;
  const shaft = shaftIn(district, g, ground);
  if (shaft && Math.hypot(x - shaft.x, y - shaft.y) < shaft.radius + 10) return 0;
  return ceilingAt(d, g);
}

// `g` is `gridOf(profile, radiusKm)`. `ground(direction) → { sea, slope }` is
// the world's own land, when the caller has it. Returns null where there is no
// city, else `{ kind, value, district, street, roof, tone, lot }`: `street` is
// the width in metres of the street the point is on (0 in a lot), `roof` the
// metres of building over the ground there, `tone` the albedo seen from above.
export function cityAt(direction, g, ground) {
  const value = valueAt(direction, g);
  if (value <= 0.02) return null;
  const basin = forecourtAt(direction, g) ? null : basinAt(direction, g);
  if (forecourtAt(direction, g)) return { kind: 'court', value, district: null, street: 0, roof: 0, tone: 0.22, lot: null };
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
  // In a vertical city a street is a canyon: its floor is the stack's depth down.
  const stack = stackOf(g.profile, law), shaft = shaftIn(district, g, ground);
  if (shaft && Math.hypot(at.x - shaft.x, at.y - shaft.y) < shaft.radius) return { ...base, kind: 'shaft', floor: -shaft.depth, tone: 0.05, shaft };
  const where = streetAt(at.x, at.y, district.pattern);
  if (where.street) return { ...base, street: where.street, floor: -stack.depth, tone: ROAD_TONE };
  // A block here and there is left open (a park or a square), and now and then
  // one building takes a whole block.
  const sort = unit(district.id, where.bi, where.bj, 61);
  if (sort < OPEN_BLOCKS) return { ...base, open: sort < OPEN_BLOCKS * 0.6 ? 'park' : 'square', tone: sort < OPEN_BLOCKS * 0.6 ? 0.11 : 0.2 };
  const lot = sort < OPEN_BLOCKS + WHOLE_BLOCKS
    ? { row: 0, index: 0, x0: 0, y0: 0, width: where.w, depth: where.d, x: where.u, y: where.v, back: Math.min(where.v, where.d - where.v), rows: 1, id: hash(district.id, where.bi, where.bj, 62) }
    : lotAt(where.u, where.v, where.w, where.d, law, district.id, where.bi, where.bj);
  // A lot stands when its middle is in this district and off its arterials, so a
  // building is whole or not there: the arterial's edge follows the lot lines.
  const c = Math.cos(district.pattern.angle), sn = Math.sin(district.pattern.angle);
  const mp = lot.x0 + lot.width / 2 - where.u, mq = lot.y0 + lot.depth / 2 - where.v;
  const ceiling = lotStands(district, g, at.x + mp * c - mq * sn, at.y + mp * sn + mq * c, ground);
  if (!ceiling) return { ...base, street: 30, floor: -stack.depth, tone: ROAD_TONE };
  const { height, storeys } = buildingOn(law, district.value, g.profile.rise ?? 1, lot.width, lot.depth, ceiling, lot.id);
  const tiers = massOf(lot.width, lot.depth, height, where.front, law, lot.id);
  const roof = roofAt(lot.x, lot.y, lot.width, lot.depth, tiers);
  return { ...base, roof, lot: { ...lot, height, storeys, tiers, front: where.front } };
}
