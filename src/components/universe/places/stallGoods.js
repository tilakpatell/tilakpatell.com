// A station's stalls' goods, drawn (docks lane 4b): every crate spots.js's
// cratesOf stands before its stalls, one instanced box in its good's colour,
// so the whole station's are one draw, a dozen triangles a crate. Each face
// wears a crate's planks and frame (CRATE: a 32 × 32 map made here, its
// shades multiplying the good's colour), so a box reads as a crate. Lit by
// the inside's lights as the kit is; made with the inside, behind the lift,
// so its material is readied with the rest (dockScene.js).
//
//   createStallGoods(crates) → { mesh, dispose() } | null (no crates, nothing)
//     crates: cratesOf's [{ x, y, z, size, colour }], y its foot

import * as THREE from 'three';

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

export function createStallGoods(crates) {
  if (!crates?.length) return null;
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
