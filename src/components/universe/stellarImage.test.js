import { expect, it } from 'vitest';
import { APPARENT, pxPerRadian } from '../../lib/space/apparent';
import { SUN } from './layout';
import { solarRadius, starImage } from './stellarImage';

const lens = pxPerRadian(1 / Math.tan(17 * Math.PI / 180), 1080);

it('gives the Sun its half-degree diameter from Earth, keeping the close surface intact', () => {
  const d = Math.hypot(...SUN.at);
  expect(360 / Math.PI * Math.atan(solarRadius(d) / d)).toBeCloseTo(0.533, 3);
  expect(solarRadius(40000)).toBe(SUN.r);
});

it('resolves a star locally, then keeps just its light, falling with distance', () => {
  const close = starImage(200, 5000, lens);
  expect(close.disc).toBe(1);
  expect(close.point).toBe(0);
  const far = starImage(2, 20000, lens);
  expect(far.px).toBeLessThan(APPARENT.hand[0]);
  expect(far.disc).toBe(0);
  expect(far.point).toBeGreaterThan(0);
  expect(far.point / starImage(2, 40000, lens).point).toBeCloseTo(4);
  expect(starImage(2, 1e7, lens).shown).toBe(false);
});
