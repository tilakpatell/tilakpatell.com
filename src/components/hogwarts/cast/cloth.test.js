import { describe, expect, it } from 'vitest';
import { FLOOR, HAIR_FLOOR, LIFT_TO, headOf, lift, lifted } from './cloth';

const px = (...rgb) => new Uint8ClampedArray(rgb.flatMap((c) => [...c, 255]));

describe('black cloth that reads as cloth', () => {
  it('lifts black to a dark charcoal, keeps every step of shading above it, and meets the paint at LIFT_TO', () => {
    expect(lift(0)).toBeCloseTo(FLOOR);
    expect(lift(0, HAIR_FLOOR)).toBeLessThan(lift(0));
    expect(lift(0.05)).toBeGreaterThan(lift(0.02));
    expect(lift(LIFT_TO)).toBeCloseTo(LIFT_TO);
    expect(lift(0.5)).toBe(0.5);
  });

  it('lifts a black texel and a dark grey one, a fold darker than the cloth over it, neutral to warm, never blue', () => {
    const out = lifted(px([0, 0, 0], [8, 8, 9], [20, 20, 22]));
    expect(out[0]).toBeGreaterThan(30);
    expect(out[4]).toBeGreaterThan(out[0]);
    expect(out[8]).toBeGreaterThan(out[4]);
    expect(out[0]).toBeGreaterThanOrEqual(out[2]);
  });

  it('lifts hair less and warmer than cloth', () => {
    const out = lifted(px([0, 0, 0], [0, 0, 0]), { hair: new Uint8Array([1, 0]) });
    expect(out[0]).toBeLessThan(out[4]);
    expect(out[0] - out[2]).toBeGreaterThan(out[4] - out[6]);
  });

  it('leaves the trim’s crimson in shade, a face and anything lighter as they were', () => {
    const before = px([60, 8, 10], [232, 160, 128], [140, 140, 140]);
    expect([...lifted(before)]).toEqual([...before]);
  });
});

describe('the hair, by the rig', () => {
  it('marks the texels under triangles bound to the head, and none under the body’s', () => {
    // two triangles in a 4 × 4 picture: the left half bound to joint 5 (the head), the right to joint 1
    const uv = new Float32Array([0, 0, 0.5, 0, 0, 1, 0.5, 0, 1, 0, 1, 1]);
    const joints = new Uint16Array([5, 0, 0, 0, 5, 0, 0, 0, 5, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
    const weights = new Float32Array(Array.from({ length: 6 }, () => [1, 0, 0, 0]).flat());
    const m = headOf(4, 4, uv, new Uint16Array([0, 1, 2, 3, 4, 5]), joints, weights, new Set([5]));
    expect(m[0]).toBe(1);
    expect(m[3 * 4 + 3]).toBe(0);
  });
});
