import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import { createCutter } from './ownParts';

// a ship ten long: a body down the middle and a wing out on +x, one mesh (as the X-wing's foils are)
const ship = () => {
  const body = new THREE.BoxGeometry(1, 1, 10);
  const wing = new THREE.BoxGeometry(3, 0.2, 2).translate(3, 0, 0);
  const g = mergeGeometries([body, wing]);
  const model = new THREE.Group();
  model.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial()));
  return model;
};
const toUnit = new THREE.Matrix4().makeScale(0.1, 0.1, 0.1);
const WING = { box: [0.15, -0.05, -0.15, 0.5, 0.05, 0.15], root: [0.15, 0, 0], seam: [1, 0, 0], at: [0.3, 0, 0] };

describe('createCutter', () => {
  it('takes a part’s triangles off the ship and gives them to the piece', () => {
    const model = ship();
    const shared = model.children[0].geometry;
    const before = shared.index.count / 3;
    const cut = createCutter(model, toUnit, { length: 10 });
    const piece = cut.cut(WING.box, WING);
    expect(piece.children).toHaveLength(1);
    const taken = piece.children[0].children[0].geometry.index.count / 3;
    expect(taken).toBe(12); // (the wing box's twelve)
    expect(cut.left()).toBe(before - 12);
    expect(model.children[0].geometry.index.count / 3).toBe(before - 12);
    // the model every ship shares is left whole
    expect(shared.index.count / 3).toBe(before);
    // its own material, then the torn edge's soot and glow layers (vertex colours: no shader of their own)
    expect(piece.userData.materials.length).toBe(3);
    expect(piece.userData.materials[0].side).toBe(THREE.DoubleSide);
    const glow = piece.userData.materials[2];
    glow.userData.setHeat(2, new THREE.Color(1, 0.5, 0.2));
    expect(glow.color.r).toBeCloseTo(2, 6);
    expect(piece.children[0].children).toHaveLength(3);
  });

  it('never takes a triangle twice, and gives nothing for an empty box', () => {
    const cut = createCutter(ship(), toUnit);
    cut.cut(WING.box, WING);
    expect(cut.cut(WING.box, WING)).toBeNull();
    expect(cut.cut([2, 2, 2, 3, 3, 3], WING)).toBeNull();
    const rest = cut.cut([-1, -1, -1, 1, 1, 1], { ...WING, at: [0, 0, 0] });
    expect(rest.children[0].children[0].geometry.index.count / 3).toBe(12);
    expect(cut.left()).toBe(0);
  });

  it('sets the piece about the collider’s middle', () => {
    const piece = createCutter(ship(), toUnit).cut(WING.box, WING);
    // (the piece keeps the mesh's vertices and draws only its own triangles: the middle of those)
    const g = piece.children[0].children[0].geometry;
    const pos = g.attributes.position;
    const b = new THREE.Box3();
    for (const i of g.index.array) b.expandByPoint(new THREE.Vector3().fromBufferAttribute(pos, i));
    const mid = b.getCenter(new THREE.Vector3()).applyMatrix4(piece.children[0].matrix);
    expect(mid.x).toBeCloseTo(0, 6);
    expect(mid.y).toBeCloseTo(0, 6);
  });
});
