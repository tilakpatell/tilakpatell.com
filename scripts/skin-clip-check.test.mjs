import { describe, expect, it } from 'vitest';
import { LINES, percentile, regionOf, segmentDistance, spread, summary, worse } from './skin-clip-check.mjs';

describe('the skin through every clip', () => {
  it('reads a percentile off a sorted list, clamped to its ends', () => {
    const s = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentile(s, 0)).toBe(1);
    expect(percentile(s, 0.5)).toBe(5);
    expect(percentile(s, 0.999)).toBe(9);
    expect(percentile(s, 1)).toBe(10);
    expect(percentile([], 0.5)).toBeNaN();
  });

  it('measures a point’s distance from a bone’s line, its ends included', () => {
    expect(segmentDistance([1, 0.5, 0], [0, 0, 0], [0, 1, 0])).toBeCloseTo(1);
    expect(segmentDistance([0, 3, 0], [0, 0, 0], [0, 1, 0])).toBeCloseTo(2);
    expect(segmentDistance([0, 0, 2], [0, 0, 0], [0, 0, 0])).toBeCloseTo(2); // a leaf: its head alone
  });

  it('names the joint each Meshy bone bends at', () => {
    expect(regionOf('LeftForeArm')).toBe('elbow');
    expect(regionOf('RightHand')).toBe('wrist');
    expect(regionOf('LeftLeg')).toBe('knee');
    expect(regionOf('neck')).toBe('neck');
    expect(regionOf('LeftHandIndex2')).toBe('finger');
    expect(regionOf('cape_01')).toBe('other');
  });

  it('holds stretch worse high and squash and radius worse low', () => {
    expect(worse('stretch', 3, 2)).toBe(true);
    expect(worse('squash', 0.3, 0.5)).toBe(true);
    expect(worse('radius', 0.9, 0.5)).toBe(false);
  });

  it('reads a bone’s frames from their bad end, and the share past the line', () => {
    const frames = Array.from({ length: 100 }, (_, i) => 1 + i / 20); // 1 … 5.95
    const s = spread('stretch', frames);
    expect(s.p95).toBeCloseTo(1 + 94 / 20);
    expect(s.bad).toBeCloseTo(frames.filter((x) => x > LINES.stretch).length / 100);
    const r = spread('radius', [0.2, 0.9, 0.9, 0.9]);
    expect(r.p95).toBe(0.2);
    expect(r.bad).toBe(0.25);
  });

  it('sums a figure to its worst of each, and its faults over every bone', () => {
    const r = { worst: { A: { stretch: { v: 2, bad: 0.1 }, squash: { v: 0.6, bad: 0 }, radius: { v: 0.8, bad: 0.05 } }, B: { stretch: { v: 5, bad: 0.2 }, squash: { v: 0.4 }, radius: { v: 0.9 } } } };
    const s = summary(r);
    expect(s).toMatchObject({ stretch: 5, squash: 0.4, radius: 0.8 });
    expect(s.faults).toBeCloseTo(0.35);
  });
});
