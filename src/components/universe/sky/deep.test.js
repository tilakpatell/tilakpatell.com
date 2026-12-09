import { describe, expect, it } from 'vitest';
import { reservedIn } from '../__fixtures__/glsl';
import { SECTOR } from '../../../lib/space/address';
import { GALAXY_CELL, galaxyCell, galaxyShown } from '../../../lib/space/galaxies';
import { DEEP_GLSL, DEEP_SKY, avoidance, bandWidth, deepBuild, deepFade, deepInside, deepMost, deepRings } from './deep';
import { GALAXY_LIGHT_LEAST, GALAXY_SKY, discWays, galaxyDrawn, galaxyLight } from './galaxies';
import { HOME_GALAXY } from './place';
import { lookFrag } from './shaders';

const CELL = GALAXY_CELL * SECTOR;
// out between the galaxies, half a cell from home's, and at home
const BETWEEN = [CELL * 0.5, 0.2 * CELL, CELL * 0.5];
const built = (point, rings = 2, home = HOME_GALAXY) => {
  const b = deepBuild(point, { rings, home });
  while (!b.step()) {
    /* (a slab a step) */
  }
  return b;
};

describe('the deep field’s reach', () => {
  it('walks more cells the better the tier, and the fewest on a small screen', () => {
    expect(deepRings({ level: 'ultra' })).toBe(DEEP_SKY.rings.ultra);
    expect(deepRings({ level: 'high' })).toBe(DEEP_SKY.rings.high);
    expect(deepRings({ level: 'mid' })).toBe(DEEP_SKY.rings.mid);
    expect(deepRings({ level: 'low' })).toBe(DEEP_SKY.rings.low);
    expect(deepRings({})).toBe(DEEP_SKY.rings.mid);
    expect(deepRings({ small: true, level: 'high' })).toBe(DEEP_SKY.rings.low);
    expect(DEEP_SKY.rings.high).toBeGreaterThan(DEEP_SKY.rings.mid);
    expect(DEEP_SKY.rings.mid).toBeGreaterThan(DEEP_SKY.rings.low);
    // (further than the near field's three rings, or it would add nothing)
    expect(DEEP_SKY.rings.low).toBeGreaterThan(3);
    expect(Object.isFrozen(DEEP_SKY)).toBe(true);
  });

  it('holds a galaxy a cell at most', () => {
    expect(deepMost(0)).toBe(1);
    expect(deepMost(2)).toBe(125);
    expect(deepMost(9)).toBe(19 ** 3);
  });
});

describe('the deep field’s rows', () => {
  it('are every galaxy the cells round the ship’s cell show, home’s left to the near field', () => {
    const b = built(BETWEEN);
    const c = galaxyCell(BETWEEN);
    const want = [];
    for (let z = -2; z <= 2; z++) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) want.push(galaxyShown(c[0] + x, c[1] + y, c[2] + z, { home: HOME_GALAXY }));
    const ids = want.filter(Boolean).map((g) => g.id);
    expect(b.rows.map((r) => r.id).sort()).toEqual(ids.sort());
    expect(b.rows.length).toBeGreaterThan(10);
    expect(b.rows.length).toBeLessThanOrEqual(deepMost(2));
    expect(b.rows.map((r) => r.id)).not.toContain(HOME_GALAXY.id);
    expect(b.cell).toEqual(c);
  });

  it('write each where it lies about the place they were made from, in its own plane and colours', () => {
    const b = built(BETWEEN);
    expect(b.origin).toEqual(BETWEEN);
    for (const r of b.rows) {
      const g = galaxyShown(...r.id.slice(2).split(',').map(Number));
      r.at.forEach((v, i) => expect(v).toBeCloseTo(g.at[i] - BETWEEN[i], 3));
      expect(r).toMatchObject({ reach: g.reach, kind: g.kind, arms: g.arms, wind: g.wind, seed: g.seed, old: g.old, young: g.young, axis: g.axis });
      expect(r.u).toEqual(discWays(g.axis).u);
      expect(r.v).toEqual(discWays(g.axis).v);
      // (its two ways at right angles, across its axis)
      const dot = (a, q) => a[0] * q[0] + a[1] * q[1] + a[2] * q[2];
      expect(Math.abs(dot(r.u, r.v)) + Math.abs(dot(r.u, r.axis)) + Math.abs(dot(r.v, r.axis))).toBeLessThan(1e-9);
    }
  });

  it('are made a slab of cells a step, and say when they are whole', () => {
    const b = deepBuild(BETWEEN, { rings: 2, home: HOME_GALAXY });
    expect(b.done).toBe(false);
    let steps = 0;
    while (!b.step()) steps += 1;
    // (five slabs: four steps say not yet, the fifth says done)
    expect(steps).toBe(4);
    expect(b.done).toBe(true);
    const rows = b.rows;
    expect(b.step()).toBe(true);
    expect(b.rows).toBe(rows);
    // (or several at a time)
    const quick = deepBuild(BETWEEN, { rings: 2, home: HOME_GALAXY });
    expect(quick.step(5)).toBe(true);
    expect(quick.rows.map((r) => r.id)).toEqual(rows.map((r) => r.id));
  });

  it('take any place, a broken one as the middle of things', () => {
    expect(built([NaN, null, undefined]).origin).toEqual([0, 0, 0]);
    expect(built(null).rows.map((r) => r.id)).toEqual(built([0, 0, 0]).rows.map((r) => r.id));
  });
});

describe('how much of a far galaxy shows', () => {
  it('is all of it near, none at the field’s reach, and less the farther between: a soft sphere, never the cube', () => {
    const reach = 5 * CELL;
    expect(deepFade(0, 5)).toBe(1);
    expect(deepFade(DEEP_SKY.soft * reach, 5)).toBe(1);
    expect(deepFade(reach, 5)).toBe(0);
    expect(deepFade(reach * 2, 5)).toBe(0);
    let was = 1;
    for (let d = DEEP_SKY.soft * reach; d <= reach; d += reach / 50) {
      const k = deepFade(d, 5);
      expect(k).toBeLessThanOrEqual(was);
      expect(k >= 0 && k <= 1).toBe(true);
      was = k;
    }
    // (the field's reach is inside what it walks: a cube's nearest face is half a cell further)
    expect(DEEP_SKY.soft).toBeLessThan(1);
  });

  it('is less behind the band’s own plane, as our own galaxy hides what is behind its disc', () => {
    const w = bandWidth(0.3);
    expect(avoidance(0, w, 1)).toBeCloseTo(1 - DEEP_SKY.avoid, 12);
    expect(avoidance(0, w, 0)).toBe(1);
    expect(avoidance(1, w, 1)).toBeCloseTo(1, 6);
    expect(avoidance(0.05, w, 1)).toBeCloseTo(avoidance(-0.05, w, 1), 12);
    let was = 0;
    for (let lat = 0; lat <= 1; lat += 0.01) {
      const k = avoidance(lat, w, 1);
      expect(k).toBeGreaterThanOrEqual(was - 1e-12);
      expect(k >= 1 - DEEP_SKY.avoid && k <= 1).toBe(true);
      was = k;
    }
    // (none at all out between the galaxies, half of it where half the band is)
    expect(avoidance(0, w, 0.5)).toBeCloseTo(1 - DEEP_SKY.avoid / 2, 12);
    for (const band of [-1, 2]) expect(avoidance(0, w, band)).toBe(avoidance(0, w, Math.min(1, Math.max(0, band))));
  });

  it('is fainter all over from inside a galaxy, its own glow over them', () => {
    expect(deepInside(0)).toBe(1);
    expect(deepInside(1)).toBeCloseTo(1 - DEEP_SKY.inside, 12);
    expect(deepInside(0.5)).toBeCloseTo(1 - DEEP_SKY.inside / 2, 12);
    expect([deepInside(-3), deepInside(4)]).toEqual([deepInside(0), deepInside(1)]);
    expect(DEEP_SKY.inside > 0 && DEEP_SKY.inside < 1).toBe(true);
  });

  it('takes the band’s width as the band’s shader has it', () => {
    expect(bandWidth(0)).toBe(DEEP_SKY.band[0]);
    expect(bandWidth(1)).toBe(DEEP_SKY.band[1]);
    expect(lookFrag('')).toContain(`float width = mix(${DEEP_SKY.band[0]}, ${DEEP_SKY.band[1]}, uNear);`);
  });
});

describe('the deep field’s numbers on the chip', () => {
  it('are the near field’s and this file’s, the same numbers', () => {
    const f = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);
    for (const n of [GALAXY_SKY.near, GALAXY_SKY.grow, GALAXY_SKY.least, GALAXY_LIGHT_LEAST, DEEP_SKY.soft, DEEP_SKY.avoid, DEEP_SKY.avoidWide, DEEP_SKY.inside]) expect(DEEP_GLSL).toContain(f(n));
    for (const fn of ['float deepDrawn(float span)', 'float deepLight(float span)', 'float deepFade(float dist, float reach)', 'float deepInside(float band)', 'float avoidance(float lat, float width, float band)']) expect(DEEP_GLSL).toContain(fn);
    expect(reservedIn(DEEP_GLSL)).toEqual([]);
    // (and the size and the light they stand for are the near field's own)
    expect(galaxyDrawn(GALAXY_SKY.near / 4)).toBeGreaterThan(GALAXY_SKY.near / 4);
    expect(galaxyLight(0)).toBe(GALAXY_LIGHT_LEAST);
  });
});
