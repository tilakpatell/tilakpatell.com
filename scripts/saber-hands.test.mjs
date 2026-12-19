import { describe, expect, it } from 'vitest';
import { align, smoothstep, twoBone, weights, writeAnim, HOLD, RAMP, TURNS, TURN_MOST } from './saber-hands.mjs';
import { readAnim } from '../src/lib/three/sevenFormsAnim.js';

const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

describe('twoBone', () => {
  it('keeps both lengths and lands the wrist on a target in reach', () => {
    const A = [0, 1.4, 0],
      B = [0.3, 1.2, -0.05],
      C = [0.55, 1.0, 0.1],
      T = [0.2, 1.0, 0.35];
    const E = twoBone(A, B, C, T);
    expect(dist(E, A)).toBeCloseTo(dist(B, A), 6);
    expect(dist(T, E)).toBeCloseTo(dist(C, B), 6);
  });
  it('keeps the elbow on the side it was on', () => {
    const A = [0, 0, 0],
      B = [0.15, -0.25, 0],
      C = [0.5, 0, 0],
      T = [0.4, 0, 0];
    expect(twoBone(A, B, C, T)[1]).toBeLessThan(0);
    expect(twoBone(A, [0.15, 0.25, 0], C, T)[1]).toBeGreaterThan(0);
  });
  it('straightens toward a target out of reach', () => {
    const E = twoBone([0, 0, 0], [0.3, -0.1, 0], [0.6, 0, 0], [2, 0, 0]);
    expect(E[0]).toBeGreaterThan(0.31);
    expect(Math.abs(E[1])).toBeLessThan(0.01);
  });
});

describe('weights', () => {
  const fps = 30;
  it('never comes on or goes off faster than the ramp', () => {
    const raw = [0, 0, 0, ...Array(30).fill(1), 0, 0, 0];
    const w = weights(raw, fps);
    const step = 1 / (RAMP * fps);
    for (let i = 1; i < w.length; i++) expect(Math.abs(w[i] - w[i - 1])).toBeLessThanOrEqual(step + 1e-9);
    expect(w[18]).toBe(1);
    expect(w[0]).toBe(0);
  });
  it('drops a hold too short to take, and only that', () => {
    const short = Math.floor(HOLD * fps) - 2;
    const raw = [...Array(5).fill(0), ...Array(short).fill(1), ...Array(5).fill(0), ...Array(20).fill(1)];
    const w = weights(raw, fps);
    expect(w.slice(0, 5 + short + 5).every((x) => x === 0)).toBe(true);
    expect(Math.max(...w)).toBe(1);
  });
});

describe('smoothstep and align', () => {
  it('goes 1 to 0 between its edges', () => {
    expect(1 - smoothstep(0.2, 0.35, 0.1)).toBe(1);
    expect(1 - smoothstep(0.2, 0.35, 0.5)).toBe(0);
  });
  it("puts a quaternion on its neighbour's side of the sphere", () => {
    expect(align([0, 0, 0, 1], [0, 0, 0, -1])).toEqual([-0, -0, -0, 1]);
    expect(align(null, [0, 0, 0, -1])).toEqual([0, 0, 0, -1]);
  });
});

describe('writeAnim', () => {
  it('writes what readAnim reads, its holds in the header', () => {
    const bones = ['Hips', 'LeftHandIndex1'];
    const clip = (name, n) => ({
      name,
      dur: (n - 1) / 30,
      n,
      end: [0, 0],
      hp: Float32Array.from({ length: n * 3 }, (_, i) => i / 10),
      root: Float32Array.from({ length: n * 2 }, (_, i) => -i),
      q: Int16Array.from({ length: n * bones.length * 4 }, (_, i) => (i % 4 === 3 ? 32767 : i)),
      ...(name === 'b' && { left: [[1, 3]] }),
    });
    const bytes = writeAnim({ fps: 30, bones, clips: [clip('a', 5), clip('b', 7)] });
    const anim = readAnim(bytes);
    expect(anim.bones).toEqual(bones);
    expect(anim.clips.b.n).toBe(7);
    expect([...anim.clips.b.hp]).toEqual([...clip('b', 7).hp]);
    expect([...anim.clips.a.root]).toEqual([...clip('a', 5).root]);
    expect([...anim.clips.b.q]).toEqual([...clip('b', 7).q]);
    const head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + new DataView(bytes.buffer).getUint32(4, true))));
    expect(head.clips[1].left).toEqual([[1, 3]]);
    expect(head.clips[0].left).toBeUndefined();
  });
});

describe('the left hand’s turn about the hilt', () => {
  it('is sought only near the right’s, palms on the one side of the handle, with 0 among the turns tried', () => {
    expect(TURN_MOST).toBeLessThanOrEqual(60);
    // (the turns tried run evenly from −TURN_MOST to +TURN_MOST, an odd count, so the middle one is 0)
    expect(TURNS % 2).toBe(1);
    const turns = Array.from({ length: TURNS }, (_, k) => TURN_MOST * ((2 * k) / (TURNS - 1) - 1));
    expect(turns[0]).toBe(-TURN_MOST);
    expect(turns.at(-1)).toBe(TURN_MOST);
    expect(turns[(TURNS - 1) / 2]).toBeCloseTo(0, 9);
  });
});
