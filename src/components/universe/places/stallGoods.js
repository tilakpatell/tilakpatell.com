// A station's stalls' goods, drawn (docks lane 4b): every crate spots.js's
// cratesOf stands before its stalls, in its good's colour. Since lane 4e each
// is the kit's own crate (kitCrate.js: the MegaKit's small crate, its trim
// sheets at the tier's cut), tinted by its good, a little turned so a stack
// isn't drawn with a ruler: one instanced mesh a part of it (two or three
// draws for the whole station). Where the kit isn't in, a box wearing a
// crate's planks and frame (a 32 × 32 map made here, its shades multiplying
// the good's colour), one draw. Lit by the inside's lights as the kit is;
// made with the inside, behind the lift, so its materials are readied with
// the rest (dockScene.js).
//
//   createStallGoods(crates, { crate? }) → { mesh, dispose() } | null (no crates, nothing)
//     crates: cratesOf's [{ x, y, z, size, colour }], y its foot
//     crate: kitCrate.js's cutCrate (its parts are the goods' own from here, disposed with them); none: the box
//     mesh: the box's InstancedMesh, or a group of the crate's

import * as THREE from 'three';
import { tinted } from './kitCrate';

// a crate's face, in shades of grey: a dark frame round it, planks across it, a brace corner to corner
const SIDE = 32;
export function crateFace(n = SIDE) {
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const frame = x < 3 || y < 3 || x >= n - 3 || y >= n - 3;
      const brace = Math.abs(x - y) < 2;
      const seam = y % 8 === 0;
      const v = frame || brace ? 120 : seam ? 175 : 235 - ((x * 7 + y * 3) % 5) * 4;
      data.set([v, v, v, 255], (y * n + x) * 4);
    }
  return data;
}

// (a crate's turn about its foot, from its place in the list: a few degrees either way)
const TWIST = 0.14;
export const twistOf = (i) => (((i * 7919) % 13) / 12 - 0.5) * 2 * TWIST;

function kitGoods(crates, crate) {
  const group = new THREE.Group();
  group.name = 'stall-goods';
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const c = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);
  const across = Math.max(crate.size[0], crate.size[2]);
  const meshes = crate.parts.map(({ geometry, material }) => {
    const mesh = new THREE.InstancedMesh(geometry, tinted(material), crates.length);
    mesh.name = 'stall-goods-crate';
    crates.forEach((k, i) => {
      const scale = k.size / across;
      mesh.setMatrixAt(i, m.compose(p.set(k.x, k.y, k.z), q.setFromAxisAngle(up, twistOf(i)), s.set(scale, (k.size / crate.size[1]) * 0.98, scale)));
      mesh.setColorAt(i, c.set(k.colour));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  });
  return {
    mesh: group,
    dispose() {
      group.removeFromParent();
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.material.dispose();
        mesh.dispose();
      }
    },
  };
}

export function createStallGoods(crates, { crate = null } = {}) {
  if (!crates?.length) return null;
  if (crate?.parts?.length) return kitGoods(crates, crate);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const map = new THREE.DataTexture(crateFace(), SIDE, SIDE, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.75, metalness: 0.1 });
  const mesh = new THREE.InstancedMesh(geo, mat, crates.length);
  mesh.name = 'stall-goods';
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  crates.forEach((k, i) => {
    mesh.setMatrixAt(i, m.makeScale(k.size, k.size, k.size).setPosition(k.x, k.y + k.size / 2, k.z));
    mesh.setColorAt(i, c.set(k.colour));
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  return {
    mesh,
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      map.dispose();
      mat.dispose();
      mesh.dispose();
    },
  };
}
