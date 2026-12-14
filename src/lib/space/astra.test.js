import { describe, expect, it } from 'vitest';
import { astraOf, temperatureAt } from './astra.js';
import { moonRowOf, planetLook, planetRowOf, rogueLookRow, swatchOf } from './planetLook.js';

const row = (type, i = 0) => ({
  id: `e:18,-3,4:2:${i}`,
  seed: String(18446744073709551615n - BigInt(i)),
  radius: 46, moons: 1, rings: type === 'ringed', type,
});

describe('Astra’s physical profile in the Expanse', () => {
  it('survives a saved row, an orbital row and structured cloning, without a centre or a star object', () => {
    const old = Object.freeze({ ...row('ocean'), name: 'Bay', system: { traffic: 0, faction: null } });
    const p = { ...old, id: old.id.toUpperCase(), seed: BigInt(old.seed) };
    const a = astraOf(old);
    expect(astraOf(planetRowOf(p))).toEqual(a);
    expect(astraOf(p)).toEqual(a);
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
    expect(planetLook(planetRowOf(p)).astra).toEqual(a);
    expect(astraOf({ ...old, seed: String(BigInt(old.seed) - 1n) }).seed).not.toBe(a.seed);
    expect(astraOf({ ...old, seed: String(BigInt(old.seed) - 4294967296n) }).seed).not.toBe(a.seed);
  });

  it('keeps the landable families, cloud decks and airless moons distinct', () => {
    for (const [type, k] of Object.entries({ forest: 1, ocean: 1, lava: 2, desert: 2, rock: 0, ice: 6 })) {
      const a = astraOf(row(type));
      expect(a.k).toBe(k);
      expect(a.eq > 1100).toBe(type === 'lava');
    }
    const giantKinds = new Set(Array.from({ length: 64 }, (_, i) => astraOf(row(i % 2 ? 'gas' : 'ringed', i)).k));
    expect(giantKinds).toEqual(new Set([3, 4]));
    const p = row('ice');
    const m = moonRowOf({ id: p.id + ':0', type: 'rocky', seed: 12345n, radius: 6 }, p);
    const a = astraOf(m);
    const saved = { ...m };
    delete saved.radius;
    expect(astraOf(saved)).toEqual(a);
    expect(a).toMatchObject({ k: 0, locked: true, stellarLock: false, cloud: 0, air: 0, ray: [0, 0, 0] });
    expect(planetLook(m).atmo).toBeUndefined();
  });

  it('has finite physical quantities, with pressure and scale height consistent with gravity', () => {
    for (const type of ['rock', 'ocean', 'forest', 'ice', 'lava', 'desert', 'gas', 'ringed']) {
      for (let i = 0; i < 12; i++) {
        const a = astraOf(row(type, i));
        expect(Object.values(a).filter((v) => typeof v === 'number').every(Number.isFinite)).toBe(true);
        expect(a.ray.every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
        expect(a.seed >= 0 && a.seed < 1024 && a.seed * 512 === Math.floor(a.seed * 512)).toBe(true);
        expect(a.gravity).toBeCloseTo(398600.4418 * 1000 * a.massEarth / a.radiusKm ** 2, 8);
        expect(a.column).toBeCloseTo(a.pressure * 9.80665 / (a.gravity * 1.01325), 8);
        expect(a.scaleHeight).toBeCloseTo(a.pressure ? 8.314 * a.temp / (a.molarMass * a.gravity) : 0, 8);
        expect(a.temp).toBeCloseTo((a.eq ** 4 + a.internalHeat ** 4) ** 0.25 + a.greenhouse, 8);
        expect(a.cloud >= 0 && a.cloud <= 1 && a.haze >= 0 && a.haze <= 1).toBe(true);
        expect(temperatureAt(a, 1)).toBeGreaterThanOrEqual(temperatureAt(a, -1));
      }
    }
  });

  it('conserves absorbed flux across the sphere and has no stellar heating on a rogue', () => {
    const a = astraOf(row('desert'));
    let total = 0;
    for (let i = 0; i < 32; i++) {
      const t = temperatureAt(a, (i + 0.5) / 16 - 1);
      total += (t - a.greenhouse) ** 4;
    }
    expect((total / 32 - a.internalHeat ** 4) / a.eq ** 4).toBeCloseTo(1, 10);
    const rogue = { id: 'E:3,0:w4001', seed: 77n, size: 44 };
    const cold = astraOf(rogueLookRow(rogue, 'ice'));
    expect(cold.flux).toBe(0);
    expect(temperatureAt(cold, 1)).toBe(temperatureAt(cold, -1));
    expect(cold).toEqual(astraOf(rogueLookRow({ ...rogue, size: 1 }, 'ice')));
  });

  it('recomputes the far swatch from the same atmosphere and tones as the near body', () => {
    for (const type of ['ocean', 'gas', 'desert', 'lava', 'ice', 'rock']) {
      const r = row(type);
      const l = planetLook(r);
      expect(l.astra).toEqual(astraOf(r));
      expect(l.swatch).toBe(swatchOf(l));
      if (l.atmo) expect(l.atmo.top > 1 && l.atmo.density > 0).toBe(true);
    }
  });
});
