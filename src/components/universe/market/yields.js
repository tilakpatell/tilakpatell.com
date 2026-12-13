// What mining a field or salvaging a wreck puts in the hold, from its id and
// how many times it's been worked (the same every time for the same press),
// and where it is: a chance of the area's rare far out (areas.js's raresAt).
// Pure.
//
// MINED_OUT: presses a field gives before it's empty (things/rules.js's
//   ORE_CAP); WORKS: the kinds that give goods
// GRADES: an asteroid field's ore grade, seeded by its id: lean, common or rich (`at` the share of
//   fields below each, `fine` its titanium share's multiple); the share's mean over every field is
//   the one before grades, 0.30. An ice field has none: its finer ore, cometwater, is only an ice
//   area's, so elsewhere a grade would change nothing
// gradeOf(kind, id) → 'lean' | 'common' | 'rich' for a field (a lone rock's is its field's kind), else null
// YIELD_TIER: a mining press's units by the ship's tier, Mk I to Mk V, as a multiple of the
//   1–2 (1.5 on the mean) a press broke off before tiers: mining paced like the other kinds of
//   play, within 3× combat at each tier (ships/pacing.js's mine, the decision of 2026-12-13)
// yieldTier(tier) → that multiple at a tier (1…5, a fraction between two read off the line)
// yieldOf({ kind, id, press, area, d, tier }) → [{ good, n }] (empty for a kind
//   that gives none; a field's units the same on every grade, only its finer share moves; a
//   field's or an ice field's units × yieldTier(tier), rounded by the press's own roll so the
//   mean is exact: at Mk I a press now and then breaks off nothing, n 0)
// PLANET_CAP: harvests a planet gives before it's worked out (for EMPTY_FOR,
//   store.js's); yieldOfPlanet(traits, { id, press, d }) → [{ good, n }]: a
//   generated planet's harvest from its traits (lib/space/traits.js's
//   traitsOfPlanet): its first resource always, the others by their amount, and
//   now and then its rare (the pure grade from PURE_FROM out)

import { hash64 } from '../../expanse/shared/gen'; // (the Expanse's hash, by its face: worlds are islands)
import { ORE_CAP } from '../things/rules';
import { PURE_FROM, raresAt } from './areas';
import { GOODS } from './goods';

export const MINED_OUT = ORE_CAP;
export const WORKS = Object.freeze(['field', 'icefield', 'derelict', 'outpost', 'debris']);
// (40% lean, 40% common, 20% rich: 0.4 × 0.5 + 0.4 × 1 + 0.2 × 2 = 1, so the mean share holds)
export const GRADES = Object.freeze({ lean: { at: 0.4, fine: 0.5 }, common: { at: 0.8, fine: 1 }, rich: { at: 1, fine: 2 } });
const FINE = { field: 0.3 };
export function gradeOf(kind, id) {
  if (!Object.hasOwn(FINE, kind)) return null;
  const g = Number(hash64('grade', String(id)) % 100000n) / 100000;
  return g < GRADES.lean.at ? 'lean' : g < GRADES.common.at ? 'common' : 'rich';
}
const titaniumOf = (id) => FINE.field * GRADES[gradeOf('field', id)].fine;
const RARE_CHANCE = { field: 0.12, icefield: 0.08, derelict: 0.3, outpost: 0.25, debris: 0.1 };

// a number in [0, 1) for this press and this draw, from the id
export const YIELD_TIER = Object.freeze([0.55, 0.95, 1.15, 1.35, 1.55]);
export function yieldTier(tier = 1) {
  const t = Math.min(5, Math.max(1, Number.isFinite(tier) ? tier : 1)) - 1;
  const lo = Math.floor(t);
  const hi = Math.min(4, lo + 1);
  return YIELD_TIER[lo] + (YIELD_TIER[hi] - YIELD_TIER[lo]) * (t - lo);
}
// (n × k, rounded up or down by a roll of its own: the mean is n × k exactly)
const scaled = (n, k, u) => Math.floor(n * k) + (u < n * k - Math.floor(n * k) ? 1 : 0);
const roll = (id, press, k) => Number(hash64('yield', String(id), press, k) % 100000n) / 100000;

export function yieldOf({ kind, id, press = 0, area = null, d = 0, tier = 1 }) {
  if (!WORKS.includes(kind)) return [];
  const r = (k) => roll(id, press, k);
  const out = [];
  const k = yieldTier(tier);
  if (kind === 'field') out.push({ good: r(0) < titaniumOf(id) ? 'titanium' : 'iron', n: scaled(1 + Math.floor(r(1) * 2), k, r(11)) });
  if (kind === 'icefield') out.push({ good: area?.id === 'ice' && r(0) < 0.4 ? 'cometwater' : 'ice', n: scaled(1 + Math.floor(r(1) * 2), k, r(11)) });
  if (kind === 'derelict' || kind === 'outpost') {
    out.push({ good: 'scrap', n: 2 + Math.floor(r(0) * 2) }, { good: 'components', n: 1 + Math.floor(r(1) * 2) });
    if (r(2) < 0.5) out.push({ good: 'datacores', n: 1 });
  }
  if (kind === 'debris') {
    out.push({ good: 'scrap', n: 2 });
    if (r(0) < 0.3) out.push({ good: 'components', n: 1 });
  }
  const rares = raresAt(area, d);
  if (rares.length && r(9) < RARE_CHANCE[kind]) out.push({ good: rares[Math.floor(r(10) * rares.length)], n: 1 });
  return out;
}

export const PLANET_CAP = 5;
const RARE_ONE = 0.15; // (a harvest's chance of a unit of the planet's rare, when it has one)
export function yieldOfPlanet(traits, { id, press = 0, d = 0 } = {}) {
  const r = (k) => roll(`planet:${id}`, press, k);
  const out = [];
  const resources = (Array.isArray(traits?.resources) ? traits.resources : []).filter((x) => Object.hasOwn(GOODS, x?.id));
  resources.forEach((res, i) => {
    const amount = Number.isFinite(res.amount) ? Math.min(1, Math.max(0, res.amount)) : 0;
    if (i === 0) out.push({ good: res.id, n: 1 + Math.round(amount * 2) });
    else if (r(i) < amount) out.push({ good: res.id, n: 1 });
  });
  const rare = traits?.rare?.id;
  if (rare && Object.hasOwn(GOODS, rare) && r(9) < RARE_ONE) {
    const pure = d >= PURE_FROM && Object.hasOwn(GOODS, `${rare}-pure`);
    out.push({ good: pure ? `${rare}-pure` : rare, n: 1 });
  }
  return out;
}
