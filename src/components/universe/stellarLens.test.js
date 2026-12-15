import { expect, it } from 'vitest';
import { lensStar, createLensCover } from './stellarLens';

it('finds both moving and named suns without turning a glow into a sun', () => {
  const home = { id: 'sun', r: 8 };
  const moving = { id: 'E:5,3:2', r: 10 };
  const sources = [moving, { id: 'disc', glow: true, r: 25 }];
  expect(lensStar({ id: 'sun' }, { sun: home }, sources)).toBe(home);
  expect(lensStar(moving, {}, sources)).toBe(moving);
  expect(lensStar({ id: 'disc' }, {}, sources)).toBeNull();
  expect(lensStar({ id: null }, {}, sources)).toBeNull();
  expect(lensStar(moving, {}, [])).toBeNull();
});

it('hides only the obscured fraction of a sun as a generated moon transits', () => {
  const star = { id: 'A', at: [100, 0, 0], r: 10 };
  const moon = { solid: { at: [50, 0, 0], r: 2.5 } };
  const hidden = createLensCover([star, null], () => [moon]);
  expect(hidden([0, 0, 0], star)).toBeCloseTo(.25, 2);
  // The visible disc can be smaller than the star used for flight.
  expect(hidden([0, 0, 0], star, 4)).toBe(1);
  expect(star.r).toBe(10);
  moon.solid.r = 6;
  expect(hidden([0, 0, 0], star)).toBe(1);
  moon.gone = true;
  expect(hidden([0, 0, 0], star)).toBe(0);
  moon.gone = false;
  moon.solid.at[0] = 110;
  expect(hidden([0, 0, 0], star)).toBe(0);
});
