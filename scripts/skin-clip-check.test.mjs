import { describe, expect, it } from 'vitest';
import { LINES, isHelper, nearestSegment, percentile, regionOf, segmentDistance, segmentsOf, spread, summary, worse } from './skin-clip-check.mjs';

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

  it('holds stretch and folds worse high and squash and radius worse low', () => {
    expect(worse('stretch', 3, 2)).toBe(true);
    expect(worse('flip', 0.05, 0.01)).toBe(true);
    expect(worse('squash', 0.3, 0.5)).toBe(true);
    expect(worse('radius', 0.9, 0.5)).toBe(false);
  });

  it('reads a bone’s frames from their bad end, and the share past the line', () => {
    const frames = Array.from({ length: 100 }, (_, i) => 1 + i / 20); // 1 … 5.95
    const s = spread('stretch', frames);
    expect(s.p95).toBeCloseTo(1 + 94 / 20);
    expect(s.bad).toBeCloseTo(frames.filter((x) => x > LINES.stretch).length / 100);
    expect(spread('flip', [0, 0, 0.01, 0.001]).bad).toBe(0.25);
    const r = spread('radius', [0.2, 0.9, 0.9, 0.9]);
    expect(r.p95).toBe(0.2);
    expect(r.bad).toBe(0.25);
  });

  it('sums a figure to its worst of each, and its faults over every bone', () => {
    const r = { worst: { A: { stretch: { v: 2, bad: 0.1 }, squash: { v: 0.6, bad: 0 }, radius: { v: 0.8, bad: 0.05 }, flip: { v: 0.01, bad: 0.5 } }, B: { stretch: { v: 5, bad: 0.2 }, squash: { v: 0.4 }, radius: { v: 0.9 }, flip: { v: 0.03, bad: 0.25 } } } };
    const s = summary(r);
    expect(s).toMatchObject({ stretch: 5, squash: 0.4, radius: 0.8, flip: 0.03 });
    expect(s.faults).toBeCloseTo(0.35);
    expect(s.folds).toBeCloseTo(0.75);
  });

  it('reads each bone’s line for its region, a leaf carried on past its joint and a helper left out', () => {
    // an arm: shoulder → elbow → hand (a leaf), and a helper end on the hand
    const bones = [
      { at: [0, 0, 0], end: [1, 0, 0], real: true, child: 1, parent: -1 },
      { at: [1, 0, 0], end: [2, 0, 0], real: true, child: 2, parent: 0 },
      { at: [2, 0, 0], end: [2, 0, 0], real: true, child: -1, parent: 1 },
      { at: [2.1, 0, 0], end: [2.1, 0, 0], real: false, child: -1, parent: 2 },
    ];
    const segs = segmentsOf(bones);
    expect(segs[2]).toEqual([[2, 0, 0], [2.5, 0, 0]]);
    expect(segs[3]).toBe(null);
    expect(nearestSegment([0.5, 0.2, 0], segs)).toBe(0);
    expect(nearestSegment([2.4, 0.1, 0], segs)).toBe(2);
    expect(isHelper('head_end', false)).toBe(true);
    expect(isHelper('mixamorig:LeftToe_End', false)).toBe(true);
    expect(isHelper('LeftHand', false)).toBe(false);
  });
});
