import { describe, expect, it } from 'vitest';
import { GROUND_AO, HOSTED_SHADE, hostedShadeOn, METER, albedoOf, bounceOf, envShare, exposureFor, faceLight, linearOf, lumaOf, shadowPlan, SKY, skyOf, zenithMean, zenithWeights, ADAPT, adaptOf, easeTo, develops, FRAME_METER, frameExposure } from './lightRules';
import { BUDGETS } from '../../../lib/device';
import { CASCADE, PENUMBRA, TAPS } from './sunShadowRules';
import { planetSpecOf } from './planets';

describe('the meter', () => {
  it('reads a palette’s albedo in linear light', () => {
    expect(linearOf('#ffffff')).toEqual([1, 1, 1]);
    expect(lumaOf(linearOf('#808080'))).toBeCloseTo(0.2159, 3);
    expect(albedoOf({ low: '#000000', high: '#ffffff' })).toBeCloseTo(0.5, 6);
    expect(albedoOf({})).toBe(0.5);
  });
  it('lights a face turned toward the sun, and none of the sun under the horizon', () => {
    expect(faceLight({ sun: 3, sunEl: 1.4, sky: 0 })).toBeCloseTo(3 / Math.PI, 6);
    expect(faceLight({ sun: 3, sunEl: -0.1, sky: 1 })).toBeCloseTo(1 / Math.PI, 6);
    expect(faceLight({ sun: 3, sunEl: 0.2, sky: 0 })).toBeCloseTo((3 * Math.sin(0.2 + METER.tilt)) / Math.PI, 6);
  });
  it('lowers the exposure for bright ground to hold it at the key, and never raises it', () => {
    const e = exposureFor({ base: 1.4, albedo: 0.85, light: 1.2 });
    expect(e).toBeLessThan(1.4);
    expect(e * 0.85 * 1.2).toBeCloseTo(METER.key, 6);
    expect(exposureFor({ base: 1.4, albedo: 0.05, light: 1.2 })).toBe(1.4);
    expect(exposureFor({ base: 1.4, albedo: 0, light: 1.2 })).toBe(1.4);
    // brighter ground, never a brighter exposure
    let last = Infinity;
    for (let a = 0.05; a <= 1; a += 0.05) {
      const x = exposureFor({ base: 1.4, albedo: a, light: 1 });
      expect(x).toBeLessThanOrEqual(last);
      last = x;
    }
  });
  it('meters Hoth’s snow down and leaves Mustafar’s rock as it was', () => {
    const at = (id) => {
      const s = planetSpecOf(id);
      return exposureFor({ base: 1.4, albedo: albedoOf(s.ground?.palette ?? s.palette), light: faceLight({ sun: 2.2, sunEl: s.suns[0].el, sky: 1.7 * 0.66 }) });
    };
    expect(at('hoth')).toBeLessThan(1.2);
    expect(at('mustafar')).toBe(1.4);
  });
});

describe('the sun’s shadow', () => {
  it('is on every level and by touch: the row’s map size for each of two squares, reaching as far and as soft at the edge on each; a weaker chip gets coarser texels and fewer samples', () => {
    const plans = ['ultra', 'high', 'mid', 'low'].map((t) => shadowPlan(BUDGETS[t]));
    expect(plans.map((p) => p.size)).toEqual([4096, 2048, 1024, 512]);
    expect(plans.map((p) => p.taps)).toEqual([4096, 2048, 1024, 512].map((s) => TAPS[s]));
    for (const p of plans) expect(p).toMatchObject({ penumbra: PENUMBRA, split: CASCADE.split, far: CASCADE.far });
    // (a ten-metre hull with the sun 8° up throws its shadow 71 m: every level's reach holds it)
    expect(CASCADE.far).toBeGreaterThanOrEqual(10 / Math.tan((8 * Math.PI) / 180));
    // (a touch screen takes its level's: the row is the device's)
    expect(shadowPlan(BUDGETS.mid, { coarse: true })).toEqual(shadowPlan(BUDGETS.mid));
    // (a row with its shadows turned off, the visitor's choice, or none: none)
    expect(shadowPlan({ ...BUDGETS.high, shadows: false })).toBe(null);
    expect(shadowPlan(null)).toBe(null);
    // (a software renderer: none, the processor's floor under Low)
    expect(shadowPlan(BUDGETS.low, { why: ['software'] })).toBe(null);
    expect(shadowPlan(BUDGETS.low, { why: ['memory'] })).toMatchObject({ size: 512 });
  });
  it('sheds the map when frames run past the level’s own beat, not High’s', () => {
    const [low, mid, high] = ['low', 'mid', 'high'].map((t) => shadowPlan(BUDGETS[t]));
    expect(low.slow).toBeGreaterThan(mid.slow);
    expect(mid.slow).toBeGreaterThan(high.slow);
    for (const p of [low, mid, high]) expect(p.room).toBeLessThan(p.slow);
    expect(high).toMatchObject({ slow: 20, room: 15 });
  });
  it('bakes the sky on every level, smaller and less often lower down, whatever the shadows', () => {
    const order = ['low', 'mid', 'high', 'ultra'].map((t) => SKY[t]);
    for (const p of order) {
      expect(p.size).toBeGreaterThanOrEqual(64);
      expect(p.minMs).toBeGreaterThan(0);
    }
    for (let i = 1; i < order.length; i++) {
      expect(order[i].size).toBeGreaterThanOrEqual(order[i - 1].size);
      expect(order[i].minMs).toBeLessThanOrEqual(order[i - 1].minMs);
    }
  });
  it('keeps the sky on a software renderer at Low, baked small and seldom, and every chip’s level as it is', () => {
    for (const tier of ['low', 'mid', 'high', 'ultra']) expect(skyOf(tier)).toEqual(SKY[tier]);
    expect(skyOf('low', ['software'])).toEqual(SKY.software);
    // (a level the visitor pinned on a software renderer keeps its own row, as its samples do)
    expect(skyOf('high', ['software'])).toEqual(SKY.high);
    expect(SKY.software.size).toBeLessThan(SKY.low.size);
    expect(SKY.software.minMs).toBeGreaterThan(SKY.low.minMs);
    expect(Number.isFinite(SKY.software.minMs)).toBe(true);
    expect(skyOf('nonsense')).toEqual(SKY.low);
  });
});

describe('the sky as a light', () => {
  it('weighs the zenith most, and its weights sum to one', () => {
    const w = zenithWeights(8, Math.tan((75 * Math.PI) / 180));
    expect(w.reduce((s, x) => s + x, 0)).toBeCloseTo(1, 5);
    expect(w[3 * 8 + 3]).toBeGreaterThan(w[0]);
  });
  it('reads a sky of one colour as that colour', () => {
    const px = new Uint8Array(4 * 4 * 4).map((_, i) => [51, 102, 204, 255][i % 4]);
    const [r, g, b] = zenithMean(px, 4, 2);
    expect([r, g, b].map((v) => Math.round(v * 255))).toEqual([51, 102, 204]);
  });
  it('gives an up face what the sky light gave it', () => {
    // the sky light's 1.7 of a 0.6 sky: 0.6 × 1.7 / π on a face turned up, from a sky of 0.25
    const { gain, rest } = envShare({ hemiUp: 0.6 * 1.7, skyUp: 0.25 });
    expect(gain * 0.25).toBeCloseTo((0.6 * 1.7) / Math.PI, 6);
    expect(rest).toBe(0);
    expect(envShare({ hemiUp: 1, skyUp: 0 })).toEqual({ gain: 0, rest: 1 });
  });
  it('leaves a dark dome to the sky light, giving what it can and no more', () => {
    // (Mustafar's: a sky light far brighter than its near-black dome)
    const hemiUp = 1.2, skyUp = 0.01;
    const { gain, rest } = envShare({ hemiUp, skyUp });
    expect(gain).toBe(2);
    // the two together still give an up face what the sky light alone gave it
    expect(gain * skyUp + (rest * hemiUp) / Math.PI).toBeCloseTo(hemiUp / Math.PI, 9);
  });
});

describe('the exposure as the day turns', () => {
  it('opens as the light falls, part of the way, within its bound', () => {
    expect(adaptOf({ noon: 2, now: 2 })).toBe(1);
    // (brighter than noon: never under the meter's own)
    expect(adaptOf({ noon: 2, now: 3 })).toBe(1);
    expect(adaptOf({ noon: 2, now: 1.5 })).toBeCloseTo((2 / 1.5) ** ADAPT.gamma, 12);
    expect(adaptOf({ noon: 2, now: 0.01 })).toBe(ADAPT.most);
    // never less for less light; dusk still dimmer than day once exposed
    let last = 1;
    for (let now = 2; now > 0.02; now *= 0.9) {
      const k = adaptOf({ noon: 2, now });
      expect(k).toBeGreaterThanOrEqual(last);
      expect(k * now).toBeLessThanOrEqual(2 + 1e-12);
      last = k;
    }
    expect(adaptOf({ noon: 0, now: 1 })).toBe(1);
    expect(adaptOf({ noon: 1, now: 0 })).toBe(1);
  });
  it('comes round as an eye does: toward the target, never past it, the same at any frame rate', () => {
    expect(easeTo(1, 2, 0)).toBe(1);
    const one = easeTo(1, 2, 0.5);
    expect(one).toBeGreaterThan(1);
    expect(one).toBeLessThan(2);
    let a = 1;
    for (let i = 0; i < 30; i++) a = easeTo(a, 2, 1 / 60);
    expect(a).toBeCloseTo(one, 9);
    expect(easeTo(1, 2, 1e3)).toBeCloseTo(2, 9);
  });
});

describe('develops', () => {
  it('develops the frame wherever there is a chain and a graphics chip, on every level', () => {
    expect(develops({ chain: true, why: [] })).toBe(true);
    expect(develops({ chain: true, why: ['memory', 'cores'] })).toBe(true);
  });
  it('draws straight to the canvas on a software renderer, or with no chain', () => {
    expect(develops({ chain: true, why: ['software'] })).toBe(false);
    expect(develops({ chain: false, why: [] })).toBe(false);
    expect(develops({ chain: true })).toBe(true);
  });
});

describe('the frame meter', () => {
  const settle = { last: 1, dt: 100 };
  const at = (stops) => frameExposure({ light: Math.log2(FRAME_METER.key) + stops, base: 0.8, ...settle });
  it('keeps the prediction where the frame measures a day’s light', () => {
    expect(at(0)).toBeCloseTo(0.8, 6);
  });
  it('follows a share of the stops a frame stands from a day’s, darker opening and brighter closing, within its bounds', () => {
    expect(at(-1)).toBeCloseTo(0.8 * 2 ** (1 * FRAME_METER.followUp), 6);
    expect(at(2)).toBeCloseTo(0.8 * 2 ** (-2 * FRAME_METER.followDown), 6);
    expect(at(-40)).toBeCloseTo(0.8 * 2 ** FRAME_METER.up, 6);
    expect(at(40)).toBeCloseTo(0.8 * 2 ** -FRAME_METER.down, 6);
    // (a dark world stays darker than day: only a share is followed, and it lifts at most half a
    // stop, less than a bright frame is lowered: Mustafar's rock opened a stop read as sandstone)
    expect(FRAME_METER.followUp).toBeLessThan(1);
    expect(FRAME_METER.up).toBeLessThanOrEqual(0.5);
    expect(FRAME_METER.up).toBeLessThan(FRAME_METER.down);
  });
  it('eases in stops, as the film’s meter does', () => {
    const e = frameExposure({ light: -40, base: 0.8, last: 0.8, dt: 0.1 });
    expect(e).toBeCloseTo(0.8 * 2 ** (FRAME_METER.rise * 0.1), 6);
  });
});

describe('bounceOf: the ground as the sky light\'s lower half', () => {
  it('sends back its own colour under the sun and the sky, by Lambert', () => {
    const b = bounceOf({ albedo: [0.8, 0.8, 0.8], sun: [3, 3, 3], sunSin: 0.5, sky: [1, 1, 1] });
    for (const c of b) expect(c).toBeCloseTo((0.8 * (3 * 0.5 + 1)) / Math.PI, 6);
  });
  it('is brighter off sunlit snow than off dark rock, under the same light', () => {
    const light = { sun: [3, 3, 3], sunSin: 0.3, sky: [0.6, 0.7, 1] };
    const snow = bounceOf({ albedo: [0.85, 0.88, 0.9], ...light });
    const rock = bounceOf({ albedo: [0.12, 0.11, 0.1], ...light });
    snow.forEach((c, i) => expect(c).toBeGreaterThan(5 * rock[i]));
  });
  it('takes no sun from under the horizon, and keeps the ground\'s hue', () => {
    const night = bounceOf({ albedo: [0.9, 0.5, 0.2], sun: [5, 5, 5], sunSin: -0.2, sky: [0.1, 0.1, 0.1] });
    expect(night[0] / night[2]).toBeCloseTo(0.9 / 0.2, 6);
    expect(night[0]).toBeCloseTo((0.9 * 0.1) / Math.PI, 6);
  });
});

describe('GROUND_AO: the ground\'s contact shade', () => {
  it('reaches past a rock and a ship\'s skids, and stays a contact shade, not a valley\'s', () => {
    expect(GROUND_AO.radius).toBeGreaterThanOrEqual(1);
    expect(GROUND_AO.radius).toBeLessThanOrEqual(3);
    expect(GROUND_AO.intensity).toBeGreaterThan(0.5);
    expect(GROUND_AO.intensity).toBeLessThanOrEqual(1);
  });
});

describe('the sun\'s shadow on a hosted planet\'s ground', () => {
  it('is off until its pictures are judged, and on by ?hostedShade on the dev server alone', () => {
    expect(HOSTED_SHADE).toBe(false);
    expect(hostedShadeOn()).toBe(false);
    expect(hostedShadeOn({ dev: true, search: '?develop&hostedShade' })).toBe(true);
    expect(hostedShadeOn({ dev: false, search: '?hostedShade' })).toBe(false);
    expect(hostedShadeOn({ dev: true, search: '?hostedShadeX' })).toBe(false);
  });
});
