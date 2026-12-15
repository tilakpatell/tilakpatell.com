// A copy of the same fighter the Imperial hangar draws. Its original
// faces +z in metres and its two engine lights live in that same frame.
// Fit the hull alone before adding the exhaust (as on the map).
import * as THREE from 'three';
import { HULLS, MAP_METRE } from '../../../../data/hulls';
import { cloneScene, loadGLTF } from '../../../../lib/three/gltfCache';
import { imperialHull, lightImperial } from '../../../../lib/three/imperial';
import { disposeTree } from '../../../../lib/three/renderer';
import { dressShip } from '../../../../lib/three/shipLook';

export async function loadFighter(load = loadGLTF) {
  const file = imperialHull('tie');
  const gltf = await load(file.url) ?? await load(imperialHull('tie', 'far').url);
  if (!gltf) return null;
  const model = dressShip(cloneScene(gltf));
  const box = new THREE.Box3().setFromObject(model);
  const group = new THREE.Group();
  group.name = 'flight-tie';
  model.position.sub(box.getCenter(new THREE.Vector3()));
  group.add(model);
  group.scale.setScalar(HULLS.tie.metres * MAP_METRE / Math.max(1e-6, box.max.z - box.min.z));
  group.rotation.y = Math.PI + file.nose;
  const engines = lightImperial('tie', model);
  return {
    kind: 'tie', group,
    park(on) {
      if (engines) engines.visible = !on;
    },
    dispose: () => disposeTree(group, { keepShared: true }),
  };
}
