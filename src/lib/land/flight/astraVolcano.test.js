import { it, expect } from 'vitest';
import { volcanicHeight } from './astraVolcano.js';

const scale = .018;
const datum = 0.18;
const pivot = Math.PI * 5 / 6;
const noise = (x, y, z) => Math.sin(x + .42 * y - .28 * z) * .45;
const direction = (a, b) => [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
const sample = (a, b, seed) => datum + volcanicHeight(direction(a, b), seed, noise, scale, datum);

it('cuts a pool at the primary vent and retains the country beyond the apron', () => {
  expect(sample(pivot, 0, 188)).toBeLessThan(0);
  expect(sample(pivot, Math.PI / 2, 188)).toBe(datum);
  expect(sample(pivot, 6 * scale, 188)).toBe(datum);
  let high = -Infinity;
  let low = Infinity;
  for (let i = -15; i <= 15; i++) for (let j = -15; j <= 15; j++) {
    const h = sample(pivot + i * scale * .12, j * scale * .12, 188);
    high = Math.max(high, h);
    low = Math.min(low, h);
  }
  expect(high - low).toBeGreaterThan(.05);
});

it('wraps the date line and varies its layout with all the seed bits', () => {
  for (let j = -12; j <= 12; j++) expect(sample(Math.PI, j * .09, 41.75))
    .toBeCloseTo(sample(-Math.PI, j * .09, 41.75), 8);
  const shape = (seed) => Array.from({ length: 91 }, (_, j) => sample(j * .387, Math.sin(j) * .85, seed));
  expect(shape(16.125)).not.toEqual(shape(16.125 + 1 / 512));
});
