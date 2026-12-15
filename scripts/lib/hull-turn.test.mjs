import { describe, expect, it } from 'vitest';
import { packHull, readHull } from '../../src/lib/physics/shapesBin.js';
import { halfTurn } from './hull-turn.mjs';

describe('halfTurn', () => {
  it('turns every shape a half turn about y, and the bin reads back the same', () => {
    const hull = {
      radius: 0.5,
      parts: [{ name: 'hull', property: 1 }],
      shapes: [
        { kind: 'hull', part: 0, material: 0, root: 1, points: new Float32Array([1, 2, 3, -4, 5, 6]) },
        { kind: 'mesh', part: 0, material: 0, root: 1, points: new Float32Array([1, 0, 1, 0, 0, 0, 0, 1, 0]), indices: new Uint32Array([0, 1, 2]) },
        { kind: 'capsule', part: 0, material: 0, root: 1, a: [1, 0, 2], b: [3, 1, -1], radius: 0.25 },
        { kind: 'sphere', part: 0, material: 0, root: 1, centre: [0.5, 1, -2], radius: 0.75 },
      ],
    };
    const back = readHull(packHull(halfTurn(readHull(packHull(hull)))));
    expect([...back.shapes[0].points]).toEqual([-1, 2, -3, 4, 5, -6]);
    expect([...back.shapes[1].indices]).toEqual([0, 1, 2]);
    expect(back.shapes[2].a).toEqual([-1, 0, -2]);
    expect(back.shapes[2].b).toEqual([-3, 1, 1]);
    expect(back.shapes[3].centre).toEqual([-0.5, 1, 2]);
    expect(back.shapes[3].radius).toBeCloseTo(0.75);
    expect(back.radius).toBeCloseTo(0.5);
    expect(back.parts).toEqual(hull.parts);
    // (twice is where it started)
    expect([...halfTurn(halfTurn(hull)).shapes[0].points]).toEqual([1, 2, 3, -4, 5, 6]);
  });
});
