import { describe, expect, it } from 'vitest';
import { FACES, atanQ, cubePoint, dirOf, faceOf, nodeKey, nodeSpan, tanQ } from './cubeface.js';

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

describe('the cube-sphere', () => {
  it('winds every face counter-clockwise seen from outside (u × v is the outward normal)', () => {
    for (const { n, u, v } of FACES) expect(cross(u, v).map((x) => x + 0)).toEqual(n);
  });

  it('takes tan and atan from its own polynomials, as close as Math gives them, and exact on the edges', () => {
    for (let s = -1.25; s <= 1.25; s += 0.0137) {
      expect(Math.abs(tanQ(s) - Math.tan((s * Math.PI) / 4))).toBeLessThan(4e-16 * (1 + Math.abs(tanQ(s))));
      expect(Math.abs(atanQ(tanQ(s)) - s)).toBeLessThan(1e-15);
      expect(tanQ(-s)).toBe(-tanQ(s));
    }
    expect([tanQ(1), tanQ(-1), tanQ(0), atanQ(1), atanQ(-1)]).toEqual([1, -1, 0, 1, -1]);
  });

  it('makes one direction for a point on an edge or a corner, whichever face it is made from', () => {
    // every lattice point of every face, at 64 cells a side: a cube has 6·M² + 2 distinct points
    const M = 64, seen = new Set();
    for (let f = 0; f < 6; f++) for (let Y = 0; Y <= M; Y++) for (let X = 0; X <= M; X++) {
      seen.add(dirOf(f, (2 * X - M) / M, (2 * Y - M) / M).join(','));
    }
    expect(seen.size).toBe(6 * M * M + 2);
  });

  it('finds the face and place of a direction again', () => {
    for (let f = 0; f < 6; f++) for (let k = 0; k < 50; k++) {
      const s = Math.sin(k * 1.7 + f) * 0.999, t = Math.cos(k * 2.3 - f) * 0.999;
      const back = faceOf(dirOf(f, s, t));
      expect(back.face).toBe(f);
      expect(back.s).toBeCloseTo(s, 13);
      expect(back.t).toBeCloseTo(t, 13);
    }
  });

  it('keeps cells within 1.42× of each other in size over a face (equi-angular)', () => {
    const M = 64, size = [];
    for (let Y = 0; Y < M; Y++) for (let X = 0; X < M; X++) {
      const a = dirOf(4, (2 * X - M) / M, (2 * Y - M) / M), b = dirOf(4, (2 * X + 2 - M) / M, (2 * Y - M) / M);
      size.push(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
    }
    expect(Math.max(...size) / Math.min(...size)).toBeLessThan(1.42);
  });

  it('names a node and its span', () => {
    expect(nodeKey(3, 5, 7, 9)).toBe('3/5/7/9');
    expect(nodeSpan(0, 0)).toEqual([-1, 1]);
    expect(nodeSpan(2, 1)).toEqual([-0.5, 0]);
    expect(cubePoint(4, 0, 0)).toEqual([0, 0, 1]);
  });
});
