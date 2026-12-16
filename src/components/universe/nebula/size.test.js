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

  it('marks only a nebula open (deep.js’s `open`: alone in open space, no neighbourhood’s)', () => {
    for (const w of WONDERS.filter((x) => x.open)) expect(w.kind, w.id).toBe('nebula');
  });

  it('lies in open space: no hand-made place inside its gas or touching it (deep.js NEBULA_AT)', () => {
    for (const id of ['veil', 'cradle']) {
      const n = wonder(id);
      for (const w of WONDERS.filter((x) => x.id !== id && (!x.sector || x.sector === 'main'))) expect(dist(w.at, n.at), `${id} and ${w.id}`).toBeGreaterThan(n.cloud + (w.cloud ?? w.r));
    }
  });
});
