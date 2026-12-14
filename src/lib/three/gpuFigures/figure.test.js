import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bend, fixtureFigure } from './fixture';
import { frameWalk, relTo, skinFigure } from './figure';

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
    const skin = skinFigure(model);
    expect(model.visible).toBe(false);
    const batches = holder.children.filter((o) => o.isInstancedMesh);
    expect(batches).toHaveLength(1);
    skin.draw();
    expect(batches[0].count).toBe(1);
  });

  it('stops every walk at the model (always): a bone’s matrix only when asked', () => {
    const { scene, model, bones } = placed();
    skinFigure(model);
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
    skinFigure(model, { walk: 'frame' });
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
    const skin = skinFigure(model);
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
    const skin = skinFigure(model);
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
    expect(skinFigure(new THREE.Group())).toBe(null);
    const { model } = placed();
    const skin = skinFigure(model);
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
