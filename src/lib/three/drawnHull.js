// A hull for the hits made from what is drawn: the triangles of a model’s
// solid meshes, in the frame the model sits in, handed to
// lib/combat/hulls.js. A ship with no shapes of its own (a ship built in
// code, a model nobody made a hull file for) is then hit where it is seen and
// not on a ball round its middle. What counts as solid: a mesh that is
// shown, in a material that writes depth and isn’t a glow (additive, or
// nearly clear): an engine’s flare, a light’s halo and a beam are not
// hull. A sprite, a line and points never are. A mesh marked
// `userData.noHull` is left out whatever it wears.
//
//   solid(mesh) → whether its triangles count
//   drawnTriangles(root, { scale = 1, own = true }) → { positions, indices } |
//     null: every solid mesh under `root` (an instanced one’s every copy, a
//     LOD’s nearest level only), carried into the frame `root` sits in (its
//     own place, turn and scale applied), times `scale`; with `own` false,
//     into root’s own frame (its place, turn and scale left out: for a ship
//     flying, whose group is wherever the ship is); null when there is
//     nothing solid
//   drawnHull(root, { scale, own, maxTris, name, property }) → Hull | null
//   drawnPose(group, scale, out, prev) → the pose a drawn group stands at
//     (lib/combat/pose.js’s { at0, at1, basis, scale }): its place and turn
//     as it is drawn this frame, in its parent’s frame, at `scale` (the size
//     the hull’s unit frame is drawn at). A hull tested at it is hit where
//     the model is seen, whatever flies the model. `out` is reused when
//     given; `prev` ({ x, y, z }) is where it was a frame ago, so a ship
//     crossing a bolt’s path between two frames is still met.

import * as THREE from 'three';
import { hullFromTriangles } from '../combat/hulls';

const glow = (m) => !m || m.visible === false || m.blending === THREE.AdditiveBlending || m.depthWrite === false || (m.transparent && (m.opacity ?? 1) < 0.35);

export function solid(o) {
  if (!o.isMesh || !o.geometry?.attributes?.position || o.userData?.noHull) return false;
  return !(Array.isArray(o.material) ? o.material.every(glow) : glow(o.material));
}

const M = new THREE.Matrix4();
const INV = new THREE.Matrix4();
const INST = new THREE.Matrix4();
const V = new THREE.Vector3();

export function drawnTriangles(root, { scale = 1, own = true } = {}) {
  root.updateWorldMatrix(true, true);
  root.updateMatrix();
  INV.copy(root.matrixWorld).invert();
  const positions = [];
  const indices = [];
  const add = (mesh, matrix) => {
    const pos = mesh.geometry.attributes.position;
    const base = positions.length / 3;
    for (let i = 0; i < pos.count; i++) {
      V.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      positions.push(V.x * scale, V.y * scale, V.z * scale);
    }
    const idx = mesh.geometry.index;
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i + 2 < n; i += 3) for (let k = 0; k < 3; k++) indices.push(base + (idx ? idx.getX(i + k) : i + k));
  };
  const walk = (o) => {
    if (o.visible === false) return;
    if (solid(o)) {
      // (root’s own matrix ×) the mesh’s place under root
      M.multiplyMatrices(INV, o.matrixWorld);
      if (own) M.premultiply(root.matrix);
      if (o.isInstancedMesh) {
        const each = M.clone();
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, INST);
          add(o, INST.premultiply(each));
        }
      } else add(o, M);
    }
    // (a LOD holds every level as a child: only the nearest is the ship)
    if (o.isLOD) {
      const near = o.levels[0]?.object;
      if (near) walk(near);
      return;
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
  return indices.length ? { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) } : null;
}

export function drawnHull(root, { scale = 1, own = true, maxTris = 1500, name = 'hull', property = 0 } = {}) {
  const t = drawnTriangles(root, { scale, own });
  return t ? hullFromTriangles(t.positions, t.indices, { maxTris, name, property }) : null;
}

export function drawnPose(group, scale, out = { at0: [0, 0, 0], at1: [0, 0, 0], basis: new Float32Array(9), scale: 1 }, prev = null) {
  const { x, y, z, w } = group.quaternion;
  const p = group.position;
  out.at0[0] = out.at1[0] = p.x;
  out.at0[1] = out.at1[1] = p.y;
  out.at0[2] = out.at1[2] = p.z;
  if (prev) {
    out.at0[0] = prev.x;
    out.at0[1] = prev.y;
    out.at0[2] = prev.z;
  }
  const b = out.basis;
  // the turned x, y and z axes, a column each
  b[0] = 1 - 2 * (y * y + z * z);
  b[1] = 2 * (x * y + z * w);
  b[2] = 2 * (x * z - y * w);
  b[3] = 2 * (x * y - z * w);
  b[4] = 1 - 2 * (x * x + z * z);
  b[5] = 2 * (y * z + x * w);
  b[6] = 2 * (x * z + y * w);
  b[7] = 2 * (y * z - x * w);
  b[8] = 1 - 2 * (x * x + y * y);
  out.scale = scale;
  return out;
}
