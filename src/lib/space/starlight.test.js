import { describe, expect, it } from 'vitest';
import { FULL_RADII, SPACE_LIGHT, STARLIGHT, fullOf, lightShare, spaceSuns } from './starlight';

describe('a star’s light by distance', () => {
  it('is whole at its full distance and falls by the square past it', () => {
    expect(lightShare(1000, 1000)).toBe(1);
    expect(lightShare(2000, 1000)).toBeCloseTo(0.25, 12);
    expect(lightShare(1500, 1000)).toBeCloseTo(1 / 2.25, 12);
  });

  it('is brighter nearer, never past the most, never under the least', () => {
    let last = Infinity;
    for (let d = 50; d < 40000; d *= 1.3) {
      const s = lightShare(d, 1200);
      expect(s).toBeLessThanOrEqual(last);
      expect(s).toBeLessThanOrEqual(STARLIGHT.most);
      expect(s).toBeGreaterThanOrEqual(STARLIGHT.least);
      last = s;
    }
    expect(lightShare(100, 1200)).toBe(STARLIGHT.most);
    expect(lightShare(1e6, 1200)).toBe(STARLIGHT.least);
    // a near world, a middle one and a far one are three different lights
    expect(lightShare(700, 1200)).toBeGreaterThan(lightShare(1200, 1200) * 1.25);
    expect(lightShare(1200, 1200)).toBeGreaterThan(lightShare(2400, 1200) * 3);
  });

  it('takes its own ends, and never divides by nought', () => {
    expect(lightShare(10, 1000, { most: 2, least: 0.5 })).toBe(2);
    expect(lightShare(1e9, 1000, { most: 2, least: 0.5 })).toBe(0.5);
    expect(lightShare(0, 1000)).toBe(STARLIGHT.most);
    expect(Number.isFinite(lightShare(NaN, 1000))).toBe(true);
  });

  it('lights further from a hotter star, and every class has a number', () => {
    for (const c of ['O', 'B', 'A', 'F', 'G', 'K', 'M', 'white dwarf', 'neutron']) expect(FULL_RADII[c]).toBeGreaterThan(3);
    expect(fullOf({ size: 100, class: 'O' })).toBeGreaterThan(fullOf({ size: 100, class: 'M' }));
    expect(fullOf({ size: 100, class: 'unknown' })).toBe(500);
    expect(fullOf({ size: 100, class: 'G', full: 4200 })).toBe(4200);
  });
});

describe('the light of space, on a world with no star', () => {
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

  it('is two faint lights, neither a sun: far under the least of a star’s', () => {
    const { key, back } = spaceSuns();
    expect(lum(key)).toBeGreaterThan(0.05);
    expect(lum(key)).toBeLessThan(0.2);
    expect(lum(back)).toBeGreaterThan(0.02);
    expect(lum(back)).toBeLessThan(lum(key));
    expect(SPACE_LIGHT.key).toBeLessThan(0.25);
  });

  it('leans to the colour of the space it is in, and is never dimmer for it', () => {
    const plain = spaceSuns();
    const red = spaceSuns({ colour: [1, 0.2, 0.1], k: 1 });
    expect(red.key[0] / red.key[2]).toBeGreaterThan(plain.key[0] / plain.key[2]);
    expect(lum(red.key)).toBeGreaterThan(lum(plain.key) * 0.8);
    expect(spaceSuns({ colour: [1, 0, 0], k: 0 })).toEqual(plain);
    expect(spaceSuns({ colour: [1, 0, 0], k: 5 })).toEqual(spaceSuns({ colour: [1, 0, 0], k: 1 }));
  });
});
