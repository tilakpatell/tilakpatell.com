import { describe, expect, it } from 'vitest';
import { rng } from './kitNodes';
import { LIGHT_MOST, MAG_MOST, fluxOf, magnitudeOf, starField, stirOf } from './starField';

describe('the stars outside the glass', () => {
  it('counts about three times as many stars a magnitude fainter', () => {
    expect(magnitudeOf(0)).toBeCloseTo(0);
    expect(magnitudeOf(1)).toBeCloseTo(MAG_MOST);
    // the share brighter than m is 10^(m/2) of 10^(MAG_MOST/2), less the one
    const share = (m) => (Math.pow(10, m / 2) - 1) / (Math.pow(10, MAG_MOST / 2) - 1);
    for (const m of [2, 4, 5, 6]) expect(magnitudeOf(share(m))).toBeCloseTo(m, 6);
    expect(share(6) / share(5)).toBeGreaterThan(3);
  });

  it('gives a star 10^0.4 the light of one a magnitude fainter', () => {
    expect(fluxOf(MAG_MOST)).toBeCloseTo(1);
    expect(fluxOf(3) / fluxOf(4)).toBeCloseTo(Math.pow(10, 0.4));
  });

  it('makes nearly all of them a pinprick, and a bright few bigger and brighter', () => {
    const { pos, size, col } = starField(rng(4), { count: 4000, radius: 100 });
    expect(pos.length).toBe(12000);
    const sizes = [...size].sort((a, b) => a - b);
    expect(sizes[Math.floor(sizes.length * 0.5)]).toBeLessThan(1.6);
    expect(sizes.at(-1)).toBeGreaterThan(3);
    expect(sizes.at(-1)).toBeLessThan(4.5);
    const light = [];
    for (let i = 0; i < 4000; i++) light.push(Math.max(col[i * 3], col[i * 3 + 1], col[i * 3 + 2]));
    light.sort((a, b) => a - b);
    expect(light[2000]).toBeLessThan(1);
    expect(light.at(-1)).toBeLessThanOrEqual(LIGHT_MOST + 1e-6);
    expect(light.at(-1)).toBeGreaterThan(2);
    // every star on the sky’s sphere
    for (let i = 0; i < 4000; i++) expect(Math.hypot(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])).toBeCloseTo(90, 3);
  });

  it('is the same sky for the same seed', () => {
    expect(starField(rng(3), { count: 50 })).toEqual(starField(rng(3), { count: 50 }));
    expect(starField(rng(3), { count: 50 }).pos).not.toEqual(starField(rng(4), { count: 50 }).pos);
  });

  it('shows none of the streaking stars at rest, all of them by the end of the spool', () => {
    expect(stirOf(0)).toBe(0);
    expect(stirOf(0.03)).toBeCloseTo(0.5);
    expect(stirOf(0.08)).toBe(1);
    expect(stirOf(1)).toBe(1);
  });
});
