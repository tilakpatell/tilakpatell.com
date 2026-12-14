// What mining a rock or salvaging a wreck gives, and where it goes: no longer
// straight into the hold but loose, out of the rock's face or the wreck's
// side, to be gathered with the ship (drift.js). The goods a press gives are
// the market's (yields.js's yieldOf, the same press for the same id), and so
// are the rules on how often: a field gives MINED_OUT presses, a lone rock or
// ice shard LONE_CAP (things/rules.js's capOf), and then rests EMPTY_FOR (store.js's two hours), a wreck is
// stripped once for good. Nothing more is given than a press gave before;
// what isn't gathered drifts off and is lost. Pure (the market and the
// spill are handed in).
//
// WORK_AS: the yields' kind a thing works as (a lone rock as a field, a lone ice shard as an
//   ice field, a mined-out moon's workings as a derelict)
// createWork({ market, crew, room, areaOf, spill, mk, puff }) → {
//   stow({ kind, id, sector, worked, name, at, toward, size, carry }) → the line to say, or null for a kind
//     that gives no goods (or no market, no crew); `worked`: whether the visit's ledger paid
//     this press (things/rules.js's act); `at` and `toward`: where it breaks loose, and which way;
//     `size`: the rock's or the wreck's radius (spill's, with `rocky`: a rock's chip is drawn there, kept by `id`, its rest's);
//     `carry`: the speed of what it broke off (a mined-out moon's spin at the struck rig), spill's
//   presses(id) → this visit's presses of a field so far }
//   market(), crew(), room(): thunks (the scene's props.market, state.kind, state.core.hold);
//   mk() → the ship's tier, 1…5 (mkOf its systems' tiers): a mining press's units by it (market/yields.js's
//   yieldTier; at Mk I a press now and then breaks off nothing, CARGO.dust, the press still counted);
//   puff(at, toward) → the scene's burst at the rock's face for such a press (nothing spilt, so no chip and no sound)
// mkOf(tiers) → the ship's tier: the mean of its systems' tiers (state.tiers), 1 with none
//   areaOf(cube) → the area (market/areas.js); spill({ at, goods, from, seed, toward }) → pieces
// DROP: what a ship shot down sheds, now and then (a hunter's or a pirate's: their hold's
//   scraps, never their bounty's worth); dropOf(key) → [{ good, n }] for that kill, the same for
//   the same key; DROP_WORTH: what it's worth a kill on average at the goods' base (the pacing
//   model counts it in a fight's pay: ships/pacing.js)

import { GOODS, goodName } from '../market/goods';
import { WORKS, yieldOf } from '../market/yields';
import { capOf, startsAgain } from '../things/rules';
import { CARGO, HOLD } from '../words';

export function mkOf(tiers) {
  const ts = Object.values(tiers ?? {}).filter((t) => Number.isFinite(t) && t >= 1);
  return ts.length ? ts.reduce((a, t) => a + t, 0) / ts.length : 1;
}

export const WORK_AS = Object.freeze({ rock: 'field', ice: 'icefield', workings: 'derelict' });
const ROCKY = new Set(['field', 'icefield']);

export const DROP = Object.freeze({ scrap: 0.25, components: 0.05 });
export const DROP_WORTH = Object.entries(DROP).reduce((n, [good, k]) => n + k * GOODS[good].base, 0);
// (a number in [0, 1) from the key and a draw: FNV-1a, enough for a roll)
const roll = (key, k) => {
  let h = 2166136261 >>> 0;
  for (const c of `${key}|${k}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
export function dropOf(key) {
  return Object.entries(DROP)
    .filter(([, k], i) => roll(key, i) < k)
    .map(([good]) => ({ good, n: 1 }));
}

// (each good named for its count: 1 component, 2 components; market/goods.js's goodName)
const listOf = (got) => got.map((g) => `${g.n} ${goodName(g.good, g.n).toLowerCase()}`).join(', ');

export function createWork({ market, crew, room, areaOf, spill, mk = () => 1, puff = () => {} }) {
  const worked = new Map(); // (each field's presses, this visit)
  let told = false; // (the first spill says how to gather it; the rest, what broke loose)

  const stow = ({ kind, id, sector, worked: paid, name = null, at, toward = null, size = null, carry = null }) => {
    const m = market();
    const as = WORK_AS[kind] ?? kind;
    if (!m || !crew() || !WORKS.includes(as)) return null;
    const field = ROCKY.has(as);
    if (field ? m.isEmpty(id) : m.salvaged(id)) return field ? HOLD.minedOut : HOLD.stripped(name);
    if (!paid) {
      if (field) m.empty(id);
      return field ? HOLD.minedOut : HOLD.stripped(name);
    }
    // (a full hold works nothing: the field keeps its press and the wreck its goods)
    const hold = m.hold(crew(), room());
    if (!(hold.free > 0)) return HOLD.full;
    const cube = [sector?.sx ?? 0, sector?.sy ?? 0, sector?.sz ?? 0];
    const area = areaOf(cube);
    // (a rock whose rest has ended starts its presses again: things/rules.js's startsAgain, the visit's ledger's rule too)
    if (startsAgain(worked.get(id) ?? 0, kind, m.isEmpty(id))) worked.delete(id);
    const press = worked.get(id) ?? 0;
    const got = yieldOf({ kind: as, id, press, area, d: area.d, tier: mk() }).filter((g) => g.n > 0);
    if (!got.length && !field) return HOLD.full;
    worked.set(id, press + 1);
    // (a rock's press that broke off nothing, at a low tier: counted all the same, the field one nearer mined out)
    if (!got.length) {
      puff(at, toward); // (a puff of dust at the rock's face: the press seen, on a touch screen too, with nothing broken loose)
      if (press + 1 >= capOf(kind)) m.empty(id);
      return CARGO.dust;
    }
    if (!field) m.salvage(id);
    else if (press + 1 >= capOf(kind)) m.empty(id);
    spill({ at, goods: got, from: { sector: cube, pocket: null }, seed: `${id}:${press}`, toward, size, rocky: field, carry, id });
    const what = field ? (as === 'icefield' ? CARGO.ice : CARGO.ore) : CARGO.salvage;
    if (told) return `${what}: ${listOf(got)}.`;
    told = true;
    return CARGO.spilled(`${what} (${listOf(got)})`);
  };

  return { stow, presses: (id) => worked.get(id) ?? 0 };
}
