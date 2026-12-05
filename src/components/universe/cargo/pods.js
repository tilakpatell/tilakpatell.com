// The hold on the hull: cargo canisters slung under the ship's belly, one for
// each quarter of the hold that's full (podsFor), so a laden ship looks it.
// They hang from the ship's pivot (it banks and pitches with them), sized and
// placed from the hull's own bounds, which are measured again whenever the
// ship or its model changes (a stand-in, then its model put on). One
// InstancedMesh of PODS, two draws (the drum and its lit band, cargo/draw.js's
// canister), none while the hold is empty.
//
// PODS: the most slung; podsFor(fill) → how many for a hold that full (0 … 1)
// podPlaces(box) → [{ at: [x, y, z], r, len }]: where each hangs, from the hull's bounds in its pivot's
//   space ({ min, max }; the ship's nose is −z), in the order they're filled
// createHullPods() → { set(model, fill), dispose() }: model is the scene's ship model (its `pivot`)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hot } from '../../../lib/three/canvasTexture';
import { PALETTE } from '../palette';

export const PODS = 4;
export const podsFor = (fill) => (fill > 0 ? Math.min(PODS, Math.ceil(Math.min(1, fill) * PODS - 1e-9)) : 0);

export function podPlaces({ min, max }) {
  const w = max[0] - min[0];
  const h = max[1] - min[1];
  const l = max[2] - min[2];
  const len = l * 0.24;
  const r = Math.min(w * 0.09, h * 0.22, len * 0.32);
  const y = min[1] + r * 0.35; // (tucked up under the belly, a little of it hidden by it)
  const midX = (min[0] + max[0]) / 2;
  const back = min[2] + l * 0.62; // (behind the middle: the weight under the engines, not the nose)
  const fore = min[2] + l * 0.36;
  const x = w * 0.2;
  return [
    { at: [midX - x, y, back], r, len },
    { at: [midX + x, y, back], r, len },
    { at: [midX - x, y, fore], r, len },
    { at: [midX + x, y, fore], r, len },
  ];
}

const box = new THREE.Box3();
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2); // (the drum lies along the hull)
const p = new THREE.Vector3();
const s = new THREE.Vector3();

export function createHullPods() {
  const drum = new THREE.CylinderGeometry(1, 1, 1, 12, 1).toNonIndexed();
  const band = new THREE.CylinderGeometry(1.06, 1.06, 0.22, 12, 1, true).toNonIndexed();
  const mesh = new THREE.InstancedMesh(mergeGeometries([drum, band], true), [new THREE.MeshStandardMaterial({ color: PALETTE.bone.hex, roughness: 0.55, metalness: 0.55 }), new THREE.MeshBasicMaterial({ color: hot(PALETTE.sun.hex, 1.9), toneMapped: false })], PODS);
  drum.dispose();
  band.dispose();
  mesh.name = 'cargo-pods';
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  let on = null; // (the pivot they hang from)
  let measured = null; // (what the bounds were measured on: the pivot and its children's count)
  let places = null;
  let shown = -1;

  const measure = (pivot) => {
    mesh.removeFromParent(); // (the hull alone: not the pods themselves)
    pivot.updateWorldMatrix(true, true);
    box.makeEmpty();
    const inv = m4.copy(pivot.matrixWorld).invert();
    pivot.traverse((o) => {
      if (!o.isMesh || !o.geometry || o.visible === false) return;
      o.geometry.boundingBox ?? o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).applyMatrix4(inv);
      box.union(b);
    });
    pivot.add(mesh);
    places = box.isEmpty() ? null : podPlaces({ min: box.min.toArray(), max: box.max.toArray() });
    measured = { pivot, n: pivot.children.length };
    shown = -1;
  };

  return {
    set(model, fill) {
      const pivot = model?.pivot ?? null;
      if (pivot !== on) {
        mesh.removeFromParent();
        on = pivot;
        measured = null;
        if (pivot) pivot.add(mesh);
      }
      if (!pivot) return;
      // (measured again when its model is put on: the pivot's children change)
      if (!measured || measured.pivot !== pivot || measured.n !== pivot.children.length) measure(pivot);
      const n = places ? podsFor(fill) : 0;
      if (n === shown) return;
      shown = n;
      for (let i = 0; i < n; i++) {
        const c = places[i];
        mesh.setMatrixAt(i, m4.compose(p.set(...c.at), q, s.set(c.r, c.len, c.r)));
      }
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      for (const m of mesh.material) m.dispose();
      mesh.dispose();
    },
  };
}
