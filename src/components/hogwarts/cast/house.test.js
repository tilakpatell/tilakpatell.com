import { describe, expect, it } from 'vitest';
import { HOUSES, houseOf, recolour, trimOf } from './house';

const px = (...rgb) => new Uint8ClampedArray(rgb.flatMap((c) => [...c, 255]));

describe('a student’s house in their robes', () => {
  it('knows the four houses and nothing else', () => {
    expect(houseOf('Slytherin')).toBe('slytherin');
    expect(houseOf('durmstrang')).toBe(null);
    expect(houseOf(null)).toBe(null);
  });

  it('tells the trim from skin, red hair and the robe’s black', () => {
    expect(trimOf(120, 20, 24)).toBe(1); // the scarf’s crimson
    expect(trimOf(70, 8, 10)).toBe(1); // in shade
    expect(trimOf(200, 150, 40)).toBe(2); // its gold
    expect(trimOf(232, 160, 128)).toBe(0); // a face
    expect(trimOf(170, 70, 20, { gold: false })).toBe(0); // red hair (Ron’s: his body’s gold is off, TRIM)
    expect(trimOf(20, 20, 22)).toBe(0); // the robe
    expect(trimOf(200, 150, 40, { gold: false })).toBe(0); // a body whose gold can’t be told
  });

  it('paints the trim in the house’s colours, keeping its shade, and leaves the rest', () => {
    const before = px([120, 20, 24], [60, 10, 12], [200, 150, 40], [232, 160, 128]);
    const after = recolour(before, 'slytherin');
    const g = HOUSES.slytherin.first;
    // (green where it was crimson, the darker fold darker)
    expect(after[1]).toBeGreaterThan(after[0]);
    expect(after[1] / g[1]).toBeCloseTo(120 / 255 / 0.36, 1);
    expect(after[5]).toBeLessThan(after[1]);
    // (silver where it was gold)
    expect(Math.abs(after[8] - after[10])).toBeLessThan(20);
    // (the face as it was)
    expect([...after.slice(12, 16)]).toEqual([232, 160, 128, 255]);
  });

  it('gives Gryffindor’s own picture back as it is', () => {
    const before = px([120, 20, 24]);
    expect(recolour(before, 'gryffindor')).toBe(before);
  });
});
