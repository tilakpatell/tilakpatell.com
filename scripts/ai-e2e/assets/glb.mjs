// A shipped GLB's numbers, read as the site's loader reads it (meshopt
// decoded, every extension known), for the asset tests:
//
//   inspect(file) → { tris, bytes, textures: [{ mime, w, h }], maps: [{ slot, w, h }],
//       extensions, scenes, bbox: [x, y, z], meshopt }
//   (`maps`: each material's texture by its slot, `baseColor`, `normal`,
//   `metallicRoughness`, `occlusion` or `emissive`, a texture shared by
//   two materials in one slot counted once)

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import { statSync } from 'node:fs';
import { triangles } from '../../gen3d/budget.mjs';

let io;
async function reader() {
  if (!io) {
    await MeshoptDecoder.ready;
    io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  }
  return io;
}

const SLOTS = {
  baseColor: 'getBaseColorTexture',
  normal: 'getNormalTexture',
  metallicRoughness: 'getMetallicRoughnessTexture',
  occlusion: 'getOcclusionTexture',
  emissive: 'getEmissiveTexture',
};

function mapsOf(root) {
  const seen = new Set();
  const maps = [];
  for (const m of root.listMaterials()) {
    for (const [slot, get] of Object.entries(SLOTS)) {
      const t = m[get]();
      if (!t || seen.has(`${slot}:${t.getURI() || root.listTextures().indexOf(t)}`)) continue;
      seen.add(`${slot}:${t.getURI() || root.listTextures().indexOf(t)}`);
      const [w, h] = t.getSize() ?? [0, 0];
      maps.push({ slot, w, h });
    }
  }
  return maps;
}

export async function inspect(file) {
  const doc = await (await reader()).read(file);
  const root = doc.getRoot();
  const extensions = root.listExtensionsUsed().map((e) => e.extensionName);
  const scenes = root.listScenes();
  const { min, max } = getBounds(root.getDefaultScene() ?? scenes[0]);
  return {
    tris: triangles(doc),
    bytes: statSync(file).size,
    textures: root.listTextures().map((t) => {
      const [w, h] = t.getSize() ?? [0, 0];
      return { mime: t.getMimeType(), w, h };
    }),
    maps: mapsOf(root),
    extensions,
    scenes: scenes.length,
    bbox: max.map((v, i) => v - min[i]),
    meshopt: extensions.includes('EXT_meshopt_compression') || extensions.includes('KHR_meshopt_compression'),
  };
}
