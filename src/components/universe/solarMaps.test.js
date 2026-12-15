import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SOLAR_MAPS, SOLAR_RINGS, solarMap, solarRing, solarWidth } from './solarMaps';

describe('the real Solar System’s measured maps', () => {
  it('names a file that is there for every body, layer and size', () => {
    for (const [body, kinds] of Object.entries(SOLAR_MAPS)) {
      expect(['ground', 'radar', 'clouds', 'modelled']).toContain(kinds.seen);
      for (const [kind, widths] of Object.entries(kinds).filter(([k]) => k !== 'seen')) {
        for (const w of widths) {
          const { url, width } = solarMap(body, kind, w);
          expect(width).toBe(w);
          expect(existsSync(`public${url}`), url).toBe(true);
        }
      }
    }
  });

  it('gives every level every layer, smaller where the device is', () => {
    expect(solarWidth('low')).toBe(1024);
    expect(solarWidth('low', { near: true })).toBe(1024);
    expect(solarWidth('mid', { near: true })).toBe(2048);
    expect(solarWidth('high')).toBe(2048);
    expect(solarWidth('high', { near: true, maxTextureSize: 8192, memory: 8 })).toBe(8192);
    expect(solarWidth('ultra')).toBe(4096);
    expect(solarMap('mars', 'normal', solarWidth('low')).url).toBe('/textures/solar/mars-normal-1k.webp');
  });

  it('never asks for more than the chip, the memory or the source holds', () => {
    expect(solarWidth('ultra', { near: true, maxTextureSize: 4096 })).toBe(4096);
    expect(solarWidth('high', { near: true, memory: 4 })).toBe(4096);
    expect(solarWidth('ultra', { maxTextureSize: 2048 })).toBe(2048);
    expect(solarMap('jupiter', 'colour', 8192)).toEqual({ url: '/textures/solar/jupiter-3k.webp', width: 3601 });
    expect(solarMap('moon', 'normal', 8192).width).toBe(4096);
    expect(solarMap('jupiter', 'normal', 4096)).toBeNull();
    expect(solarMap('pluto')).toBeNull();
    expect(solarMap('venus', 'clouds', solarWidth('low')).url).toBe('/textures/solar/venus-clouds-1k.webp');
    expect(solarMap('mars', 'clouds')).toBeNull();
  });

  it('names Saturn’s ring strips at every size, and says where they start and end', () => {
    const { inner, outer, planet, widths } = SOLAR_RINGS.saturn;
    expect(inner).toBeGreaterThan(planet);
    expect(outer).toBeGreaterThan(inner);
    for (const kind of ['colour', 'light']) {
      for (const w of widths) {
        const { url, width } = solarRing('saturn', kind, w);
        expect(width).toBe(w);
        expect(existsSync(`public${url}`), url).toBe(true);
      }
    }
    expect(solarRing('saturn', 'colour', solarWidth('low')).url).toBe('/textures/solar/saturn-rings-1k.webp');
    expect(solarRing('uranus')).toBeNull();
  });
});
