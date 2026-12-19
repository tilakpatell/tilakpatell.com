import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ACROSS_LEAST, ROUND_ALL, clearanceOf, handFrame, wrapAngle, wrapOf, wrapProblems } from './rig-hilt-grip.mjs';

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const Z = v(0, 0, 1);

describe('wrapAngle', () => {
  it('turns a joint until the next lands on the handle’s circle', () => {
    // a handle along z through (0, 0, 0), radius 0.03; a finger joint at (0, 0.05, 0), its next 0.03 on along +x
    const pivot = v(0, 0.05, 0),
      next = v(0.03, 0.05, 0);
    const ang = wrapAngle(pivot, next, v(0, 0, 0), Z, 0.03, -1);
    const landed = next.clone().sub(pivot).applyAxisAngle(Z, ang).add(pivot);
    expect(Math.hypot(landed.x, landed.y)).toBeCloseTo(0.03, 4);
    expect(ang).toBeLessThan(0);
  });
  it('gives the closest turn when the circle is out of reach', () => {
    const ang = wrapAngle(v(0, 0.2, 0), v(0.01, 0.2, 0), v(0, 0, 0), Z, 0.03, -1);
    expect(Math.abs(ang)).toBeGreaterThan(1);
  });
});

describe('clearanceOf', () => {
  it('reads skin off, on and in a handle 0.04 across, within the span', () => {
    const c = clearanceOf([v(0.025, 0, 0), v(0, 0.02, 0.01), v(0, -0.015, 0), v(0.5, 0, 0.5)], v(0, 0, 0), Z, 0.02, 0.1);
    expect(c.n).toBe(3);
    expect(c.min).toBeCloseTo(-0.005, 9);
  });
});

describe('handFrame', () => {
  // a hand palm down, fingers along +x: the left has its index at +z, the right (its mirror) at −z
  const hand = (side, thumbY = -0.04) => {
    const z = side === 'Left' ? 1 : -1;
    return { wrist: v(0, 0, 0), index: v(0.1, 0, 0.04 * z), middle: v(0.1, 0, 0.015 * z), ring: v(0.1, 0, -0.01 * z), pinky: v(0.1, 0, -0.035 * z), thumbTip: v(0.06, thumbY, 0.05 * z) };
  };
  it('lays the palm’s axes: along the fingers, across from pinky to index, out of the palm', () => {
    for (const side of ['Left', 'Right']) {
      const f = handFrame(hand(side), side);
      expect(f.d.x).toBeCloseTo(1, 3);
      expect(f.a.z).toBeCloseTo(side === 'Left' ? 1 : -1, 3);
      expect(f.n.y, side).toBeCloseTo(-1, 3);
      expect(f.thumbAgrees).toBe(true);
    }
  });
  it('keeps the palm where the hand’s handedness has it, wherever the thumb lies', () => {
    // (a rest pose's thumb level with the palm or above it once turned the palm to the hand's back)
    for (const side of ['Left', 'Right']) {
      const f = handFrame(hand(side, 0.03), side);
      expect(f.n.y, side).toBeCloseTo(-1, 3);
      expect(f.thumbAgrees).toBe(false);
    }
  });
});

describe('how a hand lies round a handle', () => {
  // a handle along z through the origin, 0.02 m round; the palm at −y, 0.035 m off its line
  const axis = { axisPoint: v(0, 0, 0), axisDir: Z, palmAt: v(0, -0.035, 0), n: v(0, 1, 0) };
  // a finger's joints on a circle of radius r round the handle, from `from` degrees, `step` apart, at z
  const ring = (from, step, z = 0, r = 0.03) => [0, 1, 2, 3].map((k) => v(r * Math.cos(((from + k * step) * Math.PI) / 180), r * Math.sin(((from + k * step) * Math.PI) / 180), z));
  it('reads a hand closed round it: across its line, each finger most of the way round, the palm toward it', () => {
    const fingers = { Index: ring(-60, 55, 0.02), Middle: ring(-60, 60), Ring: ring(-60, 55, -0.02), Pinky: ring(-60, 40, -0.035) };
    const w = wrapOf({ fingers, ...axis });
    expect(w.across.Middle).toBeCloseTo(90, 3);
    expect(w.round.Middle).toBeCloseTo(180, 3);
    expect(w.round.Pinky).toBeCloseTo(120, 3);
    expect(w.palm).toBeCloseTo(0, 3);
    expect(wrapProblems(w)).toEqual([]);
  });
  it('finds a finger laid along the handle, one short of it, and a palm turned off it', () => {
    // (a finger straight along z beside the handle: its joints sweep nothing round it, and lie on its line)
    const along = [0, 1, 2, 3].map((k) => v(0.03, 0, 0.03 * k));
    // (a finger barely closed, out from the handle: 13° round it)
    const short = [v(0.03, -0.03, 0), v(0.036, -0.03, 0), v(0.042, -0.03, 0), v(0.048, -0.03, 0)];
    const w = wrapOf({ fingers: { Index: along, Middle: ring(-60, 60), Ring: short, Pinky: ring(-60, 40) }, ...axis, n: v(1, 0, 0) });
    expect(w.across.Index).toBeLessThan(ACROSS_LEAST);
    expect(w.round.Index).toBeCloseTo(0, 3);
    const bad = wrapProblems(w);
    expect(bad.some((b) => /Index .*along it/.test(b))).toBe(true);
    expect(bad.some((b) => /Index sweeps 0°/.test(b))).toBe(true);
    expect(bad.some((b) => /Ring sweeps/.test(b))).toBe(true);
    expect(bad.some((b) => /palm 90° off/.test(b))).toBe(true);
    // (the four together short of most of a turn)
    expect(Object.values(w.round).reduce((x, y) => x + y, 0)).toBeLessThan(ROUND_ALL * 2);
  });
});
