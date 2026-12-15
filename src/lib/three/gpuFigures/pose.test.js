import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bend, fixtureFigure } from './fixture';
import { ROW, flatten, shareTree, solve } from './pose';

// three's own: the model placed, the graph walked, the skeleton updated; a
// bone's skinning matrix (bone world × inverse bind) folded with the bind matrix
const threes = (model, mesh, j) => {
  model.updateMatrixWorld(true);
  mesh.skeleton.update();
  return new THREE.Matrix4().fromArray(mesh.skeleton.boneMatrices, j * 16).multiply(mesh.bindMatrix);
};
// ours: the model's world matrix × the solved row (made a matrix again)
const ours = (model, rows, j) => {
  const r = rows.subarray(j * ROW, j * ROW + ROW);
  const m = new THREE.Matrix4().set(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], 0, 0, 0, 1);
  model.updateWorldMatrix(true, false);
  return m.premultiply(model.matrixWorld);
};
const close = (a, b) => a.elements.every((v, i) => Math.abs(v - b.elements[i]) < 1e-5);

describe('solve', () => {
  it('poses every bone as three’s SkinnedMesh does, at many poses and places', () => {
    const { model, mesh, bones } = fixtureFigure({ segments: 5 });
    const flat = flatten(model, mesh);
    const rows = new Float32Array(flat.bones * ROW);
    const holder = new THREE.Group();
    holder.add(model);
    for (const t of [0, 0.4, 1.7, 3.3, 5.9]) {
      bend(bones, t);
      model.position.set(Math.sin(t) * 3, 0.2 * t, -t);
      model.rotation.set(0, t, 0.1);
      model.scale.setScalar(1 + 0.1 * t);
      holder.position.set(1, 0, 2);
      solve(flat, rows);
      for (let j = 0; j < flat.bones; j++) expect(close(ours(model, rows, j), threes(model, mesh, j))).toBe(true);
    }
  });

  it('writes at an offset and leaves the rest alone', () => {
    const { model, mesh } = fixtureFigure({ segments: 2 });
    const flat = flatten(model, mesh);
    const out = new Float32Array(flat.bones * ROW * 2).fill(7);
    solve(flat, out, flat.bones * ROW);
    expect([...out.subarray(0, flat.bones * ROW)].every((v) => v === 7)).toBe(true);
    expect([...out.subarray(flat.bones * ROW)].some((v) => v !== 7)).toBe(true);
  });

  it('lists the armature before the bones, parents first', () => {
    const { model, mesh } = fixtureFigure({ segments: 3 });
    const flat = flatten(model, mesh);
    expect(flat.tree.nodes.length).toBe(5); // (the armature and four bones)
    expect(flat.tree.parent[0]).toBe(-1);
    for (let i = 1; i < flat.tree.nodes.length; i++) expect(flat.tree.parent[i]).toBeLessThan(i);
  });

  it('makes no matrices a frame', () => {
    const { model, mesh, bones } = fixtureFigure();
    const flat = flatten(model, mesh);
    const rows = new Float32Array(flat.bones * ROW);
    let made = 0;
    const had = THREE.Matrix4.prototype.clone;
    const was = flat.tree.rel.length;
    THREE.Matrix4.prototype.clone = function () {
      made++;
      return had.call(this);
    };
    try {
      for (let i = 0; i < 10; i++) {
        bend(bones, i);
        solve(flat, rows);
      }
    } finally {
      THREE.Matrix4.prototype.clone = had;
    }
    expect(made).toBe(0);
    expect(flat.tree.rel.length).toBe(was);
  });

  it('walks a model’s bones once a frame for all the meshes sharing a tree', () => {
    const { model, mesh, bones } = fixtureFigure({ segments: 4 });
    const twin = new THREE.SkinnedMesh(mesh.geometry, mesh.material);
    model.add(twin);
    twin.bind(mesh.skeleton, mesh.bindMatrix);
    const tree = shareTree();
    const a = flatten(model, mesh, tree);
    const b = flatten(model, twin, tree);
    expect(tree.nodes.length).toBe(flatten(model, mesh).tree.nodes.length); // (each node listed once)
    const rows = new Float32Array(a.bones * ROW);
    const alone = new Float32Array(a.bones * ROW);
    let walked = 0;
    for (const t of [0.3, 2.1]) {
      bend(bones, t);
      tree.solved = false;
      const before = walked;
      const compose = THREE.Matrix4.prototype.compose;
      THREE.Matrix4.prototype.compose = function (...x) {
        walked++;
        return compose.apply(this, x);
      };
      try {
        solve(a, rows);
        solve(b, rows);
      } finally {
        THREE.Matrix4.prototype.compose = compose;
      }
      expect(walked - before).toBe(tree.nodes.length);
      solve(flatten(model, twin), alone);
      expect(Array.from(rows)).toEqual(Array.from(alone));
    }
    expect(() => flatten(new THREE.Group(), mesh, tree)).toThrow();
  });

  it('refuses what it can’t pose', () => {
    expect(() => flatten(new THREE.Group(), new THREE.Mesh())).toThrow();
    const { model, mesh } = fixtureFigure();
    mesh.bindMode = THREE.DetachedBindMode;
    expect(() => flatten(model, mesh)).toThrow();
  });
});
