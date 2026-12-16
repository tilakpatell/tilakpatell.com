import { describe, expect, it } from 'vitest';
import { WONDERS } from '../deep';
import { LIGHT_YEAR, NEIGHBOUR_SPACING, SPACINGS, nebulaRadius, spacingsOf } from './size';

const wonder = (id) => WONDERS.find((w) => w.id === id);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('a nebula’s size', () => {
  it('is a distance on the systems’ law: five light-years a neighbour spacing', () => {
    expect(LIGHT_YEAR * 5).toBe(NEIGHBOUR_SPACING);
    expect(nebulaRadius(10)).toBeCloseTo(21800, 6);
    expect(spacingsOf(NEIGHBOUR_SPACING * 3)).toBe(3);
  });

  it('gives each of the map’s nebulae a radius in its kind’s band: the Veil a remnant, the Cradle a star-birth cloud', () => {
    const veil = spacingsOf(wonder('veil').cloud);
    const cradle = spacingsOf(wonder('cradle').cloud);
    expect(veil).toBeGreaterThanOrEqual(SPACINGS.remnant[0]);
    expect(veil).toBeLessThanOrEqual(SPACINGS.remnant[1]);
    expect(cradle).toBeGreaterThanOrEqual(SPACINGS.birth[0]);
    expect(cradle).toBeLessThanOrEqual(SPACINGS.birth[1]);
  });

  it('holds systems: a named star inside each, and every other named place outside its gas', () => {
    for (const id of ['veil', 'cradle']) {
      const n = wonder(id);
      const others = WONDERS.filter((w) => w.id !== id && (!w.sector || w.sector === 'main'));
      const within = others.filter((w) => dist(w.at, n.at) < n.cloud).map((w) => w.kind);
      expect(within.length).toBeGreaterThan(0);
      expect(within.every((k) => k === 'star')).toBe(true);
    }
  });
});
