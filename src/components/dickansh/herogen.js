// The party's Meshy models (scripts/meshy-party.mjs, cut by scripts/gen3d:
// public/models/gen3d/party-<name>[.hq|.lo].glb, the cut the tier wants),
// each made one geometry and one material, stood on the ground at y 0,
// centred over the origin, facing +z, at the size it's asked for, so a
// caller can instance it as it pleases.
//
// fitTo({ min, max }, { height, length, turn }) → { scale, offset: [x, y, z], turn } (pure, tested)
//   the scale and shift that stand a box of that size on the ground, centred,
//   `height` tall (or `length` long, along z) after a turn of `turn` about y
// loadModel(name, { detail, height, length, turn }) → Promise<{ geometry, material, size } | null>
//   null where it can't be had (no network, a test): the caller keeps its stand-in

import * as THREE from 'three';
import { loadGltf } from '../../lib/three/gltf';
import { gen3dUrl } from '../../lib/three/gen3d';

export function fitTo({ min, max }, { height, length, turn = 0 } = {}) {
  // (the box after the turn: a half turn swaps the ends, a quarter turn swaps x and z)
  const quarter = Math.abs(Math.round(turn / (Math.PI / 2))) % 2 === 1;
  const along = quarter ? max[0] - min[0] : max[2] - min[2];
  const tall = max[1] - min[1];
  const scale = height ? height / tall : length ? length / along : 1;
  // (where the middle is once turned and scaled; then set down at y 0)
  const cx = (min[0] + max[0]) / 2;
  const cz = (min[2] + max[2]) / 2;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const x = (c * cx + s * cz) * scale;
  const z = (-s * cx + c * cz) * scale;
  return { scale, offset: [-x, -min[1] * scale, -z], turn };
}

export async function loadModel(name, { detail = 'high', height, length, turn = 0 } = {}) {
  if (typeof window === 'undefined') return null;
  const got = await loadGltf(gen3dUrl(name, detail)).catch(() => null);
  if (!got?.scene) return null;
  got.scene.updateMatrixWorld(true);
  let mesh = null;
  got.scene.traverse((o) => (mesh ??= o.isMesh ? o : null));
  if (!mesh) return null;
  const geometry = mesh.geometry.clone();
  // (meshopt keeps positions and normals as small integers under the node's scale: floats again, to move them)
  for (const name of ['position', 'normal']) {
    const a = geometry.attributes[name];
    if (!a || a.array instanceof Float32Array) continue;
    const out = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) out.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
    geometry.setAttribute(name, new THREE.BufferAttribute(out, 3));
  }
  geometry.applyMatrix4(mesh.matrixWorld);
  geometry.computeBoundingBox();
  const b = geometry.boundingBox;
  const fit = fitTo({ min: b.min.toArray(), max: b.max.toArray() }, { height, length, turn });
  geometry.rotateY(fit.turn).scale(fit.scale, fit.scale, fit.scale).translate(...fit.offset);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const size = geometry.boundingBox.getSize(new THREE.Vector3());
  return { geometry, material: mesh.material, size };
}
