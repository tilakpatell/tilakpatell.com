// A system's space level from Battlefront II (2017): shared tier/LOD/rock
// loader core in ./spacePiecesCore.js; classic material and rocks here.

import * as THREE from 'three';
import { createRocks } from './rocks';
import { NEAR, TIERS, createSpacePiecesCore } from './spacePiecesCore';

export { NEAR, TIERS };

const BACKEND = {
  StandardMat: THREE.MeshStandardMaterial,
  createRocks,
};

export function createSpacePieces(sysId, opts) {
  return createSpacePiecesCore(sysId, opts, BACKEND);
}
