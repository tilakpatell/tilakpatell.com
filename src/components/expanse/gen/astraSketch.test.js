// A system's sketch (astra/generate.js's systemSketch) is the chart's way into Astra: what it gives must be what
// the whole system gives, value for value, or the map would lay out a system the visitor never lands in.
import { describe, expect, it } from 'vitest';
import { milky } from '../../../astra/catalog.js';
import { systemFor, systemSketch } from '../../../astra/generate.js';

const BODY = ['id', 'name', 'index', 'm', 'r', 'er', 'axis', 'e', 'period', 'inclination', 'node', 'peri', 'anomaly', 'rings', 'locked', 'k', 'eq', 'temp', 'pressure', 'ocean', 'seed'];
const read = (o) => Object.fromEntries(BODY.map((key) => [key, o[key]]));
const chart = (host) => ({
  star: { id: host.id, name: host.name, r: host.r, spec: host.spec, luminosity: host.luminosity },
  planets: host.planets.map((p) => ({ ...read(p), moons: p.moons.map(read) })),
});

describe('a system’s sketch', () => {
  it('gives every value the chart reads exactly as the whole system does, the opening system’s too', () => {
    // (the first, the hand-set opening system; a run of numbered ones; some from the old ids’ range and past it)
    const numbers = [0, ...Array.from({ length: 300 }, (_, i) => 2049 + i * 37), 1052676, 2 ** 33 + 5, 2 ** 40 + 911];
    let bodies = 0;
    for (const n of numbers) {
      const whole = chart(systemFor(milky, n));
      expect(chart(systemSketch(milky, n)), `u1:mw:${n}`).toEqual(whole);
      bodies += whole.planets.reduce((sum, p) => sum + 1 + p.moons.length, 0);
    }
    expect(bodies).toBeGreaterThan(2000);
  });

  it('is a fresh system each time, and leaves the whole system’s own parts out', () => {
    const a = systemSketch(milky, 2049);
    expect(systemSketch(milky, 2049)).not.toBe(a);
    expect(a.planets[0].world).toBeUndefined();
    expect(a.planets[0].pole).toBeUndefined();
    expect(a.planets[0].tint).toBeUndefined();
  });
});
