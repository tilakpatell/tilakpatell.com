import { describe, expect, it } from 'vitest';
import { SKY_STAR, starSeen } from '../../lib/space/starSky';
import { BAND_AXIS, CLASSES, COUNT, curveStars, starCount } from './skyStars';

const dot = (a, i, b) => a[i * 3] * b[0] + a[i * 3 + 1] * b[1] + a[i * 3 + 2] * b[2];

describe('the Curve’s stars', () => {
  it('are the same every visit', () => {
    const a = curveStars(500);
    const b = curveStars(500);
    expect([...a.dirs]).toEqual([...b.dirs]);
    expect([...a.stops]).toEqual([...b.stops]);
  });

  it('are unit ways with a colour and a seed each', () => {
    const s = curveStars(2000);
    expect(s.count).toBe(2000);
    for (let i = 0; i < s.count; i++) {
      expect(Math.hypot(s.dirs[i * 3], s.dirs[i * 3 + 1], s.dirs[i * 3 + 2])).toBeCloseTo(1, 5);
      expect(Math.max(s.tints[i * 3], s.tints[i * 3 + 1], s.tints[i * 3 + 2])).toBeCloseTo(1, 5);
      expect(s.seeds[i]).toBeGreaterThanOrEqual(0);
      expect(s.seeds[i]).toBeLessThan(1);
    }
  });

  it('crowd toward the Curve’s band, and are still everywhere', () => {
    const s = curveStars(20000);
    let near = 0;
    let far = 0;
    for (let i = 0; i < s.count; i++) {
      const lat = Math.abs(dot(s.dirs, i, BAND_AXIS)); // the sine of how far off the band it is
      if (lat < 0.26) near++;
      if (lat > 0.7) far++;
    }
    // (a sphere's even share within 15° of a great circle is 0.26, and past 44° of it 0.3)
    expect(near / s.count).toBeGreaterThan(0.4);
    expect(far / s.count).toBeGreaterThan(0.08);
  });

  it('are mostly faint and a few bright, as a real sky is', () => {
    const s = curveStars(20000);
    const seen = [...s.stops].map((v) => starSeen(v).bright).sort((a, b) => a - b);
    const at = (q) => seen[Math.floor(q * (seen.length - 1))];
    expect(at(0.5)).toBeLessThan(0.3 * SKY_STAR.bright[2]);
    expect(at(0.999)).toBeGreaterThan(0.8 * SKY_STAR.bright[2]);
    // (none dark: a star with no light is not drawn, and would be a wasted point)
    expect(seen[0]).toBeGreaterThan(0);
  });

  it('are in order, the brightest first, so a lighter level takes the head of the list', () => {
    const s = curveStars(3000);
    for (let i = 1; i < s.count; i++) expect(s.stops[i]).toBeLessThanOrEqual(s.stops[i - 1]);
    const few = curveStars(3000, { keep: 700 });
    expect(few.count).toBe(700);
    expect([...few.stops]).toEqual([...s.stops.slice(0, 700)]);
  });

  it('counts by the level, every level some', () => {
    expect(starCount('ultra')).toBe(COUNT.ultra);
    expect(starCount('low')).toBe(COUNT.low);
    expect(COUNT.low).toBeGreaterThan(1000);
    expect(COUNT.ultra).toBeGreaterThan(COUNT.high);
    expect(COUNT.high).toBeGreaterThan(COUNT.mid);
    expect(COUNT.mid).toBeGreaterThan(COUNT.low);
    expect(starCount('nonsense')).toBe(COUNT.high);
  });

  it('weighs its classes to one', () => {
    expect(CLASSES.reduce((sum, c) => sum + c.share, 0)).toBeCloseTo(1, 9);
  });
});
