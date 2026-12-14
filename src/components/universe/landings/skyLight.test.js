import { describe, expect, it } from 'vitest';
import { SKY_LIGHT, bounceOf, skyChanged, skyLevel, skyState } from './skyLight';

// a day sky's colours (landings/sky.js's defaults, linear) and a sand's
const SKY = { zenith: [0.045, 0.212, 0.672], horizon: [0.672, 0.791, 0.888], sun: [1, 0.922, 0.76] };
const SAND = [0.5, 0.36, 0.2];
const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const UP = [0, 1, 0];
const NOON = [0, 1, 0];
const state = (over = {}) => skyState({ colours: SKY, up: UP, sun: NOON, ...over }, SAND);

describe('how strongly the sky lights what stands under it', () => {
  it('is a share of the key: a brighter sun, a brighter sky', () => {
    const a = skyLevel(SKY, 2);
    const b = skyLevel(SKY, 3);
    expect(b / a).toBeCloseTo(1.5, 6);
  });
  it('gives the dome’s light on a flat thing SKY_LIGHT.share of the sun’s', () => {
    const key = 2.35;
    const dome = [0, 1, 2].map((i) => (SKY.zenith[i] + SKY.horizon[i]) / 2);
    // (a uniform dome of radiance L lights a matte thing as a key of π·L does)
    expect((skyLevel(SKY, key) * luma(dome) * Math.PI) / key).toBeCloseTo(SKY_LIGHT.share, 6);
  });
  it('is no dimmer for a dark sky than its floor, nor brighter for a pale one than its ceiling', () => {
    expect(skyLevel({ zenith: [1e-6, 1e-6, 1e-6], horizon: [1e-6, 1e-6, 1e-6] }, 2.35)).toBe(SKY_LIGHT.ceil);
    expect(skyLevel({ zenith: [40, 40, 40], horizon: [40, 40, 40] }, 2.35)).toBe(SKY_LIGHT.floor);
    expect(skyLevel(SKY, 0)).toBe(SKY_LIGHT.floor);
  });
  it('fades with the day', () => {
    expect(skyLevel(SKY, 2.35, 0.5)).toBeCloseTo(skyLevel(SKY, 2.35) / 2, 6);
    expect(skyLevel(SKY, 2.35, 0)).toBe(0);
  });
  it('takes colours as arrays or as { r, g, b }', () => {
    const asObjects = { zenith: { r: 0.045, g: 0.212, b: 0.672 }, horizon: { r: 0.672, g: 0.791, b: 0.888 } };
    expect(skyLevel(asObjects, 2.35)).toBeCloseTo(skyLevel(SKY, 2.35), 9);
  });
});

describe('what the ground throws back up', () => {
  it('is the ground’s colour in the dome’s light when the sun is down', () => {
    const b = bounceOf(SAND, SKY, 0);
    const dome = [0, 1, 2].map((i) => (SKY.zenith[i] + SKY.horizon[i]) / 2);
    for (let i = 0; i < 3; i++) expect(b[i]).toBeCloseTo(SAND[i] * dome[i], 9);
  });
  it('is brighter the higher the sun, and never darker for it', () => {
    let last = 0;
    for (const e of [-0.5, 0, 0.2, 0.6, 1]) {
      const l = luma(bounceOf(SAND, SKY, e));
      expect(l).toBeGreaterThanOrEqual(last);
      last = l;
    }
    expect(luma(bounceOf(SAND, SKY, 1))).toBeGreaterThan(luma(bounceOf(SAND, SKY, 0)) * 2);
  });
  it('is warm under a warm sun on sand: more red than blue', () => {
    const b = bounceOf(SAND, SKY, 1);
    expect(b[0]).toBeGreaterThan(b[2]);
  });
  it('is never brighter than a white ground in the sun and the sky both', () => {
    const b = bounceOf([1, 1, 1], SKY, 1);
    const dome = luma([0, 1, 2].map((i) => (SKY.zenith[i] + SKY.horizon[i]) / 2));
    expect(luma(b)).toBeLessThanOrEqual(dome * (1 + 1 / SKY_LIGHT.share) + 1e-9);
  });
});

describe('when the sky is made again', () => {
  it('is made the first time', () => {
    expect(skyChanged(null, state())).toBe(true);
  });
  it('is not made again for the same sky', () => {
    expect(skyChanged(state(), state())).toBe(false);
  });
  it('is not made again for a step along the ground, and is for a walk round the planet', () => {
    const tilt = (a) => [Math.sin(a), Math.cos(a), 0];
    expect(skyChanged(state(), state({ up: tilt(SKY_LIGHT.turn * 0.5) }))).toBe(false);
    expect(skyChanged(state(), state({ up: tilt(SKY_LIGHT.turn * 1.5) }))).toBe(true);
  });
  it('is made again as the sun moves', () => {
    const tilt = (a) => [Math.sin(a), Math.cos(a), 0];
    expect(skyChanged(state(), state({ sun: tilt(SKY_LIGHT.turn * 1.5) }))).toBe(true);
  });
  it('is made again as a colour moves more than a step', () => {
    const warmer = { ...SKY, horizon: [SKY.horizon[0] + SKY_LIGHT.step * 2, SKY.horizon[1], SKY.horizon[2]] };
    const barely = { ...SKY, horizon: [SKY.horizon[0] + SKY_LIGHT.step * 0.4, SKY.horizon[1], SKY.horizon[2]] };
    expect(skyChanged(state(), state({ colours: warmer }))).toBe(true);
    expect(skyChanged(state(), state({ colours: barely }))).toBe(false);
  });
  it('keeps a state of its own: the sky’s vectors moving on do not move it', () => {
    const up = { x: 0, y: 1, z: 0 };
    const s = skyState({ colours: SKY, up, sun: NOON }, SAND);
    up.x = 1;
    up.y = 0;
    expect(s.up).toEqual([0, 1, 0]);
  });
});
