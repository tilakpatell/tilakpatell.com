import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { AGAIN, createStreetEnv, hourGap, reflectAt } from './env';
import { skyAt } from './light';

const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

describe('what the street gives the iron to reflect', () => {
  it('is light, never below black or past reason, at every hour, snow or none', () => {
    for (let h = 0; h < 24; h += 0.5)
      for (const snow of [0, 0.5, 1]) {
        const r = reflectAt(skyAt(h, { snow }), { snow });
        for (const c of [...r.ground, ...r.fronts, ...r.windows]) {
          expect(Number.isFinite(c)).toBe(true);
          expect(c).toBeGreaterThanOrEqual(0);
          expect(c).toBeLessThan(4);
        }
      }
  });
  it('is brighter at noon than at midnight, and the snow brightens the ground', () => {
    const noon = reflectAt(skyAt(13), { snow: 0 });
    const night = reflectAt(skyAt(0), { snow: 0 });
    expect(luma(noon.ground)).toBeGreaterThan(luma(night.ground) * 3);
    expect(luma(noon.fronts)).toBeGreaterThan(luma(night.fronts) * 3);
    const snowy = reflectAt(skyAt(13, { snow: 1 }), { snow: 1 });
    expect(luma(snowy.ground)).toBeGreaterThan(luma(noon.ground) * 2);
  });
  it('has the shops’ windows lit warm at night and hardly by day, brighter than the street round them after dark', () => {
    const night = reflectAt(skyAt(22));
    const noon = reflectAt(skyAt(13));
    expect(night.windows[0]).toBeGreaterThan(night.windows[2] * 4);
    expect(luma(night.windows)).toBeGreaterThan(luma(noon.windows) * 4);
    expect(luma(night.windows)).toBeGreaterThan(luma(night.fronts) * 4);
    expect(luma(night.windows)).toBeGreaterThan(luma(night.ground));
  });
});

describe('hourGap', () => {
  it('goes round the clock, either way', () => {
    expect(hourGap(23.9, 0.1)).toBeCloseTo(0.2);
    expect(hourGap(0.1, 23.9)).toBeCloseTo(0.2);
    expect(hourGap(6, 18)).toBeCloseTo(12);
    expect(hourGap(21, 21)).toBe(0);
    for (let a = 0; a < 24; a += 1.7) for (let b = 0; b < 24; b += 2.3) expect(hourGap(a, b)).toBeLessThanOrEqual(12);
  });
});

describe('createStreetEnv', () => {
  const fake = () => {
    const made = [];
    class PMREM {
      constructor() {
        made.push(this);
      }
      fromScene() {
        this.rt = { texture: new THREE.Texture(), dispose: vi.fn() };
        return this.rt;
      }
      dispose() {}
    }
    return { PMREM, made };
  };
  const sky = () => new THREE.Mesh(new THREE.SphereGeometry(1700, 8, 6), new THREE.MeshBasicMaterial());

  it('bakes the street once the light has moved, the iron wearing each and the last let go', () => {
    const { PMREM, made } = fake();
    const env = createStreetEnv({ renderer: {}, sky: sky(), PMREM });
    const iron = new THREE.MeshStandardMaterial({ metalness: 0.6 });
    // (worn before the first bake: it takes it as it comes)
    expect(env.wear([iron])).toBe(0);
    expect(env.bake(skyAt(21), { snow: 0 })).toBe(true);
    expect(iron.envMap).toBe(env.texture);
    // (a relight for a notice, the light as it was: nothing baked)
    expect(env.bake(skyAt(21 + AGAIN.hour / 2), { snow: AGAIN.snow / 2 })).toBe(false);
    expect(made).toHaveLength(1);
    const first = made[0].rt;
    expect(env.bake(skyAt(21 + AGAIN.hour), { snow: 0 })).toBe(true);
    expect(iron.envMap).toBe(made[1].rt.texture);
    expect(first.dispose).toHaveBeenCalledTimes(1);
    expect(env.bake(skyAt(21 + AGAIN.hour), { snow: AGAIN.snow })).toBe(true);
    env.dispose();
    expect(iron.envMap).toBeNull();
    expect(made[2].rt.dispose).toHaveBeenCalledTimes(1);
    expect(env.texture).toBeNull();
  });
  it('bakes nothing without a renderer, and the iron wears nothing', () => {
    const env = createStreetEnv({ renderer: null, sky: sky() });
    const iron = new THREE.MeshStandardMaterial({ metalness: 0.6 });
    expect(env.bake(skyAt(21))).toBe(false);
    expect(env.wear([iron])).toBe(0);
    expect(iron.envMap).toBeNull();
    env.dispose();
  });
});
