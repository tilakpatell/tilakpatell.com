// groundwork.js for a 'nodes' world: the same groundWorld, on
// groundingNodes' hooks, groundingBakeNodes' bake and matcapNodes' matcaps;
// the scene's classic materials are swapped for their node twins first
// (hookNodes' twinScene), so the hooks change what is drawn. Shared logic
// lives in ./groundworkCore.js (free of GLSL).

import { BAKE_TIERS, bakeFloorTexture, heightFromPixels } from './groundingBakeNodes';
import { bounce as bounceOn, createBlobShadows, floorShadow, setFloorMask, setFloorTime, standIn } from './groundingNodes';
import { createGroundWorld, shouldRebake } from './groundworkCore';
import { twinScene } from './hookNodes';
import { matcapFor } from './matcapNodes';

export { shouldRebake };

const DEPS = {
  BAKE_TIERS,
  bakeFloorTexture,
  heightFromPixels,
  bounceOn,
  createBlobShadows,
  floorShadow,
  setFloorMask,
  setFloorTime,
  standIn,
  matcapFor,
  canBake: (renderer) => typeof renderer.readRenderTargetPixelsAsync === 'function',
  prepareScene: twinScene,
};

export function groundWorld(opts = {}) {
  return createGroundWorld(DEPS, opts);
}
