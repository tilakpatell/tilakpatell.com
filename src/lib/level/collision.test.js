import { describe, expect, it } from 'vitest';
import { writeInstances } from './instances';
import { colliderOf, lid, solidsOf, yawOf } from './collision';

const S = Math.SQRT1_2;
// a floor plate 8 × 8 m and 0.3 m thick, and a wall 6 m long, 0.5 m deep, 4 m high
const pack = {
  meshes: [{ bounds: [-4, -0.3, -4, 4, 0, 4] }, { bounds: [-3, 0, -0.25, 3, 4, 0.25] }],
};
const bin = writeInstances({
  count: 2,
  position: new Float32Array([0, 1, 0, 10, 0, 0]),
  quaternion: new Float32Array([0, 0, 0, 1, 0, S, 0, S]), // the wall turned a quarter: it runs along z
  scale: new Float32Array([1, 1, 1, 1, 1, 1]),
});
const draws = [
  { mesh: 0, offset: 0, count: 1 },
  { mesh: 1, offset: 1, count: 1 },
];

describe('the level’s collision', () => {
  it('reads an instance’s turn about y', () => {
    expect(yawOf([0, S, 0, S])).toBeCloseTo(Math.PI / 2, 6);
    expect(yawOf([0, 0, 0, 1])).toBe(0);
  });

  it('a flat piece is a floor, a tall one a solid box', () => {
    expect(colliderOf(pack.meshes[0], [0, 1, 0], 0, [1, 1, 1])).toEqual({ floor: { x: 0, z: 0, hw: 4, hd: 4, yaw: 0, y: 1 } });
    const wall = colliderOf(pack.meshes[1], [10, 0, 0], Math.PI / 2, [1, 1, 1]);
    expect(wall.box).toMatchObject({ x: 10, z: 0, hw: 3, hd: 0.25, top: 4, base: 0 });
  });

  it('a cell’s instances become its floors and boxes', () => {
    const { floors, boxes } = solidsOf(pack, draws, bin);
    expect(floors).toEqual([{ x: 0, z: 0, hw: 4, hd: 4, yaw: 0, y: 1 }]);
    expect(boxes.length).toBe(1);
    expect(boxes[0]).toMatchObject({ x: 10, z: 0, hd: 0.25, top: 4 });
  });

  it('a ceiling is no floor: a flat piece named one stops a head and stands no one', () => {
    // (Bespin's ul_ceiling_01_384: a slab 5 m over its own origin, placed over a corridor)
    const slab = { name: 'models/levels/cloudcity/ul_ceiling_01_384_mesh.glb', bounds: [0, 5, 0, 3.8, 5.1, 3.8] };
    expect(colliderOf(slab, [0, 3.3, 0], 0, [1, 1, 1])).toEqual({ box: { x: 1.9, z: 1.9, hw: 1.9, hd: 1.9, yaw: 0, top: 8.4, base: 8.3 } });
    expect(colliderOf({ ...slab, name: 'a_floor_mesh.glb' }, [0, 3.3, 0], 0, [1, 1, 1]).floor.y).toBe(8.4);
    // (a hangar's, 41 m wide: no box of air either)
    expect(colliderOf({ name: 'sep_dreadnoughthangarceiling_01_4096_mesh.glb', bounds: [0, -0.3, -41, 41, 0, 0] }, [0, 30, 0], 0, [1, 1, 1])).toBe(null);
    const bin1 = writeInstances({ count: 1, position: new Float32Array([0, 3.3, 0]), quaternion: new Float32Array([0, 0, 0, 1]), scale: new Float32Array([1, 1, 1]) });
    expect(solidsOf({ meshes: [slab] }, [{ mesh: 0, offset: 0, count: 1 }], bin1).floors).toEqual([]);
  });

  it('tells a ceiling by its name, and a storey’s slab (floor over, ceiling under) from one', () => {
    for (const n of ['ul_ceiling_01_384_mesh.glb', 'rep_venatorgenericceilinglights_01_a_384_mesh.glb', 'RSDCeiling_02_mesh.glb', 'throneroom_gratingceiling_01_mesh.glb']) expect(lid(n), n).toBe(true);
    for (const n of ['ul_hotel_01_floorceiling_01_mesh.glb', 'controlroom_01_floor2ways_01_mesh.glb', 'yavintemple_temple_roof_512_01_mesh.glb', undefined]) expect(lid(n), n).toBe(false);
  });

  it('leaves a huge piece to its real shape, not a box of air', () => {
    expect(colliderOf({ bounds: [-90, 0, -90, 90, 60, 90] }, [0, 0, 0], 0, [1, 1, 1])).toBe(null);
  });

  it('leaves out what is too small to stop anyone', () => {
    const tiny = { meshes: [{ bounds: [-0.1, 0, -0.1, 0.1, 0.2, 0.1] }] };
    const one = writeInstances({ count: 1, position: new Float32Array(3), quaternion: new Float32Array([0, 0, 0, 1]), scale: new Float32Array([1, 1, 1]) });
    expect(solidsOf(tiny, [{ mesh: 0, offset: 0, count: 1 }], one)).toEqual({ floors: [], boxes: [] });
  });
});
