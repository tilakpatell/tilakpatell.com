import { describe, expect, it } from 'vitest';
import { CLOUD_REFLECT, OCTAVES, deckReturn, octaveLight, phaseOf } from './cloudMarch';

describe('the cloud’s march, summed', () => {
  it('scatters with a phase that averages one over the sphere, leaning toward the sun', () => {
    // (the mean of a phase over the sphere, by μ from −1 to 1, is its integral over 2)
    let sum = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) sum += phaseOf(-1 + (2 * (i + 0.5)) / n);
    expect(sum / n).toBeCloseTo(1, 2);
    expect(phaseOf(0.9)).toBeGreaterThan(phaseOf(0));
  });

  it('sums its octaves to 1.75 at most, at the skin; the later ones only where the cloud toward the sun is deep', () => {
    // (EntryShow.lean's octaves_le: at most 1.75 times the larger of the even phase and the leaning one)
    for (const mu of [-1, -0.3, 0, 0.5, 1]) expect(octaveLight({ tau: 0, mu, edge: 1 })).toBeLessThanOrEqual(OCTAVES.most * Math.max(1, phaseOf(mu)) + 1e-9);
    // (a wisp's sunlit skin, τ = 0, takes the single scattering alone)
    const skin = octaveLight({ tau: 0, mu: -1 });
    expect(skin).toBeCloseTo(phaseOf(-1), 9);
    // (and the light falls as the cloud toward the sun thickens)
    expect(octaveLight({ tau: 2, mu: -1 })).toBeLessThan(octaveLight({ tau: 0.5, mu: -1 }));
  });

  it('gives back from a thick deck lit from above most toward the sun, then from above, least side on', () => {
    const above = deckReturn({ mu: -1 });
    const side = deckReturn({ mu: 0 });
    const edge = deckReturn({ mu: 0.7 });
    expect(edge).toBeGreaterThan(above);
    expect(above).toBeGreaterThan(side);
    // (well under the octaves' 1.75 at the skin: the deck's depth takes its share on the way in and out)
    expect(above).toBeLessThan(1);
    expect(above).toBeGreaterThan(0.3);
  });

  it('is a cloud’s reflectance', () => {
    expect(CLOUD_REFLECT).toBeGreaterThanOrEqual(0.7);
    expect(CLOUD_REFLECT).toBeLessThanOrEqual(0.8);
  });
});
