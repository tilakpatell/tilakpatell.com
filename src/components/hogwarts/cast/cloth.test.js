import { describe, expect, it } from 'vitest';
import { FLOOR, LIFT_TO, lift, lifted } from './cloth';

const px = (...rgb) => new Uint8ClampedArray(rgb.flatMap((c) => [...c, 255]));

describe('black cloth that reads as cloth', () => {
  it('lifts black to a charcoal, keeps every step of shading above it, and meets the paint at LIFT_TO', () => {
    expect(lift(0)).toBeCloseTo(FLOOR);
    expect(lift(0.05)).toBeGreaterThan(lift(0.02));
    expect(lift(LIFT_TO)).toBeCloseTo(LIFT_TO);
    expect(lift(0.5)).toBe(0.5);
  });

  it('lifts a black texel and a dark grey one, keeping a fold darker than the cloth over it', () => {
    const out = lifted(px([0, 0, 0], [8, 8, 9], [20, 20, 22]));
    expect(out[0]).toBeGreaterThan(20);
    expect(out[4]).toBeGreaterThan(out[0]);
    expect(out[8]).toBeGreaterThan(out[4]);
    // (a little cool, as dyed black wool is)
    expect(out[2]).toBeGreaterThanOrEqual(out[0]);
  });

  it('leaves the trim’s crimson in shade, a face and anything lighter as they were', () => {
    const before = px([60, 8, 10], [232, 160, 128], [140, 140, 140]);
    expect([...lifted(before)]).toEqual([...before]);
  });
});
