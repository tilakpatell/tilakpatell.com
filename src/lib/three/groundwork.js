// A world put on baked floor light in one call: Bruno Simon's grounding (his
// folio-2019, bruno-simon.com; docs/research/2026-10-06-bruno-simon-folio.md),
// for any world built in code. Shared logic lives in ./groundworkCore.js so
// groundworkNodes.js reaches no GLSL.
//
// groundWorld({ renderer, scene, floor, area, sun, casters, skip, movers,
//   shade, bounce, height, tier, matcap, lights, auto, follow, keepShadows, sunPass })
//   → { bake(), rebake(sun), update(), track(object, size, opts),
//       untrack(object), blobs, mask, stats, dispose() }

import { BAKE_TIERS, bakeFloorTexture, heightFromPixels } from './grounding-bake';
import { bounce as bounceOn, createBlobShadows, floorShadow, setFloorMask, setFloorTime, standIn } from './grounding';
import { createGroundWorld, shouldRebake } from './groundworkCore';
import { matcapFor } from './matcap';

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
  canBake: (renderer) => Boolean(renderer.extensions?.has?.('EXT_color_buffer_float')),
};

export function groundWorld(opts = {}) {
  return createGroundWorld(DEPS, opts);
}
