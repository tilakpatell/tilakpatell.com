import { describe, expect, it } from 'vitest';
import { NIGHT_SKY, createNightSky, starsOf } from './nightSky';

describe('the night over an authored world', () => {
  it('scatters its stars over the horizon, most faint, thinned low down, the same every time', () => {
    const { positions, colours } = starsOf({ count: 800, seed: 5 });
    expect(starsOf({ count: 800, seed: 5 }).positions).toEqual(positions);
    let low = 0, high = 0, nLow = 0, nHigh = 0, bright = 0;
    for (let i = 0; i < 800; i++) {
      const [x, y, z] = positions.slice(i * 3, i * 3 + 3);
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 5);
      expect(y).toBeGreaterThanOrEqual(NIGHT_SKY.floor);
      const light = colours[i * 3 + 1];
      if (light > 0.8) bright++;
      if (y < 0.15) (low += light), nLow++;
      if (y > 0.5) (high += light), nHigh++;
    }
    expect(low / nLow).toBeLessThan(high / nHigh);
    expect(bright).toBeGreaterThan(0);
    expect(bright).toBeLessThan(80);
  });

  it('hangs the stars and the moons given on the dome’s radius, more stars on a stronger level', () => {
    const sky = createNightSky({ radius: 1000, tier: 'low', moons: [{ az: 1, el: 0.4, color: '#ffffff' }, { az: -2, el: 0.2, color: '#c0c8e0' }] });
    const [stars, moons] = sky.children;
    expect(stars.name).toBe('flight-night-stars');
    expect(stars.geometry.attributes.position.count).toBe(NIGHT_SKY.stars.low);
    expect(moons.geometry.attributes.position.count).toBe(2);
    const p = moons.geometry.attributes.position;
    expect(Math.hypot(p.getX(0), p.getY(0), p.getZ(0))).toBeCloseTo(1000, 3);
    expect(p.getY(0)).toBeCloseTo(1000 * Math.sin(0.4), 3);
    expect(createNightSky({ radius: 1000, tier: 'ultra' }).children[0].geometry.attributes.position.count).toBeGreaterThan(NIGHT_SKY.stars.low);
    expect(createNightSky({ radius: 1000 }).children).toHaveLength(1);
    sky.dispose();
  });
});
