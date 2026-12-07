import { describe, expect, it } from 'vitest';
import { biomeWeights, climateOf, weightsAt } from './biomes';
import { planetSpecOf, planetsOf } from './planetSpec';

describe('biomeWeights', () => {
  const hoth = planetSpecOf('hoth');

  it('sums to 1 at 100 points, one weight a biome', () => {
    for (let i = 0; i < 100; i++) {
      const w = biomeWeights(hoth, Math.sin(i * 12.9898) * 40000, Math.cos(i * 78.233) * 40000);
      expect(w).toHaveLength(hoth.biomes.length);
      expect(Math.abs(w.reduce((a, b) => a + b, 0) - 1)).toBeLessThan(1e-6);
      for (const v of w) expect(v).toBeGreaterThanOrEqual(0);
    }
  });

  it('falls back to the first biome outside every reach', () => {
    const far = { ...hoth, biomes: hoth.biomes.map((b) => ({ ...b, at: [5, 5], reach: 0.01 })) };
    expect(biomeWeights(far, 100, 100)).toEqual(hoth.biomes.map((_, i) => (i === 0 ? 1 : 0)));
  });

  it('gives every biome somewhere on the planet', () => {
    const seen = new Set();
    for (let i = 0; i < 400; i++) {
      const w = biomeWeights(hoth, (i % 20) * 3000, Math.floor(i / 20) * 3000);
      seen.add(w.indexOf(Math.max(...w)));
    }
    expect(seen.size).toBe(hoth.biomes.length);
  });
});

describe('weightsAt', () => {
  it('weightsAt is biomeWeights given the climate', () => {
    const hoth = planetSpecOf('hoth');
    for (let i = 0; i < 20; i++) {
      const [x, z] = [Math.sin(i * 3.1) * 30000, Math.cos(i * 7.7) * 30000];
      expect(weightsAt(hoth.biomes, ...climateOf(hoth)(x, z))).toEqual(biomeWeights(hoth, x, z));
    }
  });

  // (the land's heights are made from these: made faster, they must be the same to the bit,
  // or every leaf and orbit map cached by TERRAIN_VERSION would be out)
  it('gives every roster planet the same bits as the arrays-and-maps way it was', () => {
    const smoothstep = (a, b, x) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const asItWas = (biomes, t, m) => {
      const w = biomes.map((b) => 1 - smoothstep(b.reach * 0.6, b.reach, Math.hypot(t - b.at[0], m - b.at[1])));
      let sum = 0;
      for (const v of w) sum += v;
      if (sum < 1) {
        w[0] += 1 - sum;
        sum = 1;
      }
      return w.map((v) => v / sum);
    };
    // (one expect at the end: one a point made it slow on a busy runner)
    let points = 0;
    const differ = [];
    for (const { id } of planetsOf()) {
      const { biomes } = planetSpecOf(id);
      for (let i = 0; i <= 60; i++) {
        for (let j = 0; j <= 60; j++) {
          const [t, m] = [i / 60 + Math.sin(i * j) * 1e-3, j / 60 + Math.cos(i + j) * 1e-3];
          const got = weightsAt(biomes, t, m);
          const want = asItWas(biomes, t, m);
          if (got.length !== want.length || want.some((v, k) => !Object.is(got[k], v))) differ.push([id, t, m, got, want]);
          points++;
        }
      }
    }
    expect(differ.slice(0, 3)).toEqual([]);
    expect(points).toBeGreaterThan(3000);
  });
});
