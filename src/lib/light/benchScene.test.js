import { describe, expect, it } from 'vitest';
import { SUN } from '../three/pictureRules';
import { BENCH_SUN, partsOf, planetRadiance, stageOf, starRadiance } from './benchScene';

describe('the bench’s stage', () => {
  it('lights by the one picture’s sun', () => {
    expect(BENCH_SUN).toBe(SUN);
  });

  it('centres a subject and makes its longest side 1', () => {
    const s = stageOf({ box: [[-10, 0, 0], [10, 2, 4]] });
    expect(s.centre).toEqual([0, 1, 2]);
    expect(s.scale).toBeCloseTo(1 / 20, 9);
    expect(Math.hypot(...s.eye)).toBeGreaterThan(0.5);
    expect(s.planet).toBeNull();
  });

  it('puts the planet at its stated size and lights it as a Lambert sphere', () => {
    const s = stageOf({ box: [[0, 0, 0], [1, 1, 1]], light: 'planet' });
    const d = Math.hypot(...s.planet.centre);
    expect((2 * Math.asin(s.planet.radius / d) * 180) / Math.PI).toBeCloseTo(70, 6);
    const full = planetRadiance(s.planet, s.star, s.star.dir);
    expect(full[1]).toBeCloseTo((0.3 * 0.92 * s.star.colour[1] * SUN) / Math.PI, 6);
    expect(planetRadiance(s.planet, s.star, s.star.dir.map((v) => -v))).toEqual([0, 0, 0]);
  });

  it('draws the star as bright as its irradiance asks', () => {
    const s = stageOf({ box: [[0, 0, 0], [1, 1, 1]] });
    const L = starRadiance(s.star)[0];
    expect(L * Math.PI * Math.sin(s.star.radius) ** 2).toBeCloseTo(SUN, 6);
  });

  it('lays out the spheres and the shadow', () => {
    expect(partsOf('spheres')).toHaveLength(18);
    expect(partsOf('shadow').map((p) => p.kind)).toEqual(['plate', 'sphere']);
  });
});
