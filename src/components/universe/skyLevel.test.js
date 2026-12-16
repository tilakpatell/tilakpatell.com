import { describe, expect, it } from 'vitest';
import { ASTRA } from '../../lib/three/filmTone';
import { SHADE_FLOOR, plateMean, readSkyLevel, shadeFloor, skyLevelOf } from './skyLevel';

const flat = (w, h, rgb) => {
  const px = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) px.set([...rgb, 255], i * 4);
  return px;
};
const plate = (v) => ASTRA.sky.gain * v ** ASTRA.sky.power + ASTRA.sky.floor * v;

describe('the sky’s own light on a face in shade', () => {
  it('is Astra’s sky plate of the picture, a channel at a time', () => {
    const m = plateMean(flat(8, 4, [255, 128, 0]), 8, 4);
    expect(m[0]).toBeCloseTo(plate(1), 9);
    expect(m[1]).toBeCloseTo(plate(128 / 255), 9);
    expect(m[2]).toBe(0);
  });
  it('weighs a row by the sky it covers: the poles count for little', () => {
    const w = 8;
    const h = 8;
    const px = flat(w, h, [0, 0, 0]);
    for (let x = 0; x < w; x++) px.set([255, 255, 255, 255], x * 4); // (the top row alone is white)
    const top = plateMean(px, w, h)[0];
    const px2 = flat(w, h, [0, 0, 0]);
    for (let x = 0; x < w; x++) px2.set([255, 255, 255, 255], (3 * w + x) * 4); // (a row at the equator)
    expect(plateMean(px2, w, h)[0]).toBeGreaterThan(top * 3);
  });
  it('is that mean times the key’s full strength: a sky of radiance L gives a face π·L, in a unit of full / π', () => {
    const px = flat(4, 2, [200, 200, 200]);
    const level = skyLevelOf(px, 4, 2, 2.35);
    expect(level[0]).toBeCloseTo(plate(200 / 255) * 2.35, 9);
    // (a faint sky lights a shade faintly: well under the ambient light's 0.31 it stands in for)
    expect(skyLevelOf(flat(4, 2, [40, 40, 60]), 4, 2, 2.35)[1]).toBeLessThan(0.05);
  });
  it('is nothing to go by without a picture or a page', () => {
    expect(readSkyLevel(null, 2.35)).toBe(null);
    expect(readSkyLevel({ image: { width: 4, height: 2 } }, 2.35, null)).toBe(null);
  });
  it('holds a shade at the floor in open space, in the sky’s own colour', () => {
    const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    const faint = [0.0078, 0.0071, 0.0068]; // (the Milky Way's glow, sky-glow.webp's, at the key's 2.35)
    const held = shadeFloor(faint, 2.35);
    expect(luma(held)).toBeCloseTo(SHADE_FLOOR * 2.35, 9);
    expect(held[0] / held[2]).toBeCloseTo(faint[0] / faint[2], 9);
    // (a sky brighter than the floor is its own; none at all is a grey floor)
    expect(shadeFloor([0.2, 0.2, 0.2], 2.35)).toEqual([0.2, 0.2, 0.2]);
    expect(shadeFloor([0, 0, 0], 2.35)).toEqual([SHADE_FLOOR * 2.35, SHADE_FLOOR * 2.35, SHADE_FLOOR * 2.35]);
  });
  it('lifts a mid-grey hull’s shade off black and keeps it under the old fill', () => {
    const enc = (v) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
    const shade = (albedo) => enc(((albedo * SHADE_FLOOR * 2.35) / Math.PI) * ASTRA.exposure);
    expect(shade(0.5)).toBeGreaterThanOrEqual(28);
    expect(shade(0.5)).toBeLessThan(47);
    expect(shade(0.3)).toBeGreaterThanOrEqual(20);
  });
});
