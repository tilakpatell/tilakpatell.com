import { resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { planetSpecOf } from './planets';
import { DEPTH, LEAST, REACH, deepFor, parallaxFunctions } from './astraParallax';
import { scanFor } from './astraSurface';
import { surfacePatch } from './astraStone';

const planet = planetSpecOf('e:1,0:6:0');

describe('the ground’s relief per pixel', () => {
  it('gives every level the relief, with the scan’s height at the scan’s own size', () => {
    for (const [tier, touch, tag] of [['ultra', false, ''], ['high', false, ''], ['mid', false, '-md'], ['low', false, '-sm'], ['high', true, '-md']]) {
      const scans = scanFor(planet, tier, touch);
      expect(deepFor(planet, tier, scans)).toEqual({ height: 'forestheight' + tag, ...DEPTH.forest, ...REACH[tier] });
      expect(deepFor({ ...planet, type: 'desert' }, tier, scanFor({ ...planet, type: 'desert' }, tier, touch)).height).toBe('strataheight' + tag);
      expect(deepFor({ ...planet, type: 'lava' }, tier, scanFor({ ...planet, type: 'lava' }, tier, touch)).height).toBeNull();
    }
    expect(deepFor(planet, 'high', null)).toBeNull();
    expect(deepFor({ ...planet, soft: true }, 'high', ['strata', 'stratanormal'])).toBeNull();
    expect(deepFor(planetSpecOf('hoth'), 'high', ['strata', 'stratanormal'])).toBeNull();
  });

  it('searches further and finer on the stronger levels, and never drops a step to nothing', () => {
    const order = ['low', 'mid', 'high', 'ultra'];
    for (let i = 1; i < order.length; i++) {
      for (const key of ['range', 'steps', 'shade']) expect(REACH[order[i]][key], key).toBeGreaterThan(REACH[order[i - 1]][key]);
    }
    expect(REACH.low.steps).toBeGreaterThanOrEqual(4);
    expect(REACH.low.shade).toBeGreaterThanOrEqual(3);
  });

  it('keeps the relief shallow: a hand’s width at most, so feet and landing gear still meet the mesh', () => {
    for (const { share, most } of Object.values(DEPTH)) {
      expect(share).toBeGreaterThan(0);
      expect(share).toBeLessThan(0.06);
      expect(most).toBeLessThanOrEqual(0.2);
    }
    // the rock at life size (a 3 m scan) is 15 cm deep, the forest floor (2 m) 4 cm
    expect(DEPTH.rock.share * 3).toBeCloseTo(0.149, 3);
    expect(DEPTH.forest.share * 2).toBeCloseTo(0.041, 3);
    // a grazing ray runs 1 / LEAST of the depth along the ground and no further: under a metre at the deepest
    expect(Math.max(...Object.values(DEPTH).map((d) => d.most)) / LEAST).toBeLessThan(1);
    expect(surfacePatch).toContain(`float nv = max(${String(LEAST).slice(1)}, dot(worldN, toEye));`);
    expect(surfacePatch).toContain('deep = min(asDeep.x, asDeep.y*scale) * scan * (1.-smoothstep(.5*asDeep.z, asDeep.z, distanceM));');
  });

  it('ships each height a level can ask for, one size with its scan', async () => {
    const sizes = { '': 4096, '-md': 1024, '-sm': 512 };
    for (const name of ['strataheight', 'forestheight']) {
      for (const [tag, size] of Object.entries(sizes)) {
        const meta = await sharp(resolve('public/astra', name + tag + '.webp')).metadata();
        expect([name + tag, meta.width, meta.height]).toEqual([name + tag, size, size]);
      }
    }
  });

  it('steps down from the top, places the crossing by the last two gaps, and shades from the point seen', () => {
    expect(parallaxFunctions).toContain('#ifdef AS_DEEP');
    expect(parallaxFunctions).toContain('vec2 run = -lean * deep;');
    expect(parallaxFunctions).toContain('hit = mix(before, t, gapBefore / (gapBefore - gap));');
    expect(parallaxFunctions).toContain('float up = here + (1. - here) * s;');
    expect(parallaxFunctions).toContain('lit = 1. - clamp(shade * 9., 0., 1.);');
  });
});
