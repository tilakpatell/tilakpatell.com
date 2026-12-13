import { describe, expect, it } from 'vitest';
import { cells, heat, reversals } from './flicker.mjs';

const run = (...values) => values.map((v) => Float32Array.from(Array.isArray(v) ? v : [v]));

describe('what flickers in a run of frames', () => {
  it('counts a change straight back as a reversal', () => {
    const r = reversals(run(10, 80, 10, 80, 10));
    expect(r.count[0]).toBe(3);
    expect(r.share).toBe(1);
  });
  it('does not count something moving smoothly across a pixel', () => {
    const r = reversals(run(10, 40, 70, 100, 130, 130, 130));
    expect(r.count[0]).toBe(0);
    expect(r.share).toBe(0);
  });
  it('does not count noise under the threshold, nor a change and back with a still frame between', () => {
    expect(reversals(run(10, 14, 10, 14, 10)).count[0]).toBe(0);
    expect(reversals(run(10, 80, 80, 10), { threshold: 12 }).count[0]).toBe(0);
  });
  it('gives each pixel its own count, and the mean over all of them', () => {
    const r = reversals(run([0, 0], [50, 0], [0, 0], [50, 0]));
    expect([...r.count]).toEqual([2, 0]);
    expect(r.share).toBe(0.5);
    expect(r.mean).toBeCloseTo(2 / (2 * 2));
  });
  it('finds the cell with the most reversals first', () => {
    const count = new Uint16Array(16);
    count[15] = 1; // (the bottom right of a 4 × 4 frame)
    const [worst] = cells(count, 4, 4, 2);
    expect(worst).toEqual({ x: 1, y: 1, share: 0.25 });
  });
  it('paints the pixels that reversed red over a dimmed frame', () => {
    const rgba = Uint8ClampedArray.from([200, 200, 200, 255, 200, 200, 200, 255]);
    const out = heat(rgba, Uint16Array.from([0, 2]), 2, 1);
    expect(out[0]).toBe(out[1]);
    expect(out[0]).toBeLessThan(100);
    expect(out[4]).toBeGreaterThan(200);
    expect(out[5]).toBe(20);
  });
});
