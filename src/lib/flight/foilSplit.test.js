import { describe, expect, it } from 'vitest';
import { FOIL_INSIDE, facesOf, splitByFoil } from './foilSplit';

// one triangle a place: its three corners round a middle, flat in z
const tri = ([x, y, z], s = 0.01) => [x - s, y - s, z, x + s, y - s, z, x, y + s, z];
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

describe('today’s X-wing split by its wings, by where each face lies', () => {
  it('gives every face outside the hull’s sides to its wing, by its side and by above or below y 0', () => {
    expect(FOIL_INSIDE).toBeCloseTo(0.97, 6);
    const places = [
      [0, 0.5, 1], // the hull's middle
      [0.9, 0.9, 5], // the power coupling, inside 0.97
      [3, 0.1, 3], // upper port
      [3, -0.1, 3], // lower port
      [-3, 0.1, 3], // upper starboard
      [-3, -0.1, 3], // lower starboard
      [1.5, 0.77, 5.9], // an upper port engine
      [-5.15, -0.497, -2.28], // a lower starboard gun's mouth
    ];
    const positions = new Float32Array(places.flatMap((p) => tri(p)));
    const owner = splitByFoil(positions, null, { matrix: I });
    expect([...owner]).toEqual([-1, -1, 0, 1, 2, 3, 0, 3]);
  });

  it('reads an indexed mesh, and places it by its own matrix in the file first', () => {
    const positions = new Float32Array([...tri([0.5, 0.2, 0]), ...tri([0.5, -0.2, 0])]);
    const index = new Uint32Array([0, 1, 2, 3, 4, 5, 2, 1, 0]);
    expect([...splitByFoil(positions, index)]).toEqual([-1, -1, -1]);
    // the same mesh moved 2 to port: now the port wings'
    const moved = [...I];
    moved[12] = 2;
    expect([...splitByFoil(positions, index, { matrix: moved })]).toEqual([0, 1, 0]);
    // and turned half round about y: port is starboard
    const turned = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, -2, 0, 0, 1];
    expect([...splitByFoil(positions, index, { matrix: turned })]).toEqual([2, 3, 2]);
  });

  it('gives back each part’s own faces, which together are every face once', () => {
    const positions = new Float32Array([...tri([0, 0, 0]), ...tri([3, 0.1, 0]), ...tri([-3, -0.1, 0]), ...tri([3, 0.2, 1])]);
    const owner = splitByFoil(positions, null);
    expect([...facesOf(owner, null, 0)]).toEqual([3, 4, 5, 9, 10, 11]);
    expect([...facesOf(owner, null, 3)]).toEqual([6, 7, 8]);
    expect([...facesOf(owner, null, -1)]).toEqual([0, 1, 2]);
    expect(facesOf(owner, null, 1)).toHaveLength(0);
    const index = new Uint32Array([9, 10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const o2 = splitByFoil(positions, index);
    const all = [-1, 0, 1, 2, 3].flatMap((k) => [...facesOf(o2, index, k)]);
    expect(all.sort((a, b) => a - b)).toEqual([...index].sort((a, b) => a - b));
  });
});
