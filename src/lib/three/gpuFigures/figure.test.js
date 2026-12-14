import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bend, fixtureFigure } from './fixture';
import { frameWalk, relTo, skinFigure } from './figure';
import { withSkin } from './skin';
import { ROW, flatten, solve } from './pose';

const placed = () => {
  const scene = new THREE.Scene();
  const holder = new THREE.Group();
  holder.position.set(2, 0, -1);
  scene.add(holder);
  const f = fixtureFigure({ segments: 3 });
  holder.add(f.model);
  return { scene, holder, ...f };
};
const tip = (bones) => bones[bones.length - 1];

describe('skinFigure', () => {
  it('draws the figure by batches beside its model, the model hidden', () => {
    const { holder, model } = placed();
    const skin = skinFigure(model, { skin: withSkin });
    expect(model.visible).toBe(false);
    const batches = holder.children.filter((o) => o.isInstancedMesh);
    expect(batches).toHaveLength(1);
    skin.draw();
    expect(batches[0].count).toBe(1);
  });

  it('stops every walk at the model (always): a bone’s matrix only when asked', () => {
    const { scene, model, bones } = placed();
    skinFigure(model, { skin: withSkin });
    scene.updateMatrixWorld(true);
    const was = tip(bones).matrixWorld.clone();
    bend(bones, 2);
    scene.updateMatrixWorld(true);
    expect(tip(bones).matrixWorld.equals(was)).toBe(true); // (not walked)
    tip(bones).updateWorldMatrix(true, false);
    expect(tip(bones).matrixWorld.equals(was)).toBe(false); // (made when asked)
  });

  it('on frame, stops only the frame’s walk: a walk the game asks for still makes the bones', () => {
    const { scene, holder, model, bones } = placed();
    const undo = frameWalk(scene);
    skinFigure(model, { walk: 'frame', skin: withSkin });
    scene.updateMatrixWorld(true);
    const was = tip(bones).matrixWorld.clone();
    bend(bones, 2);
    scene.updateMatrixWorld(true); // (the frame's)
    expect(tip(bones).matrixWorld.equals(was)).toBe(true);
    holder.updateMatrixWorld(true); // (the game's own)
    expect(tip(bones).matrixWorld.equals(was)).toBe(false);
    undo();
  });

  it('hangs a prop on a bone, carried with it however the figure is drawn', () => {
    const { scene, model, bones } = placed();
    const skin = skinFigure(model, { skin: withSkin });
    const prop = new THREE.Object3D();
    skin.attach(tip(bones), prop);
    bend(bones, 1.3);
    skin.draw();
    scene.updateMatrixWorld(true);
    const want = tip(bones).getWorldPosition(new THREE.Vector3());
    const got = prop.getWorldPosition(new THREE.Vector3());
    expect(got.distanceTo(want)).toBeLessThan(1e-5);
  });

  it('draws a cut swapped onto its bones anew', () => {
    const { holder, model, mesh } = placed();
    const skin = skinFigure(model, { skin: withSkin });
    const fresh = new THREE.SkinnedMesh(mesh.geometry.clone(), mesh.material);
    mesh.parent.add(fresh);
    fresh.bind(mesh.skeleton, mesh.bindMatrix);
    mesh.removeFromParent();
    skin.draw();
    const batches = holder.children.filter((o) => o.isInstancedMesh);
    expect(batches).toHaveLength(1);
    expect(batches[0].geometry).toBe(fresh.geometry);
  });

  it('is nothing for what it can’t draw, and gives the model back its walk', () => {
    expect(skinFigure(new THREE.Group(), { skin: withSkin })).toBe(null);
    const { model } = placed();
    const skin = skinFigure(model, { skin: withSkin });
    expect(Object.hasOwn(model, 'updateMatrixWorld')).toBe(true);
    skin.dispose();
    expect(Object.hasOwn(model, 'updateMatrixWorld')).toBe(false);
  });
});

describe('relTo', () => {
  it('is a node’s matrix relative to the model, from the locals up', () => {
    const { model, bones } = placed();
    bend(bones, 0.7);
    model.updateMatrixWorld(true);
    const want = model.matrixWorld.clone().invert().multiply(tip(bones).matrixWorld);
    const got = relTo(model, tip(bones), new THREE.Matrix4());
    expect(got.elements.every((v, i) => Math.abs(v - want.elements[i]) < 1e-6)).toBe(true);
  });
});

describe('skinFigure, as the galaxy surface’s crew needs it', () => {
  it('culls a batch as its mesh was culled, by the bounds given it', () => {
    const { model, mesh, holder } = placed();
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 1.2);
    mesh.frustumCulled = true;
    skinFigure(model, { skin: withSkin });
    const batch = holder.children.find((o) => o.isInstancedMesh);
    expect(batch.frustumCulled).toBe(true);
    expect(batch.boundingSphere.radius).toBe(1.2);
    expect(batch.boundingSphere).not.toBe(mesh.boundingSphere);
  });

  it('calls the mesh’s own onBeforeRender as its batch is drawn', () => {
    const { model, mesh, holder } = placed();
    const seen = [];
    mesh.onBeforeRender = function (renderer, scene, camera, geometry, material) {
      seen.push([this, geometry, material]);
    };
    skinFigure(model, { skin: withSkin });
    const batch = holder.children.find((o) => o.isInstancedMesh);
    batch.onBeforeRender({}, null, null, batch.geometry, batch.material, null);
    expect(seen).toEqual([[mesh, mesh.geometry, mesh.material]]);
  });

  it('draws anew when a mesh is given another material (a dress put on it)', () => {
    const { model, mesh, holder } = placed();
    const skin = skinFigure(model, { skin: withSkin });
    const was = holder.children.find((o) => o.isInstancedMesh);
    const dress = new THREE.MeshStandardMaterial({ color: 0x884422 });
    mesh.material = dress;
    skin.draw();
    const now = holder.children.find((o) => o.isInstancedMesh);
    expect(now).not.toBe(was);
    expect(was.parent).toBe(null);
    expect(now.material.color.getHex()).toBe(0x884422);
    expect(now.material).not.toBe(dress); // (a material it doesn't own is cloned for the batch)
  });
});

describe('skinFigure on frame', () => {
  it('is drawn by the frame’s walk, after whatever posed it, and not before', () => {
    const { scene, holder, model, mesh, bones } = placed();
    const undo = frameWalk(scene);
    let palette = null;
    skinFigure(model, { walk: 'frame', skin: (m, p) => ((palette = p), m) });
    const batch = holder.children.find((o) => o.isInstancedMesh);
    const rows = palette.data;
    const draw = () => batch.onBeforeRender({}, scene, null, batch.geometry, batch.material, null);
    const posed = () => Array.from(solve(flatten(model, mesh), new Float32Array(mesh.skeleton.bones.length * ROW)));
    const ours = () => Array.from(rows.subarray(0, mesh.skeleton.bones.length * ROW));
    expect(batch.count).toBe(1);
    const first = ours();
    bend(bones, 0.6);
    holder.updateMatrixWorld(true); // (the game's own walk: not the frame's)
    draw();
    expect(ours()).toEqual(first); // (nothing owed: not drawn anew)
    bend(bones, 1.1); // (posed after the update, as an arm laid on a gun is)
    scene.updateMatrixWorld(); // (the frame's)
    expect(ours()).toEqual(first); // (owed, not yet solved: the batch isn't drawn yet)
    draw();
    expect(ours()).toEqual(posed());
    const solved = ours();
    bend(bones, 2.2);
    draw(); // (a second pass, a shadow's, the same frame: solved once)
    expect(ours()).toEqual(solved);
    undo();
  });

  it('places a prop’s carrier from its bone whenever it’s asked', () => {
    const { model, bones } = placed();
    const skin = skinFigure(model, { walk: 'frame', skin: withSkin });
    const gun = new THREE.Object3D();
    skin.attach(tip(bones), gun);
    bend(bones, 2.4); // (no walk, no draw since)
    const want = tip(bones).getWorldPosition(new THREE.Vector3());
    expect(gun.getWorldPosition(new THREE.Vector3()).distanceTo(want)).toBeLessThan(1e-5);
  });
});
