import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BUDGETS } from '../device';
import { ASTRA, GREY, exposureOf, film } from './filmTone';
import { EXPOSURE, KOSCHMIEDER, MEASURE, SUN, airMass, airSigma, airThrough, envSize, groundLight, KEY_OFFSET, keyLevel, keyOffsets, measureDir, shadowPlan, skyLight, skyMeasure, snapTo, sunThrough, texelOf } from './pictureRules';

describe('one exposure', () => {
  it('is the universe map’s key, so the map and every world hold the same one', () => {
    const src = readFileSync(new URL('../../components/universe/lighting.js', import.meta.url), 'utf8');
    expect(Number(/export const KEY = ([\d.]+)/.exec(src)[1])).toBe(SUN);
  });
  it('is Astra’s, on the unit where a white face square to the full sun is 1', () => {
    expect(EXPOSURE).toBe(exposureOf(SUN));
    expect((SUN / Math.PI) * EXPOSURE).toBeCloseTo(ASTRA.exposure, 12);
  });
  it('keeps white paper in the sun under the film’s white, and a grey card near the middle', () => {
    const paper = film(((0.9 * SUN) / Math.PI) * EXPOSURE);
    expect(paper).toBeGreaterThan(0.65);
    expect(paper).toBeLessThan(0.85);
    const card = film(((GREY * SUN) / Math.PI) * EXPOSURE);
    expect(card).toBeGreaterThan(GREY);
    expect(card).toBeLessThan(0.3);
  });
});

describe('one sun', () => {
  it('crosses one air overhead and far more at the horizon', () => {
    expect(airMass(1)).toBeCloseTo(1, 3);
    expect(airMass(0.5)).toBeCloseTo(2, 1);
    expect(airMass(0)).toBeGreaterThan(30);
  });
  it('is whole overhead, never more, less the lower it stands, none under the horizon', () => {
    expect(sunThrough(1)).toBeCloseTo(1, 3);
    let last = 1.0001;
    for (let s = 1; s > 0; s -= 0.05) {
      const t = sunThrough(s);
      expect(t).toBeLessThanOrEqual(last);
      expect(t).toBeGreaterThan(0);
      last = t;
    }
    expect(sunThrough(0)).toBe(0);
    expect(sunThrough(-0.3)).toBe(0);
    expect(sunThrough(0.01)).toBeLessThan(0.01);
  });
  it('gives the key its level: SUN overhead in clear air, less under cloud', () => {
    expect(keyLevel({ sinEl: 1 })).toBeCloseTo(SUN, 2);
    expect(keyLevel({ sinEl: 1, cover: 0.75 })).toBeCloseTo(SUN / 4, 2);
    expect(keyLevel({ sinEl: 1, cover: 2 })).toBe(0);
    expect(keyLevel({ sinEl: -1 })).toBe(0);
  });
  it('in space crosses no air: the full sun from any side, less what hides it', () => {
    for (const sinEl of [1, 0.1, 0, -1]) expect(keyLevel({ sinEl, space: true })).toBe(SUN);
    expect(keyLevel({ sinEl: -0.5, cover: 0.25, space: true })).toBeCloseTo(SUN * 0.75, 12);
  });
});

describe('one sky', () => {
  it('is the light that photographs as the picture drawn', () => {
    for (const c of [0.02, 0.18, 0.5, 0.9]) expect(film(skyLight(c) * EXPOSURE)).toBeCloseTo(c, 6);
    expect(skyLight(0)).toBe(0);
    expect(skyLight(0.6)).toBeGreaterThan(skyLight(0.3));
    expect(Number.isFinite(skyLight(4))).toBe(true);
  });
  it('sends back from the ground what it takes, by its albedo', () => {
    expect(groundLight({ albedo: 0.2, key: Math.PI, sinEl: 1, skyUp: 0 })).toBeCloseTo(0.2);
    expect(groundLight({ albedo: 0.2, key: 0, sinEl: 1, skyUp: 0.5 })).toBeCloseTo(0.1);
    expect(groundLight({ albedo: 0.2, key: 3, sinEl: -0.2, skyUp: 0 })).toBe(0);
    expect(groundLight({ albedo: 1, key: 2, sinEl: 0.5, skyUp: 0.3 })).toBeLessThanOrEqual(2 / Math.PI + 0.3);
  });
});

describe('one air', () => {
  it('leaves two parts in a hundred of a dark thing at the visibility', () => {
    expect(airThrough(10000, airSigma(10000))).toBeCloseTo(Math.exp(-KOSCHMIEDER), 9);
    expect(airThrough(10000, airSigma(10000))).toBeCloseTo(0.02, 3);
  });
  it('takes nothing at no distance, more the further, and nothing at all in no air', () => {
    const s = airSigma(2000);
    expect(airThrough(0, s)).toBe(1);
    expect(airThrough(500, s)).toBeGreaterThan(airThrough(1500, s));
    expect(airSigma(Infinity)).toBe(0);
    expect(airSigma(0)).toBe(0);
    expect(airThrough(1e6, 0)).toBe(1);
  });
});

describe('the same picture on a weaker chip', () => {
  it('draws the device row’s shadow map over a smaller square, its texel near High’s', () => {
    const high = shadowPlan('high');
    expect(high).toEqual({ size: 2048, span: 120, texel: texelOf(120, 2048) });
    for (const tier of ['ultra', 'high', 'mid', 'low']) {
      const p = shadowPlan(tier);
      // (one table for the size: the visitor's video setting and the picture agree)
      expect(p.size).toBe(BUDGETS[tier].shadowMap);
      expect(p.size).toBeGreaterThanOrEqual(512);
      expect(p.texel).toBeLessThanOrEqual(high.texel * 1.5);
    }
    expect(shadowPlan('low')).toEqual({ size: 512, span: 40, texel: texelOf(40, 512) });
    expect(shadowPlan('nonsense')).toEqual(high);
    expect(shadowPlan('high', 40).span).toBe(40);
    expect(shadowPlan('low', 1e6).span).toBe(160);
  });
  it('bakes a smaller sky', () => {
    expect([envSize('ultra'), envSize('high'), envSize('mid'), envSize('low')]).toEqual([256, 128, 64, 32]);
    expect(envSize()).toBe(128);
  });
  it('holds the shadow square on whole texels', () => {
    expect(snapTo(1.26, 0.5)).toBe(1.5);
    expect(snapTo(-0.2, 0.5)).toBe(-0);
  });
});

describe('the sky measured', () => {
  it('looks round the horizon and up to the zenith', () => {
    expect(measureDir(0, 0)).toEqual([1, 0, 0]);
    expect(measureDir(0.25, 0)[2]).toBeCloseTo(1);
    expect(measureDir(0.3, 1)[1]).toBeCloseTo(1);
  });
  const paint = (fn) => {
    const { width, height } = MEASURE;
    const px = new Float32Array(width * height * 4);
    for (let j = 0; j < height; j++)
      for (let i = 0; i < width; i++) {
        const c = fn(measureDir((i + 0.5) / width, (j + 0.5) / height));
        px.set([c[0], c[1], c[2], 1], (j * width + i) * 4);
      }
    return px;
  };
  it('reads a sky of one colour as that colour', () => {
    const m = skyMeasure(paint(() => [0.2, 0.4, 0.8]), MEASURE, [1, 0.3, 0]);
    for (const c of [m.up, m.horizon, m.sunSide]) {
      expect(c[0]).toBeCloseTo(0.2, 5);
      expect(c[1]).toBeCloseTo(0.4, 5);
      expect(c[2]).toBeCloseTo(0.8, 5);
    }
  });
  it('weighs the high sky for a level face, and the sun’s side of the horizon toward the sun', () => {
    const m = skyMeasure(paint((d) => (d[1] > 0.7 ? [1, 1, 1] : d[0] > 0 ? [0.5, 0, 0] : [0, 0, 0.5])), MEASURE, [1, 0.2, 0]);
    // (the cap over sin 0.7 is half a level face's light: 1 − 0.7²)
    expect(m.up[1]).toBeCloseTo(0.51, 1);
    expect(m.horizon[0]).toBeCloseTo(m.horizon[2], 5);
    expect(m.sunSide[0]).toBeGreaterThan(m.sunSide[2] * 5);
  });
  it('has no sun’s side without a sun, or with one overhead: the horizon’s own mean', () => {
    const px = paint((d) => [d[0] > 0 ? 0.3 : 0.1, 0.3, 0.3]);
    expect(skyMeasure(px).sunSide).toEqual(skyMeasure(px).horizon);
    expect(skyMeasure(px, MEASURE, [0, 1, 0]).sunSide).toEqual(skyMeasure(px).horizon);
  });
});

describe('the key’s shadow held off its surfaces in texels, at any scale', () => {
  it('offsets along the normal by half a texel of its square, and down the ray by three, as depth', () => {
    const plan = shadowPlan('high');
    const o = keyOffsets(plan, 1, 1001);
    expect(o.normalBias).toBeCloseTo(KEY_OFFSET.normal * plan.texel, 12);
    expect(-o.bias * 1000).toBeCloseTo(KEY_OFFSET.depth * plan.texel, 12);
  });

  it('is the same share of a texel for a world and for a ship 0.26 long', () => {
    const world = shadowPlan('high');
    const ship = shadowPlan('high', 0.34);
    expect(keyOffsets(ship, 1, 801).normalBias / ship.texel).toBeCloseTo(keyOffsets(world, 1, 801).normalBias / world.texel, 12);
    // (a ship's offsets are a ship's: under a millimetre, where a world's are centimetres)
    expect(keyOffsets(ship, 1, 801).normalBias).toBeLessThan(1e-3);
  });

  it('takes a scene’s own offsets in the same texels, the rest the picture’s', () => {
    const plan = shadowPlan('low', 0.34);
    const own = keyOffsets(plan, 1, 801, { normal: 1.5 });
    expect(own.normalBias).toBeCloseTo(1.5 * plan.texel, 12);
    expect(own.bias).toBeCloseTo(keyOffsets(plan, 1, 801).bias, 15);
  });

  it('keeps a world’s depth offset as its sun goes down, where a fixed share of the depth grew with it', () => {
    const plan = shadowPlan('high');
    const world = (far) => -keyOffsets(plan, 1, far).bias * (far - 1);
    expect(world(3800)).toBeCloseTo(world(1000), 12);
  });
});

