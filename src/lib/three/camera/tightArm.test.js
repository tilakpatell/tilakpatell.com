import { describe, expect, it } from 'vitest';
import { mixPose } from '../../viewMode';
import { SHOULDER } from './soldier';
import { TIGHT, castFive, clampPitch, createTightMemo, eyePose, rayHit, stepBlend, tightPose } from './tightArm';

const RAD = Math.PI / 180;
// (the arm from the pivot to the lens: its length behind and the shoulder's offset to the side)
const full = (d) => Math.hypot(SHOULDER, d);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// a corridor along z, `w` wide, walls at x = ±w/2: a line test as walker.js's lineClear answers it
const corridor = (w) => (a, b) => Math.abs(a[0]) <= w / 2 && Math.abs(b[0]) <= w / 2;
const castIn = (clear) => (from, dir, len) => rayHit(clear, from, dir, len, 14);

describe('the arm over the shoulder', () => {
  it('stands the arm behind and a shoulder to the right, looking where the walker looks', () => {
    // (yaw 0 looks along −z: behind is +z, the right +x)
    const p = tightPose({ feet: [0, 0, 0], yaw: 0, pitch: 0, pivot: 1.6, dist: TIGHT.tight, dt: 1 });
    expect(p.pos[2]).toBeCloseTo(TIGHT.tight, 1);
    expect(p.pos[0]).toBeCloseTo(TIGHT.right, 6);
    expect(p.pos[1]).toBeCloseTo(1.6, 6);
    expect(p.look[2] - p.pos[2]).toBeCloseTo(-1, 6);
    expect(p.squeezed).toBe(false);
  });

  it('is pulled in at once in a motorhome’s aisle 2.30 m wide, never through the wall', () => {
    const memo = createTightMemo();
    const clear = corridor(2.3);
    // (turned side on: the arm runs at the wall)
    const p = tightPose({ feet: [0, 0, 0], yaw: Math.PI / 2, pitch: 0, pivot: 1.6, dist: TIGHT.tight, cast: castIn(clear), dt: 1 / 60, memo });
    expect(Math.abs(p.pos[0])).toBeLessThan(1.15);
    expect(p.arm).toBeLessThan(TIGHT.tight);
    // (in at once: the first frame has it)
    expect(dist(p.pos, [0, 1.6, 0])).toBeLessThan(1.2);
  });

  it('eases back out over about TIGHT.out once the wall is gone', () => {
    const memo = createTightMemo();
    const walled = castIn(corridor(1.2));
    const a = tightPose({ feet: [0, 0, 0], yaw: Math.PI / 2, pivot: 1.6, cast: walled, dt: 1 / 60, memo });
    const b = tightPose({ feet: [0, 0, 0], yaw: Math.PI / 2, pivot: 1.6, cast: null, dt: TIGHT.out, memo });
    expect(b.arm).toBeGreaterThan(a.arm);
    expect(b.arm).toBeLessThan(full(TIGHT.tight));
    const c = tightPose({ feet: [0, 0, 0], yaw: Math.PI / 2, pivot: 1.6, cast: null, dt: 2, memo });
    expect(c.arm).toBeCloseTo(full(TIGHT.tight), 2);
  });

  it('says squeezed under minDist, and close under the squeeze', () => {
    const memo = createTightMemo();
    const p = tightPose({ feet: [0, 0, 0], yaw: Math.PI / 2, pivot: 1.6, minDist: 0.4, cast: castIn(corridor(0.9)), dt: 1 / 60, memo });
    expect(p.arm).toBeLessThan(0.4);
    expect(p.squeezed).toBe(true);
    expect(p.close).toBe(true);
  });

  it('keeps the camera off the floor and under a 1.98 m ceiling', () => {
    const low = tightPose({ feet: [0, 0, 0], pitch: 60 * RAD, pivot: 1.6, dist: TIGHT.open, floorY: 0, ceilY: 1.98, dt: 1 });
    expect(low.pos[1]).toBeGreaterThanOrEqual(TIGHT.floor - 1e-9);
    const high = tightPose({ feet: [0, 0, 0], pitch: -55 * RAD, pivot: 1.72, dist: TIGHT.open, floorY: 0, ceilY: 1.98, dt: 1 });
    expect(high.pos[1]).toBeLessThanOrEqual(1.98 - TIGHT.ceil + 1e-9);
    const eye = eyePose({ feet: [0, 0, 0], eye: 1.9, floorY: 0, ceilY: 1.98 });
    expect(eye.pos[1]).toBeCloseTo(1.98 - TIGHT.ceil, 6);
  });

  it('holds the pitch to −55°…+65°', () => {
    expect(clampPitch(-2)).toBeCloseTo(-55 * RAD, 6);
    expect(clampPitch(2)).toBeCloseTo(65 * RAD, 6);
    expect(clampPitch(NaN)).toBe(0);
  });

  it('eases a new room’s shorter arm in rather than cutting it', () => {
    const memo = createTightMemo();
    const open = tightPose({ feet: [0, 0, 0], pivot: 1.6, dist: TIGHT.open, dt: 1, memo });
    expect(open.arm).toBeCloseTo(full(TIGHT.open), 6);
    const step = tightPose({ feet: [0, 0, 0], pivot: 1.6, dist: TIGHT.tight, dt: 1 / 60, memo });
    expect(step.arm).toBeLessThan(open.arm);
    expect(step.arm).toBeGreaterThan(full(TIGHT.tight) + 0.5);
    const later = tightPose({ feet: [0, 0, 0], pivot: 1.6, dist: TIGHT.tight, dt: 2, memo });
    expect(later.arm).toBeCloseTo(full(TIGHT.tight), 3);
  });
});

describe('the five rays', () => {
  it('finds a wall the middle ray misses at the lens’s edge', () => {
    // (a post 0.1 m to the side of the middle ray, 0.8 m down it)
    const cast = (from, dir, len) => (Math.abs(from[0] - 0.1) < 0.05 && len > 0.8 ? 0.8 : null);
    expect(cast([0, 0, 0], [0, 0, 1], 2)).toBeNull();
    expect(castFive(cast, [0, 0, 0], [0, 0, 1], 2, 0.12)).toBeCloseTo(0.8, 6);
  });

  it('bisects a line test to where it first fails', () => {
    const clear = (a, b) => b[2] < 1.5;
    expect(rayHit(clear, [0, 0, 0], [0, 0, 1], 3, 20)).toBeCloseTo(1.5, 4);
    expect(rayHit(clear, [0, 0, 0], [0, 0, 1], 1)).toBeNull();
  });
});

describe('from the shoulder to the eyes', () => {
  it('takes a quarter of a second end to end, and the mix eases it', () => {
    let k = 0;
    k = stepBlend(k, true, 0.125);
    expect(k).toBeCloseTo(0.5, 6);
    k = stepBlend(k, true, 0.2);
    expect(k).toBe(1);
    expect(stepBlend(1, false, TIGHT.blend)).toBe(0);
    expect(stepBlend(undefined, true, 0)).toBe(1);
    const third = { pos: [0, 0, 1], look: [0, 0, 0] };
    const first = { pos: [0, 0, 0], look: [0, 0, -1] };
    // (smoothstep: a quarter of the way through the time is less than a quarter of the way)
    expect(mixPose(third, first, 0.25).pos[2]).toBeGreaterThan(0.75);
  });

  it('looks out of the eyes where the walker faces', () => {
    const e = eyePose({ feet: [1, 0, 2], yaw: 0, pitch: 0, eye: 1.72 });
    expect(e.pos).toEqual([1, 1.72, 2]);
    expect(e.look[2]).toBeCloseTo(1, 6);
  });
});
