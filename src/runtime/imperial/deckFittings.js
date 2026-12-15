// The new rooms' fittings as models (public/models/gen3d/deck-imperial-*,
// made on the owner's desktop from the bridge's own chair and consoles as
// reference, credited with the generated models): an operator's seat, a
// gun-layer's laying yoke, a console handset, a capacitor. Each is drawn as
// one instanced mesh however many stand in a room, at its real size, in the
// cut its level takes. Additions to rooms added since the owner's; a room he
// made keeps its own.
//
//   FITTINGS: { [name]: { file, size: [axis, metres], turn } }   (pure)
//     size: the model's extent along one of its axes, in metres, which sets its scale;
//     turn: the yaw that faces the model the way the kit's own shape faced (a seat's sitter looks to −z)
//   fileOf(name, level) → the cut's address (pure)
//   scaleOf(name, extent) → the scale for a model whose own extent on its axis is `extent` (pure)
//   loadFittings(level) → Promise<{ has(name), put(name, x, y, z, yaw = 0), build(scene) → meshes, count(name), dispose() }>
//     put stands a fitting with its foot at (x, y, z); a model that will not load leaves `has` false,
//     and the room draws the kit's plain shape in its place

import * as T from 'three';
import { loadGLTF } from '../../lib/three/gltfCache';

const DIR = '/models/gen3d/deck-imperial-';
export const FITTINGS = Object.freeze({
  seat: Object.freeze({ file: 'operator-seat', size: Object.freeze(['y', 1.2]), turn: 0 }),
  yoke: Object.freeze({ file: 'laying-yoke', size: Object.freeze(['y', 1.08]), turn: 0 }),
  handset: Object.freeze({ file: 'console-handset', size: Object.freeze(['x', 0.22]), turn: 0 }),
  capacitor: Object.freeze({ file: 'capacitor', size: Object.freeze(['y', 2.7]), turn: 0 }),
});
const CUT = Object.freeze({ ultra: '.ultra', high: '.hq', mid: '', low: '.lo' });
export const fileOf = (name, level = 'high') => `${DIR}${FITTINGS[name].file}${CUT[level] ?? CUT.high}.glb`;
export const scaleOf = (name, extent) => (extent > 0 ? FITTINGS[name].size[1] / extent : 1);

export async function loadFittings(level = 'high') {
  const kinds = {};
  await Promise.all(Object.keys(FITTINGS).map(async (name) => {
    const gltf = await loadGLTF(fileOf(name, level)).catch(() => null) ?? await loadGLTF(fileOf(name, 'low')).catch(() => null);
    const root = gltf?.scene ?? gltf?.scenes?.[0];
    if (!root) return;
    root.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(root);
    const size = box.getSize(new T.Vector3());
    const k = scaleOf(name, size[FITTINGS[name].size[0]]);
    const mid = box.getCenter(new T.Vector3());
    // its foot on the deck, its middle over the spot, at its real size, turned to face as the room expects
    const fit = new T.Matrix4().makeRotationY(FITTINGS[name].turn).multiply(new T.Matrix4().makeScale(k, k, k)).multiply(new T.Matrix4().makeTranslation(-mid.x, -box.min.y, -mid.z));
    const parts = [];
    root.traverse((o) => { if (o.isMesh) parts.push({ geometry: o.geometry, material: o.material, matrix: fit.clone().multiply(o.matrixWorld) }); });
    kinds[name] = { parts, spots: [] };
  }));
  const place = new T.Matrix4();
  return {
    has: (name) => Boolean(kinds[name]),
    count: (name) => kinds[name]?.spots.length ?? 0,
    put(name, x, y, z, yaw = 0) {
      kinds[name]?.spots.push(new T.Matrix4().makeRotationY(yaw).setPosition(x, y, z));
    },
    build(scene) {
      const meshes = [];
      for (const [name, { parts, spots }] of Object.entries(kinds)) {
        if (!spots.length) continue;
        for (const part of parts) {
          const mesh = new T.InstancedMesh(part.geometry, part.material, spots.length);
          spots.forEach((spot, i) => mesh.setMatrixAt(i, place.multiplyMatrices(spot, part.matrix)));
          mesh.name = `fitting-${name}`;
          mesh.userData.fitting = name;
          mesh.castShadow = mesh.receiveShadow = true;
          scene.add(mesh);
          meshes.push(mesh);
        }
      }
      return meshes;
    },
    dispose() {},
  };
}
