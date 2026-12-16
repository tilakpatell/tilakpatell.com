import { describe, expect, it } from 'vitest';
import { lookup } from '../../../../astra/expedition.js';
import { ownWorldChecks } from '../fixtures/ownWorld.js';
import { planetSpecOf } from '../planetSpec.js';
import tessarim from './tessarim.js';

describe('Tessarim, a desert world of the site’s own', () => {
  it('rides a hot desert planet of a K star, at its own radius, its spot and its three places on gentle dry ground', () => {
    const spec = ownWorldChecks(tessarim, { k: 2, temp: [325, 380], star: 'K', spotSlope: 0.04 });
    expect(spec.family).toBe('desert');
    expect(spec.water).toBeNull();
    // (no cloud, no sea, and an air that scatters red most: a dusty amber sky)
    const base = lookup(tessarim.base);
    expect(base.cloud).toBe(0);
    expect(base.ray[0]).toBeGreaterThan(base.ray[2]);
  });

  it('is off, so the site has no such world yet, and is Astra’s when asked for', () => {
    expect(tessarim.on).toBe(false);
    expect(planetSpecOf('tessarim')).toBeNull();
    expect(planetSpecOf('tessarim', { asAstra: true }).hosted).toMatchObject({ k: 2, radiusKm: 4790 });
  });

  it('has its sundial, its fallen ring and its rock, each on its own place', () => {
    expect(tessarim.site.landmarks.map((l) => l.at)).toEqual(['gnomon-court', 'fallen-ring', 'the-anvil']);
  });
});
