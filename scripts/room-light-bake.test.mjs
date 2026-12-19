import { BufferAttribute, BufferGeometry, Group, Mesh, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { meshesOf, rowsFrom } from './room-light-bake.mjs';

// one quad's corners, and a piece of it: the file gives a mesh of two materials back as two meshes sharing the corners
const corners = new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3);
const piece = (index) => {
  const g = new BufferGeometry();
  g.setAttribute('position', corners);
  g.setIndex(index);
  return new Mesh(g);
};

describe('meshesOf', () => {
  it('joins the pieces the export tagged as one tour mesh, in the tour’s order', () => {
    const scene = new Scene();
    const split = new Group();
    split.userData.roomMesh = 1;
    split.add(piece([0, 1, 2]), piece([0, 2, 3]));
    const whole = piece([0, 1, 2, 0, 2, 3]);
    whole.userData.roomMesh = 0;
    scene.add(split, whole);
    scene.updateMatrixWorld(true);
    const meshes = meshesOf(scene);
    expect(meshes.map((m) => [m.tag, m.pieces, m.index.length, m.positions.length / 3])).toEqual([
      [0, 1, 6, 4],
      [1, 2, 6, 4],
    ]);
  });

  it('takes each mesh as it is when the export tagged none', () => {
    const scene = new Scene();
    scene.add(piece([0, 1, 2]), piece([0, 2, 3]));
    scene.updateMatrixWorld(true);
    expect(meshesOf(scene).map((m) => m.tag)).toEqual([null, null]);
  });
});

describe('rowsFrom', () => {
  const meshes = [{ positions: new Float64Array(12), copies: [[]] }];
  it('copies the rows the export signed when they fit the file', () => {
    const rows = [{ name: 'deck', vertices: 4, copies: 1, signature: 'abcd0123', hints: [] }];
    expect(rowsFrom({ signatures: rows }, meshes)).toEqual({ rows, why: null });
  });
  it('says why it cannot', () => {
    expect(rowsFrom({}, meshes).why).toBe('the export wrote no signatures');
    expect(rowsFrom({ signatures: [] }, meshes).why).toBe('0 signed meshes, 1 in the file');
    expect(rowsFrom({ signatures: [{ vertices: 5, copies: 1 }] }, meshes).why).toBe('mesh 0: the file’s corners or copies are not the tour’s');
  });
});
