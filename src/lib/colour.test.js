import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LINEAR, byteOf, linearOf, luma, toLinear, toSrgb } from './colour';

describe('colour as plain numbers', () => {
  it('is three’s sRGB curve (to a ten-billionth: three multiplies where this divides, as every copy it replaced did)', () => {
    for (const hex of ['#000000', '#ffffff', '#0a0a0a', '#ffd6a8', '#9fc4ff', '#8497e6', '#d9c8ff', '#123456']) {
      const c = new THREE.Color(hex);
      linearOf(hex).forEach((v, i) => expect(v).toBeCloseTo([c.r, c.g, c.b][i], 10));
    }
    expect(toLinear(0)).toBe(0);
    expect(toLinear(1)).toBe(1);
    // (with its '#' or without, as an air's colours were read)
    expect(linearOf('9fc4ff')).toEqual(linearOf('#9fc4ff'));
  });
  it('goes back to sRGB, and every byte comes back as itself', () => {
    expect(LINEAR).toHaveLength(256);
    for (let b = 0; b < 256; b++) {
      expect(LINEAR[b]).toBe(toLinear(b / 255));
      expect(byteOf(LINEAR[b])).toBe(b);
    }
    expect(toSrgb(toLinear(0.5))).toBeCloseTo(0.5, 12);
  });
  it('holds a byte to 0 … 255 whatever light it is given', () => {
    expect(byteOf(-1)).toBe(0);
    expect(byteOf(3)).toBe(255);
  });
  it('weighs white at 1 and the three channels as Rec. 709 does', () => {
    expect(luma([1, 1, 1])).toBeCloseTo(1, 12);
    expect(luma([0, 1, 0])).toBe(0.7152);
  });
});
