// The X-wing's wings put on pivots of their own, from today's file (lib/flight/foilSplit.js splits it by where each
// face lies; lib/flight/foils.js says where each wing turns and how far). The model's own meshes keep the hull's
// faces; each wing's faces go to a new mesh that shares the vertices and the material, hung on its wing's pivot.
// The pivots sit on the model's root, in the file's own frame: a pivot at the hinge, turned about z, and under it a
// node back at the file's origin, so a wing's mesh keeps the place its file gave it. Shut, every face is where the
// file has it. Nothing is copied but the index lists; the models lane's cut (#3001, 7800807672) will make this go.
//
// rigFoils(model, { hinge, inner }) → { pivots, meshes, pose(open), nodeAt(at) }
//   inner(material): whether a mesh is in the wings' own material, whose pieces inside the hull are the wings' inner
//   halves: they turn with their wings where the hinge is inboard of the root (hinge.x under FOIL_INSIDE), and stay
//   with the hull where it is at the root
//   pivots: the four, named as shipParts.js's parts (`foil-upper-port` …), in foils.js's FOILS order
//   meshes: the wings' new meshes (userData.foil: its wing's id; userData.moves: the engine bank gives each its own frame)
//   pose(open): the wings at open, 0 shut … 1 open
//   nodeAt(at): the pivot a place in the file's frame rides on (a nozzle's middle), or null for the hull's

import * as THREE from 'three';
import { FOIL_INSIDE, INNER, facesOf, splitByFoil } from '../flight/foilSplit';
import { HINGE, foilAngle, foilsFor } from '../flight/foils';

export function rigFoils(model, { hinge = HINGE, inner = () => false } = {}) {
  const halves = hinge.x < FOIL_INSIDE;
  const foils = foilsFor(hinge);
  model.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const pivots = foils.map((f) => {
    const pivot = new THREE.Group();
    pivot.name = f.part;
    pivot.userData.foil = f.id;
    pivot.position.set(...f.hinge);
    const back = new THREE.Group();
    back.position.set(-f.hinge[0], -f.hinge[1], -f.hinge[2]);
    pivot.add(back);
    return pivot;
  });
  const meshes = [];
  const found = [];
  model.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry?.attributes?.position && !o.geometry.groups?.length) found.push(o);
  });
  for (const o of found) {
    const rel = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const g = o.geometry;
    // (read as numbers in the file's units: a compressed file's positions may be packed, normalized or interleaved)
    const pa = g.attributes.position;
    const positions = new Float32Array(pa.count * 3);
    for (let i = 0; i < pa.count; i++) {
      positions[i * 3] = pa.getX(i);
      positions[i * 3 + 1] = pa.getY(i);
      positions[i * 3 + 2] = pa.getZ(i);
    }
    const index = g.index?.array ?? null;
    const owner = splitByFoil(positions, index, { matrix: rel.elements, inner: [o.material].flat().some((m) => inner(m)) });
    for (let f = 0; f < owner.length; f++) if (owner[f] >= INNER) owner[f] = halves ? owner[f] - INNER : -1;
    if (!owner.some((p) => p >= 0)) continue;
    const big = g.attributes.position.count > 65535;
    const part = (faces) => {
      const out = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(g.attributes)) out.setAttribute(name, a);
      out.setIndex(new THREE.BufferAttribute(big ? faces : Uint16Array.from(faces), 1));
      return out;
    };
    const hull = facesOf(owner, index, -1);
    o.geometry = part(hull);
    if (!hull.length) o.visible = false;
    foils.forEach((f, k) => {
      const faces = facesOf(owner, index, k);
      if (!faces.length) return;
      const w = new THREE.Mesh(part(faces), o.material);
      w.name = `${o.name}|${f.part}`;
      w.matrixAutoUpdate = false;
      w.matrix.copy(rel);
      w.castShadow = o.castShadow;
      w.receiveShadow = o.receiveShadow;
      w.renderOrder = o.renderOrder;
      w.userData.foil = f.id;
      w.userData.moves = true;
      pivots[k].children[0].add(w);
      meshes.push(w);
    });
  }
  for (const p of pivots) model.add(p);
  return {
    pivots,
    meshes,
    pose(open) {
      const a = foilAngle(open);
      foils.forEach((f, k) => {
        pivots[k].rotation.z = f.axis[2] * a;
      });
    },
    nodeAt([x, y]) {
      if (Math.abs(x) <= FOIL_INSIDE) return null;
      return pivots[(x > 0 ? 0 : 2) + (y >= 0 ? 0 : 1)];
    },
  };
}
