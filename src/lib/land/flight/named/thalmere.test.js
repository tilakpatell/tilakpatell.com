import { describe, expect, it } from 'vitest';
import { lookup } from '../../../../astra/expedition.js';
import { ownWorldChecks } from '../fixtures/ownWorld.js';
import { planetSpecOf } from '../planetSpec.js';
import thalmere from './thalmere.js';

describe('Thalmere, an ocean world of the site’s own', () => {
  it('rides a temperate ocean world of a G star at its own radius, afloat: its spot and its three places over open water', () => {
    const spec = ownWorldChecks(thalmere, { k: 1, temp: [278, 298], star: 'G' });
    expect(thalmere.afloat).toBe(true);
    // (the site's type is the world's word; Astra's family for it is its wet kind's, 'ocean' only past 80 % sea)
    expect(spec.type).toBe('ocean');
    expect(spec.water).toMatchObject({ kind: 'sea', level: 0 });
    // (a sea round most of the planet, and moons to pull its tides)
    const base = lookup(thalmere.base);
    expect(base.ocean).toBeGreaterThan(0.7);
    expect(base.moons.length).toBe(2);
  });

  it('is off, so the site has no such world yet, and is Astra’s when asked for', () => {
    expect(thalmere.on).toBe(false);
    expect(planetSpecOf('thalmere')).toBeNull();
    expect(planetSpecOf('thalmere', { asAstra: true }).hosted).toMatchObject({ k: 1, radiusKm: 6800 });
  });

  it('has its halls, its beacon and its sea stacks, each standing at the waterline', () => {
    expect(thalmere.site.landmarks.map((l) => l.at)).toEqual(['sailhalls', 'tide-beacon', 'the-stacks']);
    for (const l of thalmere.site.landmarks) for (const part of l.parts) expect(part.lift).toBeLessThan(0);
  });

  it('has a harbour town laid out by hand: halls, fish-houses, houses on piles, skiffs and rafts, none on another', () => {
    const town = thalmere.site.landmarks[0];
    const place = thalmere.site.pois.find((p) => p.id === town.at);
    const stood = town.parts.flatMap((part) => part.spots.map(([x, z]) => ({ part, x, z })));
    // (a town, not three halls on the sea: five kinds of thing, thirty standing, every one inside the place)
    expect(new Set(town.parts.map((p) => p.url)).size).toBeGreaterThanOrEqual(5);
    expect(stood.length).toBeGreaterThanOrEqual(30);
    for (const s of stood) expect(Math.hypot(s.x, s.z), s.part.url).toBeLessThanOrEqual(place.r);
    // (nothing in another: every two things further apart than half their sizes together)
    for (const [i, a] of stood.entries()) for (const b of stood.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.part.url} and ${b.part.url}`).toBeGreaterThan((a.part.metres + b.part.metres) * 0.5);
  });
});
