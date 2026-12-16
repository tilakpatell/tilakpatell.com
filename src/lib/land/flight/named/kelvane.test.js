import { describe, expect, it } from 'vitest';
import { lookup } from '../../../../astra/expedition.js';
import { ownWorldChecks } from '../fixtures/ownWorld.js';
import { planetSpecOf } from '../planetSpec.js';
import kelvane from './kelvane.js';

describe('Kelvane, an ice world of the site’s own', () => {
  it('rides a frozen ocean world of a G star, at its own radius, its spot and its three places on gentle dry ice', () => {
    const spec = ownWorldChecks(kelvane, { k: 6, temp: [200, 225], star: 'G', spotSlope: 0.03 });
    expect(spec.family).toBe('ice');
    expect(spec.kind).toBe('planet');
    // (a shell that is nearly all ice, and air thin enough for a hard sky)
    const base = lookup(kelvane.base);
    expect(base.ice).toBeGreaterThan(0.8);
    expect(base.pressure).toBeLessThan(1);
  });

  it('is off, so the site has no such world yet, and is Astra’s when asked for', () => {
    expect(kelvane.on).toBe(false);
    expect(planetSpecOf('kelvane')).toBeNull();
    expect(planetSpecOf('kelvane', { asAstra: true }).hosted).toMatchObject({ k: 6, radiusKm: 4380 });
  });

  it('has its station, its cutting works and its ice garden, each on its own place', () => {
    expect(kelvane.site.landmarks.map((l) => l.at)).toEqual(['lantern-station', 'cutting-works', 'glass-garden']);
  });
});
