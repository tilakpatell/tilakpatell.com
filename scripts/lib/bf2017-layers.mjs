// A ship's layers through the space exporter (scripts/bf2017-space.mjs):
// its vertex colours (COLOR_n) and every UV set (TEXCOORD_n), which the
// game's material graph reads for its markings and its second detail set.
// glTF-Transform's prune() and surface-model's bareWhereUntextured() drop a
// UV set that no map binds at the moment they run, and the kit's shader-graph
// maps (GRAPH_MAPS) are bound before them only by material name: a part whose
// panel map is bound later, or never, went out with no UVs at all (the
// Venator's served cut, 12 of 14 primitives with UVs, 2026-12-15). The max
// cut is simplified by nothing, so it keeps them all; a capped cut still
// drops them where nothing reads them, so the simplifier can fold across seams.
//
// LAYER: the attribute names kept
// layersOf(doc) → { prims, color, uv0, uv1 }: primitives with COLOR_0, with TEXCOORD_0, with TEXCOORD_1
// lostLayers(before, after) → [string]: one line for each kind of layer fewer primitives carry
// keepingPrune(keep), keepingBare(keep) → the exporter's two steps, layer-keeping when `keep`

import { prune } from '@gltf-transform/functions';
import { bareWhereUntextured } from './surface-model.mjs';

export const LAYER = /^(COLOR_\d+|TEXCOORD_\d+)$/;

export function layersOf(doc) {
  const out = { prims: 0, color: 0, uv0: 0, uv1: 0 };
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const p of mesh.listPrimitives()) {
      out.prims++;
      if (p.getAttribute('COLOR_0')) out.color++;
      if (p.getAttribute('TEXCOORD_0')) out.uv0++;
      if (p.getAttribute('TEXCOORD_1')) out.uv1++;
    }
  }
  return out;
}

// (counted as a share of the primitives, since join() merges primitives and
// the count of them falls without any layer going)
const share = (n, of) => (of ? n / of : 0);
export function lostLayers(before, after) {
  const out = [];
  const names = { color: 'vertex colours (COLOR_0)', uv0: 'UVs (TEXCOORD_0)', uv1: 'second UVs (TEXCOORD_1)' };
  for (const [k, name] of Object.entries(names)) {
    if (share(after[k], after.prims) + 1e-9 < share(before[k], before.prims)) out.push(`${name}: ${before[k]} of ${before.prims} primitives as read, ${after[k]} of ${after.prims} as written`);
  }
  return out;
}

// prune() that leaves every vertex attribute, or prune() as it is
export const keepingPrune = (keep) => (keep ? prune({ keepAttributes: true }) : prune());
// bareWhereUntextured() where a cut is simplified, nothing where it keeps its layers
export const keepingBare = (keep) => (keep ? () => {} : bareWhereUntextured());
