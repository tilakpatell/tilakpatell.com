import { expect, it } from 'vitest';
import { luma } from '../colour';
import { starSpectrum } from './starSpectrum';

it('uses solar white and keeps brightness separate from the star’s spectrum', () => {
  expect(starSpectrum("G")).toEqual([1, 1, 1]);
  let previous = Infinity;
  for (const type of ['O', 'B', 'A', 'F', 'G', 'K', 'M']) {
    const rgb = starSpectrum(type);
    expect(luma(rgb)).toBeCloseTo(1, 9);
    expect(rgb[2] / rgb[0]).toBeLessThan(previous);
    previous = rgb[2] / rgb[0];
  }
  for (const type of ['neutron', 'white dwarf', 'unknown', undefined]) expect(starSpectrum(type)).toBeNull();
});
