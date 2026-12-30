// The twin of ../spacePieces.js on the node renderer: shared tier/LOD/rock
// loader core in ../spacePiecesCore.js; node material and node rocks here.

import { MeshStandardNodeMaterial } from 'three/webgpu';
import { createRocks } from './rocks';
import { NEAR, TIERS, createSpacePiecesCore } from '../spacePiecesCore';

export { NEAR, TIERS };

const BACKEND = {
  StandardMat: MeshStandardNodeMaterial,
  createRocks,
};

export function createSpacePieces(sysId, opts) {
  return createSpacePiecesCore(sysId, opts, BACKEND);
}
