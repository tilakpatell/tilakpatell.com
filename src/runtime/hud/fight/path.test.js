// The glyphs' paths read into polylines, so the painter draws lines and arcs only and a stroke can be cut to a share.
import { describe, expect, it } from 'vitest';
import { polylines, lengthOf, trim } from './path.js';

const near = (a, b) => a.forEach((p, i) => p.forEach((v, j) => expect(v).toBeCloseTo(b[i][j], 5)));

describe('polylines', () => {
  it('reads moves, lines and the two axes, each move a new run', () => {
    expect(polylines('M0 -10.5V-4')).toEqual([
      [
        [0, -10.5],
        [0, -4],
      ],
    ]);
    expect(polylines('M-3 8H3')).toEqual([
      [
        [-3, 8],
        [3, 8],
      ],
    ]);
    expect(polylines('M0 0L1 1M2 2L3 3')).toEqual([
      [
        [0, 0],
        [1, 1],
      ],
      [
        [2, 2],
        [3, 3],
      ],
    ]);
    expect(polylines('M-7 9H7M-3.5 6L-5 1L-2 -3')).toEqual([
      [
        [-7, 9],
        [7, 9],
      ],
      [
        [-3.5, 6],
        [-5, 1],
        [-2, -3],
      ],
    ]);
  });

  it('closes a shape back to its start', () => {
    expect(polylines('M0 -8L8 0L0 8L-8 0Z')).toEqual([
      [
        [0, -8],
        [8, 0],
        [0, 8],
        [-8, 0],
        [0, -8],
      ],
    ]);
  });

  it('walks a quadratic curve through its ends', () => {
    const [run] = polylines('M-6 8.5Q0 10.5 6 8.5', 8);
    expect(run[0]).toEqual([-6, 8.5]);
    near([run.at(-1)], [[6, 8.5]]);
    expect(run[4][1]).toBeCloseTo(9.5, 5); // (the middle: half way to the control point)
  });

  it('walks an arc on its circle from end to end', () => {
    const [run] = polylines('M-4.5 -4.5A7 7 0 0 0 -4.5 4.5', 12);
    near(
      [run[0], run.at(-1)],
      [
        [-4.5, -4.5],
        [-4.5, 4.5],
      ],
    );
    // every point on the circle of 7 through both ends, bulging to the left (sweep 0)
    expect(Math.min(...run.map((p) => p[0]))).toBeLessThan(-6);
  });

  it('refuses what it cannot read rather than guess', () => {
    expect(() => polylines('m0 0l1 1')).toThrow();
    expect(() => polylines('M0 0C1 1 2 2 3 3')).toThrow();
  });
});

describe('length and trim', () => {
  it('measures a run', () => {
    expect(
      lengthOf([
        [0, 0],
        [3, 4],
        [3, 10],
      ]),
    ).toBe(11);
  });

  it('keeps the middle share of a run, about its middle', () => {
    expect(
      trim(
        [
          [-4, 0],
          [4, 0],
        ],
        0.5,
      ),
    ).toEqual([
      [-2, 0],
      [2, 0],
    ]);
    const t = trim(
      [
        [0, 0],
        [0, 10],
        [10, 10],
      ],
      0.5,
    );
    near(t, [
      [0, 5],
      [0, 10],
      [5, 10],
    ]);
    expect(
      trim(
        [
          [0, 0],
          [1, 0],
        ],
        1,
      ),
    ).toEqual([
      [0, 0],
      [1, 0],
    ]);
  });
});
