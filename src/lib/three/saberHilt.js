// A saber's hilt from a file: the two fighters' hilts modelled by hand in
// Blender (scripts/blender/saber-hilts.py, packed by scripts/saber-hilts.mjs
// into public/models/seven-forms/hilt-*.glb), seated on the blade's own root
// (lib/three/saberBlade.js) in place of the hilt it turns from lathed
// profiles. A file holds its hilt along +y in metres, its origin at the
// hilt's middle, with an empty node `emitter` at the mouth the blade leaves
// from. Seated, that node stands where the machined hilt's shroud has its rim
// (HILT_RIM above the blade root's origin), so the blade, which starts at
// BLADE.emitterOrigin, leaves from inside the file's emitter well with nothing
// behind the mouth; and the file's controls (the button and the clamp's
// lever, toward +z in the file) are turned to +x, where the machined hilt has
// its box, so the grip's palm frame lays the two hilts the same way round.
//
//   HILT_RIM: m above the blade root's origin the file's `emitter` node is seated at
//   HILT_TURN: radians the file is turned about its length as it is seated
//   HILTS: { vader, duelist } each fighter's hilt file, from the site's root
//   seatHilt(model, { scale }) → Group | null   the file's scene, seated (null: it has no `emitter` node)
//   loadHilt(url, { load, copy }) → Promise<Group | null>   fetched once a url (the site's GLTF cache), seated
//     on a copy a call (cloneScene: geometry and maps the cache's, materials its own); null when the file did
//     not come or has no `emitter`
//   dropHilt(seated): out of its parent, its own materials freed; the cache's geometry and maps kept

import * as T from 'three';
import { cloneScene, loadGLTF } from './gltfCache';

export const HILT_RIM = 0.0068;
export const HILT_TURN = Math.PI / 2;
export const HILTS = Object.freeze({
  vader: 'models/seven-forms/hilt-vader.glb',
  duelist: 'models/seven-forms/hilt-duelist.glb',
});

const _at = new T.Vector3();

export function seatHilt(model, { scale = 1 } = {}) {
  if (!model) return null;
  model.updateMatrixWorld(true);
  const emitter = model.getObjectByName('emitter');
  if (!emitter) return null;
  // (the model stands alone, so its world is its parent's frame: moved by the gap from its emitter to the rim)
  _at.setFromMatrixPosition(emitter.matrixWorld);
  model.position.add(new T.Vector3(-_at.x, HILT_RIM - _at.y, -_at.z));
  const turn = new T.Group();
  turn.name = 'hilt-file';
  turn.rotation.y = HILT_TURN;
  turn.scale.setScalar(scale);
  turn.add(model);
  model.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  return turn;
}

export async function loadHilt(url, { load = loadGLTF, copy = cloneScene } = {}) {
  if (!url) return null;
  let gltf = null;
  try {
    gltf = await load(url);
  } catch {
    return null;
  }
  if (!gltf?.scene) return null;
  return seatHilt(copy(gltf));
}

export function dropHilt(seated) {
  if (!seated) return;
  seated.removeFromParent();
  seated.traverse((o) => {
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) m.dispose();
  });
}
