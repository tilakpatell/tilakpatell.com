import { describe, expect, it } from 'vitest';
import { lookup } from '../../../../astra/expedition.js';
import { ownWorldChecks } from '../fixtures/ownWorld.js';
import { planetSpecOf } from '../planetSpec.js';
import kelvane from './kelvane.js';

describe('Kelvane, an ice world of the site’s own', () => {
  it('rides a frozen ocean world of a G star, at its own radius, its spot and its three places on gentle dry ice', () => {
    const spec = ownWorldChecks(kelvane, { k: 6, temp: [200, 225], star: 'G', spotSlope: 0.04 });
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

  it('has its camp, its station and its ice garden, each on its own place, the camp laid out by hand', () => {
    expect(kelvane.site.landmarks.map((l) => l.at)).toEqual(['cutting-works', 'lantern-station', 'glass-garden']);
    const camp = kelvane.site.landmarks[0];
    const place = kelvane.site.pois.find((p) => p.id === camp.at);
    const stood = camp.parts.flatMap((part) => part.spots.map(([x, z]) => ({ part, x, z })));
    // (a camp, not a model on a plain: nine kinds of thing, thirty standing, every one inside the place and none
    // of the big ones on top of another)
    expect(camp.parts.length).toBeGreaterThanOrEqual(9);
    expect(stood.length).toBeGreaterThanOrEqual(26);
    for (const s of stood) expect(Math.hypot(s.x, s.z), s.part.url).toBeLessThanOrEqual(place.r);
    const big = stood.filter((s) => s.part.metres >= 28);
    for (const [i, a] of big.entries()) for (const b of big.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.part.url} and ${b.part.url}`).toBeGreaterThan((a.part.metres + b.part.metres) * 0.3);
  });
});
