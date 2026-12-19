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

  it('has its sundial court, its fallen ring and its cairns, each laid out by hand, nothing standing in another', () => {
    expect(tessarim.site.landmarks.map((l) => l.at)).toEqual(['gnomon-court', 'fallen-ring', 'the-cairns']);
    for (const l of tessarim.site.landmarks) {
      const place = tessarim.site.pois.find((p) => p.id === l.at);
      const stood = l.parts.flatMap((part) => part.spots.map(([x, z]) => ({ part, x, z })));
      expect(stood.length, l.id).toBeGreaterThanOrEqual(5);
      // (each inside its place, its whole width too)
      for (const s of stood) expect(Math.hypot(s.x, s.z) + s.part.metres / 2, s.part.url).toBeLessThanOrEqual(place.r);
      for (const [i, a] of stood.entries()) for (const b of stood.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.part.url} and ${b.part.url}`).toBeGreaterThan((a.part.metres + b.part.metres) / 2);
    }
    // (the sundial and the observatory are the courts' middles; the ruins round them are the colonnades)
    const kinds = new Set(tessarim.site.landmarks.flatMap((l) => l.parts.map((p) => p.url)));
    expect(kinds.size).toBe(4);
  });
});
