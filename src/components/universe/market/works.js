// What a docked station's works make from the hold: its refinery (raw goods
// into refined ones, two units into one, so a full hold makes room) and its
// workshop (refined goods into a made one that's used, not only sold: the
// hull patch, and a ship's tier parts, ships/tiers.js's PART_OF). Each kind of station runs its own recipes, for a small fee a
// batch. Refining at a station pays a little at most at base prices (the
// RV's lab, signatures/index.js's LAB, refines for nothing as it flies: its
// signature stays its own), so its worth is the room and what it feeds. A
// hull patch, used anywhere, takes a share of the hull's wear off
// (ships/repairs.js), the more worth it the dearer the ship's repairs. Pure:
// the market, the wallet and the station come in.
//
// WORKS = { fee, madeFee, mends }; RECIPES: [{ id, kind: 'refine' | 'make',
//   ins: { [good]: n }, out, at: [station types] }]
// feeOf(recipe) → credits a batch
// worksAt(type) → the recipes a station of that type runs
// makerOf(good) → the recipe that makes it, or null
// usesOf(good) → the recipes that take it (what it can make)
// batchesOf(recipe, count) → whole batches the hold's goods make (count(good) → n)
// shortOf(recipe, count) → [{ good, n }]: what one batch still wants aboard
// freesOf(recipe) → units of room a batch gives back (units in, less the one out)
// runWork({ market, economy, station, crew, room, recipe, n }) → { ok, why, n, paid }
//   (n batches, or as many as the goods and the credits run to)
// applyPatch({ market, crew, room }) → { ok, why, wear } (the wear after)

import { GOODS } from './goods';

export const WORKS = Object.freeze({ fee: 0.25, madeFee: 10, mends: 0.3 });

const recipe = (id, kind, ins, out, at) => Object.freeze({ id, kind, ins: Object.freeze(ins), out, at: Object.freeze(at) });
export const RECIPES = Object.freeze([
  recipe('iron-alloys', 'refine', { iron: 2 }, 'alloys', ['mining', 'industry']),
  recipe('titanium-alloys', 'refine', { titanium: 1 }, 'alloys', ['mining', 'industry']),
  recipe('ice-fuelcells', 'refine', { ice: 3 }, 'fuelcells', ['mining', 'military']),
  recipe('gas-fuelcells', 'refine', { gas: 2 }, 'fuelcells', ['military', 'research']),
  recipe('stellargas-fuelcells', 'refine', { stellargas: 1 }, 'fuelcells', ['military', 'research']),
  recipe('scrap-components', 'refine', { scrap: 2 }, 'components', ['frontier', 'industry']),
  recipe('organics-medicine', 'refine', { organics: 2, ice: 1 }, 'medicine', ['farming', 'research']),
  recipe('patches', 'make', { alloys: 1, components: 1 }, 'patches', ['industry', 'military', 'frontier']),
  // (a tier's parts, ships/tiers.js's PART_OF: worth at base what goes into them)
  recipe('plating', 'make', { alloys: 2, components: 1 }, 'plating', ['industry', 'military', 'frontier']),
  recipe('coils', 'make', { fuelcells: 2, components: 1 }, 'coils', ['industry', 'military', 'research']),
  recipe('boards', 'make', { components: 2, alloys: 1 }, 'boards', ['industry', 'research']),
  // (a fight's aids, aids.js: a shield cell and an ammo pack, worth at base what goes into them)
  recipe('cells', 'make', { fuelcells: 2, components: 1 }, 'cells', ['military', 'research']),
  recipe('ammo', 'make', { munitions: 2, alloys: 1 }, 'ammo', ['military', 'frontier']),
]);

export const feeOf = (r) => (r?.kind === 'make' ? WORKS.madeFee : Math.round(WORKS.fee * (GOODS[r?.out]?.base ?? 0)));
export const worksAt = (type) => RECIPES.filter((r) => r.at.includes(type));
export const makerOf = (good) => RECIPES.find((r) => r.out === good) ?? null;
export const usesOf = (good) => RECIPES.filter((r) => Object.hasOwn(r.ins, good));
export const batchesOf = (r, count) => (r ? Math.min(...Object.entries(r.ins).map(([g, k]) => Math.floor((Number(count(g)) || 0) / k))) : 0);

export const shortOf = (r, count) => (r ? Object.entries(r.ins).map(([good, k]) => ({ good, n: Math.max(0, k - (Number(count(good)) || 0)) })).filter((x) => x.n > 0) : []);
export const freesOf = (r) => (r ? Object.values(r.ins).reduce((n, k) => n + k, 0) - 1 : 0);

export function runWork({ market, economy, station, crew, room, recipe: r, n = Infinity }) {
  if (!market || !economy || !station || !r) return { ok: false, why: 'shop', n: 0, paid: 0 };
  if (!r.at.includes(station.type)) return { ok: false, why: 'unrun', n: 0, paid: 0 };
  const hold = market.hold(crew, room);
  const fee = feeOf(r);
  const can = Math.min(batchesOf(r, hold.count), Number.isFinite(n) ? Math.max(0, Math.floor(n)) : Infinity, fee > 0 ? Math.floor(economy.credits / fee) : Infinity);
  if (!(batchesOf(r, hold.count) > 0)) return { ok: false, why: 'goods', n: 0, paid: 0 };
  if (!(can > 0)) return { ok: false, why: 'credits', n: 0, paid: 0 };
  const paid = fee * can;
  if (paid > 0 && !economy.spend(paid)) return { ok: false, why: 'credits', n: 0, paid: 0 };
  const ins = Object.fromEntries(Object.entries(r.ins).map(([g, k]) => [g, k * can]));
  hold.take(ins);
  // (every recipe takes at least as many units in as it gives out, so the room's there)
  hold.add(r.out, can, { sector: station.sector, pocket: station.pocket ?? null });
  return { ok: true, why: null, n: can, paid };
}

export function applyPatch({ market, crew, room }) {
  if (!market || !crew) return { ok: false, why: 'shop', wear: 0 };
  const wear = market.wearOf(crew);
  if (!(wear > 0)) return { ok: false, why: 'sound', wear: 0 };
  const hold = market.hold(crew, room);
  if (!hold.remove('patches', 1).length) return { ok: false, why: 'none', wear };
  const next = Math.max(0, wear - WORKS.mends);
  market.setWear(crew, next);
  return { ok: true, why: null, wear: next };
}
