// A body from the 2017 game, brought in whole: its mesh, skeleton and every map
// it binds embedded into one GLB, each map taken at the fullest resolution on
// this PC. The game's export (C:\Users\tilak\Downloads\BF2_Extract\web) binds
// its maps by relative path and caps them at 2,048 px; D:\BF2_Assets holds the
// same maps at the game's own size (masters/ for colour and packed data,
// derived/textures/ for the rebuilt normals and the occlusion-roughness-metal
// maps). Both folders are only read. The result stays in lab/people/game/ (the
// game's own files are never committed: docs/assets/battlefront-2017.md).
//
//   node scripts/houdini/world/people/game.mjs <path under web/models/characters/, no .glb> <out.glb>
//   e.g. npc/creatures/bantha/bantha_01/bantha_01_mesh lab/people/game/bantha.glb
//
//   fullest(uri, roots) → the first of the candidates that exists: derived, then masters, then the export (pure but for existsSync)

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const EXPORT = 'C:/Users/tilak/Downloads/BF2_Extract/web';
export const ASSETS = 'D:/BF2_Assets';

// a map's path under textures/ (as the export's URI ends), and where each copy of it may be
export function candidates(rel) {
  const plain = rel.replace(/__normal\.png$/, '.png').replace(/__orm_[0-9a-f]+\.png$/, '.png');
  return [join(ASSETS, 'derived', 'textures', rel), join(ASSETS, 'masters', rel), join(ASSETS, 'masters', plain), join(EXPORT, 'textures', rel)];
}
export const fullest = (rel, exists = existsSync) => candidates(rel).find((p) => exists(p)) ?? null;
const underTextures = (uri) => decodeURIComponent(uri).replace(/\\/g, '/').replace(/^(\.\.\/)+/, '').replace(/^textures\//, '');

export async function bring(path, out) {
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  const src = join(EXPORT, 'models', 'characters', `${path}.glb`);
  const glb = readFileSync(src);
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8'));
  const missing = [];
  // every external image read from its fullest copy and embedded, so the GLB stands alone
  const images = (json.images ?? []).map((img) => {
    if (!img.uri || img.uri.startsWith('data:')) return null;
    const rel = underTextures(img.uri);
    const file = fullest(rel) ?? (existsSync(resolve(dirname(src), img.uri)) ? resolve(dirname(src), img.uri) : null);
    if (!file) missing.push(rel);
    return file;
  });
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const binChunk = glb.subarray(20 + glb.readUInt32LE(12) + 8);
  const resources = {};
  (json.buffers ?? []).forEach((b, i) => {
    if (b.uri) resources[b.uri] = readFileSync(resolve(dirname(src), b.uri));
    else if (i === 0) resources['@glb.bin'] = binChunk;
  });
  json.images?.forEach((img, i) => {
    if (images[i]) {
      img.uri = `img${i}.png`;
      resources[img.uri] = readFileSync(images[i]);
    }
  });
  const doc = await io.readJSON({ json, resources });
  for (const t of doc.getRoot().listTextures()) t.setURI('');
  await io.write(out, doc);
  return { images: images.filter(Boolean), missing };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [path, out] = process.argv.slice(2);
  bring(path, out)
    .then(({ images, missing }) => {
      for (const f of images) console.log(`map  ${f.replace(/\\/g, '/')}`);
      for (const f of missing) console.log(`MISSING  ${f}`);
      console.log(out);
    })
    .catch((e) => {
      console.error(e.message);
      process.exit(1);
    });
}
