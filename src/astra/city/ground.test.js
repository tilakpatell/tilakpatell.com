import { describe, expect, it } from 'vitest';
import { cityAt } from './city.js';
import { LAWS, gridOf } from './districts.js';
import { cityFarGLSL } from './far.js';
import { PLATE_SLOPE, districtOf } from './ground.js';

const g = gridOf({ extent: 'planet', seed: 7, age: 0.7, rise: 1 }, 6120);
let s = 3;
const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
const directions = Array.from({ length: 3000 }, () => { const z = 2 * r() - 1, a = 2 * Math.PI * r(), q = Math.sqrt(1 - z * z); return [q * Math.cos(a), z, q * Math.sin(a)]; });

describe('the district under a place, for the ground a city stands on', () => {
  it('names a slope limit for every kind, flattest for towers and sheds', () => {
    for (const kind of Object.keys(LAWS)) { expect(PLATE_SLOPE[kind]).toBeGreaterThanOrEqual(0); expect(PLATE_SLOPE[kind]).toBeLessThanOrEqual(1); }
    expect(PLATE_SLOPE.port).toBeLessThan(PLATE_SLOPE.mid); expect(PLATE_SLOPE.core).toBeLessThan(PLATE_SLOPE.old);
  });
  it('agrees with the city function: its kind, built or not, a hub’s basin or a trench', () => {
    let trenches = 0;
    for (const d of directions) {
      const o = districtOf(d, g), c = cityAt(d, g);
      expect(Number.isInteger(o.id) && o.id >= 0).toBe(true);
      expect(Math.hypot(...o.centre)).toBeCloseTo(1, 9);
      expect(o.built).toBe(LAWS[o.kind].built ? 1 : 0);
      expect(o.on).toBe(c.kind === 'hub' ? 'hub' : c.kind === 'trench' ? 'trench' : null);
      if (o.on === 'trench') { trenches++; expect(o.depth).toBeGreaterThanOrEqual(150); expect(o.depth).toBeLessThanOrEqual(500); } else expect(o.depth).toBe(0);
      expect(districtOf(d, g)).toEqual(o);
    }
    expect(trenches).toBeGreaterThan(0);
  });
  it('has a GLSL twin of the same shape', () => {
    expect(cityFarGLSL()).toContain('CfGround cfDistrictOf(vec3 d)');
  });
});
