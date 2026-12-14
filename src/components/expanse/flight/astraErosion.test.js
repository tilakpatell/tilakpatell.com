import { resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { planetSpecOf } from './planets';
import { RANGE, TILE, erosionFrame, erosionFunctions, erosionPatch, placeOn, reliefFor } from './astraErosion';
import { scanFor } from './astraSurface';
import { chartOf } from '../../../lib/land/flight/sphere';

const planet = planetSpecOf('e:1,0:6:0');

describe('Astra’s erosion field on the flight’s ground', () => {
  it('gives every level the field the orbit view holds for it, and none to a cloud deck or a template world', async () => {
    // (galaxy/astraOrbit.js's ASTRA_MAPS names the same three; its files, at its sizes)
    for (const [tier, name, size] of [['ultra', 'relief', 4096], ['high', 'relief', 4096], ['mid', 'relief-sm', 2048], ['low', 'relief-xs', 1024]]) {
      expect(reliefFor(planet, scanFor(planet, tier, false)), tier).toBe(name);
      const meta = await sharp(resolve('public/astra', name + '.webp')).metadata();
      expect([name, meta.width, meta.height]).toEqual([name, size, size]);
    }
    expect(reliefFor(planet, scanFor(planet, 'high', false))).toBe('relief');
    expect(reliefFor(planet, scanFor(planet, 'mid', false))).toBe('relief-sm');
    expect(reliefFor(planet, scanFor(planet, 'low', false))).toBe('relief-xs');
    // A tablet never takes the 4096 master.
    expect(reliefFor(planet, scanFor(planet, 'ultra', true))).toBe('relief-sm');
    expect(reliefFor(planet, scanFor(planet, 'low', true))).toBe('relief-xs');
    expect(reliefFor({ ...planet, soft: true }, ['strata', 'stratanormal'])).toBeNull();
    expect(reliefFor(planetSpecOf('hoth'), ['strata', 'stratanormal'])).toBeNull();
    expect(reliefFor(planet, null)).toBeNull();
  });

  it('lays the tile at Astra’s own size: 12.288 km across, 287 m from its lowest to its highest', () => {
    for (const id of ['e:1,0:0:1', 'e:1,0:0:4', 'e:1,0:6:0']) {
      const spec = planetSpecOf(id);
      const f = erosionFrame(spec);
      expect(f.radius).toBe(spec.round.radius);
      expect(f.radius / f.periods).toBeCloseTo(TILE, 6);
      expect(TILE / 4096).toBe(3);
      expect(f.metres).toBe(RANGE);
      for (const v of f.phase) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(1);
      }
      // (in single precision, as a shader sums it)
      expect(f.phase[0]).toBe(((s) => s - Math.floor(s))(Math.fround(Math.fround(spec.astra.seed) * Math.fround(0.113))));
    }
    // a body under 160 km across wears less of it, as in Astra
    const small = planetSpecOf('e:1,0:0:1');
    expect(erosionFrame({ ...small, astra: { ...small.astra, radiusKm: 90 } }).metres).toBeCloseTo(162, 9);
  });

  it('finds a chart point on the sphere where the worker’s own chart puts it', () => {
    const spec = planetSpecOf('e:1,0:0:1');
    const f = erosionFrame(spec);
    const chart = chartOf(spec.round.at, spec.round.radius);
    for (const [x, z] of [[0, 0], [1e-3, 0], [12, -7], [-830, 2400], [41000, -3900], [-90000, 64000]]) {
      const { dir } = placeOn(f, x, z);
      const want = chart.toDir(x, z);
      for (let i = 0; i < 3; i++) expect(dir[i]).toBeCloseTo(want[i], 9);
    }
  });

  it('moves smoothly: a metre on the ground is a metre’s worth of the tile, with the bends’ small stretch', () => {
    const spec = planetSpecOf('e:1,0:0:4');
    const f = erosionFrame(spec);
    for (const [x, z] of [[0, 0], [3000, 900], [-12000, 7000]]) {
      const a = placeOn(f, x, z).p, b = placeOn(f, x + 1, z).p;
      const step = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * TILE;
      // (the bends stretch or squeeze it by under a half: 0.13 × 1.73 × (1 + 0.48 × 2.11) and 0.041 × 3.41 …)
      expect(step).toBeGreaterThan(0.45);
      expect(step).toBeLessThan(1.75);
    }
  });

  it('reads the height through a filter with no crease, on three planes, and leans the light by it', () => {
    expect(erosionFunctions).toContain('#ifdef AS_ERODED');
    expect(erosionFunctions).toContain('vec3 asReliefTap(vec2 uv, float lod)');
    // (Astra's turn and bends, to the digit: its erosion.js)
    expect(erosionFunctions).toContain('q.xz = mat2(.8, .6, -.6, .8) * q.xz;');
    expect(erosionFunctions).toContain('q.yz = mat2(.96, .28, -.28, .96) * q.yz;');
    expect(erosionFunctions).toContain('vec3 bend = sin(1.73 * p.zxy + .48 * sin(p.yzx * 2.11));');
    expect(erosionFunctions).toContain('p += .13 * bend + .041 * sin(3.41 * p.yzx + .7 * bend.zxy);');
    expect(erosionPatch).toContain('smoothstep(220., 870., distanceM)');
    expect(erosionPatch).toContain('vec3 asWorn = vec3(0.);');
  });

});
