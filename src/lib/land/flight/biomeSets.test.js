import { describe, expect, it } from 'vitest';
import { BIOME_POOLS, LEAN_GAP, biomeSetOf, leanColour, settleLeans } from './biomeSets';
import { BIOME_TINT } from './biomeTint';
import { planetSpecOf as specWith } from './planetSpec';
import { lookupOf, randomSystems } from './fixtures/generated';

const SLOTS = ['low', 'high', 'rock', 'accent', 'deep'];
const FAMILIES = Object.keys(BIOME_TINT);

describe('BIOME_POOLS', () => {
  it('has a pool for every family with round ground, its ids unique and its rows whole', () => {
    expect(Object.keys(BIOME_POOLS).sort()).toEqual([...FAMILIES].sort());
    for (const [family, { grounds, others }] of Object.entries(BIOME_POOLS)) {
      expect(grounds.length, family).toBeGreaterThanOrEqual(2);
      expect(others.length, family).toBeGreaterThanOrEqual(6);
      const ids = [...grounds, ...others].map((r) => r[0]);
      expect(new Set(others.map((r) => r[0])).size, family).toBe(others.length);
      for (const [id, at, base, rough, slot, k, turn] of [...grounds, ...others]) {
        expect(at.every((v) => v >= 0 && v <= 1), `${family} ${id}`).toBe(true);
        expect(Number.isFinite(base) && rough > 0, `${family} ${id}`).toBe(true);
        expect(SLOTS).toContain(slot);
        expect(k >= 0 && k <= 1 && turn >= 0 && turn <= 45, `${family} ${id}`).toBe(true);
      }
      // (most of a family's template ids are in its pool: life and occurrence rows keep to them)
      const kept = Object.keys(BIOME_TINT[family]).filter((id) => ids.includes(id));
      expect(kept.length, family).toBeGreaterThanOrEqual(Object.keys(BIOME_TINT[family]).length - 1);
    }
  });
});

describe('biomeSetOf', () => {
  it('is the seed’s alone, plain data, four to seven biomes with no id twice', () => {
    for (const family of FAMILIES)
      for (let seed = 1; seed < 60; seed++) {
        const set = biomeSetOf(family, seed * 7919);
        expect(set).toEqual(biomeSetOf(family, seed * 7919));
        expect(JSON.parse(JSON.stringify(set))).toEqual(set);
        expect(set.biomes.length).toBeGreaterThanOrEqual(4);
        expect(set.biomes.length).toBeLessThanOrEqual(7);
        expect(new Set(set.biomes.map((b) => b.id)).size).toBe(set.biomes.length);
        expect(BIOME_POOLS[family].grounds.map((r) => r[0])).toContain(set.biomes[0].id);
        expect(set.climate.patch.size).toBeGreaterThanOrEqual(900);
      }
    expect(biomeSetOf('gas', 1)).toBeNull();
  });

  it('mixes per planet: forty forests hold many different sets and climates', () => {
    const sets = Array.from({ length: 40 }, (_, i) => biomeSetOf('forest', 1000 + i * 31));
    expect(new Set(sets.map((s) => s.biomes.map((b) => b.id).sort().join())).size).toBeGreaterThan(30);
    expect(new Set(sets.map((s) => s.climate.frequency)).size).toBeGreaterThan(20);
    // and every id of the pool turns up somewhere
    const seen = new Set(sets.flatMap((s) => s.biomes.map((b) => b.id)));
    for (const [id] of BIOME_POOLS.forest.others) expect(seen.has(id), id).toBe(true);
  });

  it('leans every biome but the ground at least part of the way, turned', () => {
    for (let seed = 1; seed < 40; seed++)
      for (const [i, b] of biomeSetOf('desert', seed * 104729).biomes.entries()) {
        const [slot, k] = b.lean;
        expect(SLOTS).toContain(slot);
        if (i > 0) expect(k).toBeGreaterThanOrEqual(0.3);
      }
  });
});

describe('leanColour and settleLeans', () => {
  const palette = { low: '#6a5a3a', high: '#8a7a50', rock: '#5a4a40', accent: '#4a7a3a', deep: '#3a3020' };

  it('is the slot’s colour untouched without a turn, and the slot the shader fills where it lacks one', () => {
    expect(leanColour(palette, ['rock', 0.3, 0, 0])).toBe('#5a4a40');
    expect(leanColour({ low: '#123456' }, ['deep', 0.3, 0, 0])).toBe('#123456');
    expect(leanColour({}, ['deep', 0.3, 0, 0])).toBeNull();
    expect(leanColour(palette, ['accent', 0.3, 30, 0.05])).not.toBe('#4a7a3a');
  });

  it('stands every biome LEAN_GAP clear of the ground on every generated planet', () => {
    const rows = randomSystems(300, 13).flat();
    const lookup = lookupOf(rows);
    const specs = rows.filter((r) => FAMILIES.includes(r.type)).slice(0, 40).map((r) => specWith(r.id, { expanse: lookup }));
    expect(specs.length).toBe(40);
    for (const spec of specs) expect(settleLeans(spec.biomes, spec.ground.palette)).toEqual(spec.biomes);
    // (and a set that starts too close is pushed apart)
    const close = [{ id: 'a', lean: ['low', 0.1, 0, 0] }, { id: 'b', lean: ['low', 0.3, 0, 0] }];
    const out = settleLeans(close, palette);
    expect(out[1].lean).not.toEqual(close[1].lean);
    expect(LEAN_GAP).toBeGreaterThanOrEqual(12);
  });
});
