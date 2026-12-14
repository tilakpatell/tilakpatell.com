// A figure's skin, posed without the scene graph (lane FL6, Task 2:
// docs/superpowers/plans/2026-12-14-engine-floor-laneFL6-figures.md). Its
// bones are wherever its animator moves them (lib/three/animator.js, or any
// mixer); one pass a frame turns their local transforms, parent first, into
// the rows the GPU skins with, so nothing walks them as part of a scene.
//
// flatten(model, mesh) → flat: the nodes from the model's children down to
//   each of mesh.skeleton's bones, parent first, with each one's parent in
//   the list (-1: the model itself), and each bone's inverse bind folded
//   with the mesh's bind matrix. `mesh` is a SkinnedMesh under `model`,
//   bound in three's default (attached) mode.
// solve(flat, out, at = 0) → out: for every bone j, its row at
//   at + j * 12: the top three rows of
//     (the bone's matrix relative to the model) × boneInverse_j × bindMatrix
//   so a vertex skinned by these lands where three's SkinnedMesh puts it,
//   relative to the model: the model's own world matrix places it. Makes no
//   garbage.
// ROW: the floats a bone takes (three rows of four).

import * as THREE from 'three';

export const ROW = 12;

export function flatten(model, mesh) {
  if (!mesh?.isSkinnedMesh) throw new Error('flatten: not a SkinnedMesh');
  if (mesh.bindMode !== THREE.AttachedBindMode) throw new Error('flatten: only attached binding');
  const bones = mesh.skeleton.bones;
  // every node between the model and a bone, each listed once, parents first
  const index = new Map();
  const nodes = [];
  const parent = [];
  const visit = (o) => {
    if (o === model || index.has(o)) return;
    if (!o.parent) throw new Error('flatten: a bone not under the model');
    visit(o.parent);
    index.set(o, nodes.length);
    parent.push(o.parent === model ? -1 : index.get(o.parent));
    nodes.push(o);
  };
  for (const b of bones) visit(b);
  const inverse = new Float32Array(bones.length * 16);
  const m = new THREE.Matrix4();
  bones.forEach((b, j) => {
    m.multiplyMatrices(mesh.skeleton.boneInverses[j], mesh.bindMatrix);
    m.toArray(inverse, j * 16);
  });
  return {
    nodes,
    parent: Int32Array.from(parent),
    boneAt: Int32Array.from(bones.map((b) => index.get(b))),
    inverse,
    bones: bones.length,
    // (the pass's own matrices, kept: a frame makes none)
    rel: nodes.map(() => new THREE.Matrix4()),
    _m: new THREE.Matrix4(),
    _i: new THREE.Matrix4(),
  };
}

const local = (node, into) => (node.matrixAutoUpdate ? into.compose(node.position, node.quaternion, node.scale) : into.copy(node.matrix));

export function solve(flat, out, at = 0) {
  const { nodes, parent, rel, boneAt, inverse, _m, _i } = flat;
  for (let i = 0; i < nodes.length; i++) {
    const p = parent[i];
    if (p < 0) local(nodes[i], rel[i]);
    else rel[i].multiplyMatrices(rel[p], local(nodes[i], _m));
  }
  for (let j = 0; j < flat.bones; j++) {
    _m.multiplyMatrices(rel[boneAt[j]], _i.fromArray(inverse, j * 16));
    const e = _m.elements; // (column-major)
    const o = at + j * ROW;
    for (let r = 0; r < 3; r++) {
      out[o + r * 4] = e[r];
      out[o + r * 4 + 1] = e[r + 4];
      out[o + r * 4 + 2] = e[r + 8];
      out[o + r * 4 + 3] = e[r + 12];
    }
  }
  return out;
}
