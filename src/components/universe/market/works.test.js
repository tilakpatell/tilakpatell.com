import { describe, expect, it } from 'vitest';
import { createEconomy } from '../economy';
import { LAB } from '../signatures';
import { WEAR, repairCost } from '../ships/repairs';
import { GOODS } from './goods';
import { createMarket } from './store';
import { STATION_TYPES } from './stations';
import { RECIPES, WORKS, applyPatch, batchesOf, feeOf, freesOf, makerOf, runWork, shortOf, usesOf, worksAt } from './works';

const setup = (credits = 1000) => {
  const economy = createEconomy();
  if (credits) economy.credit(credits, 'test');
  const market = createMarket();
  return { economy, market, crew: 'rv', room: 16 };
};
const at = (type) => ({ stationId: `test:${type}`, sector: [3, 0, 1], pocket: null, area: { id: 'core' }, type });
const baseIn = (r) => Object.entries(r.ins).reduce((n, [g, k]) => n + GOODS[g].base * k, 0);
const unitsIn = (r) => Object.values(r.ins).reduce((n, k) => n + k, 0);

describe('a station’s works', () => {
  it('runs only known goods, at known kinds of station, never a rare', () => {
    for (const r of RECIPES) {
      expect(GOODS[r.out], r.id).toBeTruthy();
      for (const g of Object.keys(r.ins)) expect(GOODS[g] && !GOODS[g].rare, `${r.id} ${g}`).toBe(true);
      for (const t of r.at) expect(STATION_TYPES[t], `${r.id} ${t}`).toBeTruthy();
    }
    for (const t of Object.keys(STATION_TYPES)) expect(worksAt(t).length, t).toBeGreaterThan(0);
  });

  it('never gives more units out than it takes in, so the room is always there', () => {
    for (const r of RECIPES) expect(unitsIn(r), r.id).toBeGreaterThanOrEqual(1);
  });

  it('refines for a fifth more than the raw at most, at base prices and after the fee (the RV’s lab, free, stays the better)', () => {
    for (const r of RECIPES.filter((x) => x.kind === 'refine')) {
      expect(GOODS[r.out].base - feeOf(r), r.id).toBeLessThanOrEqual(baseIn(r) * 1.2);
      expect(feeOf(r), r.id).toBeGreaterThan(0);
    }
    // (the lab's own recipes give their output for nothing: a station's always charges)
    for (const raw of Object.keys(LAB)) expect(RECIPES.some((r) => r.kind === 'refine' && Object.hasOwn(r.ins, raw)), raw).toBe(true);
  });

  it('makes a hull patch worth less sold than what went into it, so making to sell never pays', () => {
    const p = RECIPES.find((r) => r.out === 'patches');
    expect(GOODS.patches.base).toBeLessThan(baseIn(p) + feeOf(p));
  });

  it('makes a patch worth using on a better ship, not a cheap one: its mend against a dock’s repair', () => {
    const p = RECIPES.find((r) => r.out === 'patches');
    const cost = baseIn(p) + feeOf(p);
    const tiers = (n) => ({ engines: n, pulse: n, hyperdrive: n, shields: n, scanner: n, hold: n, reactor: n });
    expect(repairCost(WORKS.mends, tiers(1))).toBeLessThan(cost);
    expect(repairCost(WORKS.mends, tiers(5))).toBeGreaterThan(cost);
    // (and at most half of a Mk V's repairs saved: ships/pacing.js's repairs share moves by a few per cent)
    expect(cost / repairCost(WORKS.mends, tiers(5))).toBeGreaterThan(0.5);
    expect(WEAR.price[5] * WORKS.mends).toBeGreaterThan(cost);
  });

  it('makes a ship’s tier parts worth at base just what goes into them, so making them to sell never pays', () => {
    for (const id of ['plating', 'coils', 'boards']) {
      const r = makerOf(id);
      expect(r, id).toMatchObject({ kind: 'make', out: id });
      expect(GOODS[id].base, id).toBe(baseIn(r));
      expect(GOODS[id].base, id).toBeLessThan(baseIn(r) + feeOf(r));
      expect(Object.keys(r.ins).every((g) => ['alloys', 'fuelcells', 'components'].includes(g)), id).toBe(true);
    }
    expect(makerOf('iron')).toBe(null);
  });

  it('says what a good can make', () => {
    expect(usesOf('iron').map((r) => r.out)).toEqual(['alloys']);
    expect(usesOf('alloys').map((r) => r.out)).toEqual(['patches', 'plating', 'boards', 'ammo']);
    expect(usesOf('fuelcells').map((r) => r.out)).toEqual(['coils', 'cells']);
    expect(usesOf('kyber')).toEqual([]);
  });

  it('says what one batch still wants aboard, and the room a batch frees', () => {
    const r = makerOf('plating');
    expect(shortOf(r, (g) => ({ alloys: 1 })[g] ?? 0)).toEqual([
      { good: 'alloys', n: 1 },
      { good: 'components', n: 1 },
    ]);
    expect(shortOf(r, () => 9)).toEqual([]);
    expect(shortOf(null, () => 0)).toEqual([]);
    expect(freesOf(r)).toBe(2);
    expect(freesOf(RECIPES.find((x) => x.id === 'titanium-alloys'))).toBe(0);
    expect(freesOf(RECIPES.find((x) => x.id === 'ice-fuelcells'))).toBe(2);
  });

  it('counts the batches the hold makes', () => {
    const r = RECIPES.find((x) => x.id === 'organics-medicine');
    expect(batchesOf(r, (g) => ({ organics: 5, ice: 4 })[g] ?? 0)).toBe(2);
    expect(batchesOf(r, () => 0)).toBe(0);
  });

  it('refines the hold at a station that runs it: two in, one out, the fee paid, from here', () => {
    const s = setup();
    const hold = s.market.hold('rv', 16);
    hold.add('iron', 5, { sector: [9, 0, 0] });
    const r = RECIPES.find((x) => x.id === 'iron-alloys');
    const done = runWork({ ...s, station: at('mining'), recipe: r });
    expect(done).toMatchObject({ ok: true, n: 2, paid: 2 * feeOf(r) });
    expect(s.economy.credits).toBe(1000 - done.paid);
    expect(hold.count('iron')).toBe(1);
    expect(hold.count('alloys')).toBe(2);
    expect(hold.lots.find((l) => l.good === 'alloys').from.sector).toEqual([3, 0, 1]);
  });

  it('refuses where it isn’t run, with nothing to refine, or with no credits for the fee', () => {
    const s = setup(0);
    const r = RECIPES.find((x) => x.id === 'iron-alloys');
    expect(runWork({ ...s, station: at('farming'), recipe: r }).why).toBe('unrun');
    expect(runWork({ ...s, station: at('mining'), recipe: r }).why).toBe('goods');
    s.market.hold('rv', 16).add('iron', 2);
    expect(runWork({ ...s, station: at('mining'), recipe: r }).why).toBe('credits');
    expect(s.market.hold('rv', 16).count('iron')).toBe(2);
  });

  it('runs as many batches as the credits pay for, and no more than asked', () => {
    const s = setup(25);
    s.market.hold('rv', 16).add('scrap', 8);
    const r = RECIPES.find((x) => x.id === 'scrap-components');
    expect(runWork({ ...s, station: at('frontier'), recipe: r, n: 1 })).toMatchObject({ ok: true, n: 1 });
    expect(runWork({ ...s, station: at('frontier'), recipe: r })).toMatchObject({ ok: true, n: 1 });
    expect(s.market.hold('rv', 16).count('components')).toBe(2);
  });

  it('patches a worn hull from the hold, anywhere, and keeps the patch on a sound one', () => {
    const s = setup();
    s.market.hold('rv', 16).add('patches', 2);
    expect(applyPatch(s).why).toBe('sound');
    s.market.setWear('rv', 0.5);
    expect(applyPatch(s)).toMatchObject({ ok: true, wear: 0.5 - WORKS.mends });
    expect(applyPatch(s)).toMatchObject({ ok: true, wear: 0 });
    expect(s.market.hold('rv', 16).count('patches')).toBe(0);
    s.market.setWear('rv', 0.2);
    expect(applyPatch(s)).toMatchObject({ ok: false, why: 'none', wear: 0.2 });
  });
});
