import { describe, expect, it } from 'vitest';
import { cornersOf, edgeOf, splitTriangles } from './ownPartsPlan';

// two triangles: one out on +x (a port wing), one in the middle
const positions = [0.3, 0, 0, 0.4, 0, 0, 0.35, 0, 0.1, -0.05, 0, 0, 0.05, 0, 0, 0, 0, 0.1];
const index = [0, 1, 2, 3, 4, 5];
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const WING = [0.2, -0.1, -0.2, 0.5, 0.1, 0.2];

describe('ownPartsPlan', () => {
  it('a triangle goes with the part when its middle is in the box', () => {
    expect(splitTriangles(positions, index, ID, WING)).toEqual({ inside: [0], outside: [1] });
    expect(splitTriangles(positions, null, ID, WING)).toEqual({ inside: [0], outside: [1] });
  });

  it('reads the mesh through its frame to the unit frame', () => {
    // a mesh drawn ten times the unit size: scaled down by a tenth
    const big = positions.map((v) => v * 10);
    const tenth = [0.1, 0, 0, 0, 0, 0.1, 0, 0, 0, 0, 0.1, 0, 0, 0, 0, 1];
    expect(splitTriangles(big, index, tenth, WING).inside).toEqual([0]);
  });

  it('cuts only what is still on the ship, so two cuts never take one triangle twice', () => {
    const first = splitTriangles(positions, index, ID, WING);
    const second = splitTriangles(positions, index, ID, [-1, -1, -1, 1, 1, 1], { keep: first.outside });
    expect(second.inside).toEqual([1]);
    expect(second.outside).toEqual([]);
  });

  it('gives the corners of the triangles asked for', () => {
    expect([...cornersOf(index, [1])]).toEqual([3, 4, 5]);
    expect([...cornersOf(null, [0, 1])]).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('puts the torn edge at the root, square to the seam, in the mesh’s frame', () => {
    const ten = [10, 0, 0, 0, 0, 10, 0, 0, 0, 0, 10, 0, 0, 0, 0, 1];
    const e = edgeOf([0.1, 0, 0], [1, 0, 0], ten, 0.02);
    expect(e.at).toEqual([1, 0, 0]);
    expect(e.normal).toEqual([1, 0, 0]);
    expect(e.width).toBeCloseTo(0.2, 9);
  });
});
