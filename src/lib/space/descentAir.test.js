import { describe, expect, it } from 'vitest';
import { astraOf } from './astra.js';
import { FULL, GLARE, descentAir } from './descentAir.js';

const row = (type, n = 0, parent = null) => ({ id: `E:1,0:${40 + n}:${n % 5}${parent ? ':m' : ''}`, seed: 9000 + n * 77, type, ...(parent ? { parent } : null) });
const many = (type, count = 60, parent = null) => Array.from({ length: count }, (_, n) => astraOf(row(type, n, parent)));

describe('the air a ship comes down through', () => {
  it('has no fire and no cloud where Astra draws no air, and brakes on its engines’ glare', () => {
    const bare = many('rocky', 80, 'E:1,0:40:0').filter((a) => !(a.pressure >= 0.001));
    expect(bare.length).toBeGreaterThan(0);
    for (const a of bare) expect(descentAir(a, { cloud: '#aabbcc' })).toEqual({ airless: true, burn: 0, deck: 0, gust: 0, glow: expect.any(String), cloud: GLARE });
  });

  it('burns on every world with air, hotter the more gas there is over the ground', () => {
    const airy = [...many('ocean'), ...many('desert'), ...many('ice')].filter((a) => a.pressure >= 0.001);
    expect(airy.length).toBeGreaterThan(20);
    for (const a of airy) {
      const air = descentAir(a);
      expect(air.airless).toBe(false);
      expect(air.burn).toBeGreaterThanOrEqual(0.4);
      expect(air.burn).toBeLessThanOrEqual(1);
      expect(air.deck).toBeGreaterThanOrEqual(0);
      expect(air.deck).toBeLessThanOrEqual(1);
      expect(air.gust).toBeGreaterThanOrEqual(0);
      expect(air.gust).toBeLessThanOrEqual(1);
      expect(air.cloud).toMatch(/^#[0-9a-f]{6}$/);
    }
    const thin = descentAir({ pressure: 0.006, column: 0.006, cloud: 0, haze: 0.1 });
    const thick = descentAir({ pressure: 1.4, column: 1.4, cloud: 0.6, haze: 0.1 });
    expect(thick.burn).toBeGreaterThan(thin.burn);
    expect(thick.deck).toBeGreaterThan(thin.deck);
  });

  it('gives a wet world a deck to fall through, in the colour it wears', () => {
    const wet = many('ocean').map((a) => descentAir(a, { cloud: '#f4f6f8' }));
    expect(Math.min(...wet.map((a) => a.deck))).toBeGreaterThan(0.3);
    expect(wet.some((a) => a.cloud === '#f4f6f8')).toBe(true);
  });

  it('colours the plasma by what the air is made of', () => {
    const glow = (composition) => descentAir({ pressure: 1, column: 1, composition }).glow;
    expect(new Set([glow('Nitrogen, oxygen, water vapour'), glow('Carbon dioxide, nitrogen'), glow('Nitrogen, methane'), glow('Carbon dioxide, sulfur dioxide')]).size).toBe(4);
  });

  it('is the show as it always was for a body with no profile', () => {
    expect(descentAir(null)).toEqual(FULL);
    expect(descentAir(undefined, { cloud: '#123456' })).toEqual({ ...FULL, cloud: '#123456' });
  });
});
