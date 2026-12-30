// rocksPlaced.js on the node renderer: shared layout/track core in
// ../rocksPlacedCore.js; TSL vertex spin and node materials here.

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { attribute, cross, int, normalLocal, uniformArray } from 'three/tsl';
import { asNode, onPosition } from '../../../lib/three/hookNodes';
import { createPlacedRocksCore, trackTurn } from '../rocksPlacedCore';

export { trackTurn };

// v turned by the unit quaternion q (the GLSL’s rockTurn)
const rockTurn = (v, q) => v.add(cross(q.xyz, cross(q.xyz, v).add(q.w.mul(v))).mul(2.0));

// a copy of the part’s material as a node material, turned about the
// model’s origin by its size’s quaternion, vertex and normal alike
function turning(material, uTurn) {
  const copy = material.clone();
  let m = asNode(copy);
  // (a material three has no node twin for: a standard one in its colour)
  if (!m.isNodeMaterial) m = new MeshStandardNodeMaterial({ color: copy.color ?? 0xffffff, map: copy.map ?? null });
  m.userData = { ...m.userData, placedRock: { uTurn } };
  return onPosition(
    m,
    (position) => {
      const q = uTurn.element(int(attribute('aTrack', 'float').add(0.5))).toVar('rockQ');
      normalLocal.assign(rockTurn(normalLocal, q));
      return rockTurn(position, q);
    },
    'placed-rock-turn',
    { uTurn },
  );
}

const BACKEND = {
  makeTurns(sizes) {
    const list = sizes.map(() => new THREE.Vector4(0, 0, 0, 1));
    // (one array node for every part: update writes the quaternions in place, the node reads them each render)
    return { list, handle: uniformArray(list, 'vec4') };
  },
  turning,
};

export function createPlacedRocks(opts) {
  return createPlacedRocksCore(opts, BACKEND);
}
