// A station’s baked light fetched (./lightmap.js applies it): its manifest,
// its rooms’ lightmaps and its second UV set, made ahead by
// scripts/station-bake.mjs under public/bake/stations/<id>/, through the
// site’s pool (lib/assetLoad: the bucket first where it holds the file). A
// station with no bake, or a page with no way to decode a picture, gets null
// and stays lit as it was. `window.__tpNoLightmaps = true` before a station is
// built leaves its bake out (a before for a picture).
//
//   loadBake(id, { load, decode }) → Promise<null | { range, zones: { [room]: { texture, meshes: [{ key, count, uv }] } } }>
//     load(path) → Promise<ArrayBuffer>; decode(bytes) → Promise<a THREE.Texture of the picture, its bytes as they are>

import * as THREE from 'three';
import { loadBytes } from '../../assetLoad';

const BASE = '/bake/stations';

async function decodeWebp(bytes) {
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' });
  const t = new THREE.Texture(bitmap);
  t.flipY = false;
  t.colorSpace = THREE.NoColorSpace;
  t.premultiplyAlpha = false;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export async function loadBake(id, { load = loadBytes, decode = decodeWebp } = {}) {
  if (globalThis.__tpNoLightmaps) return null;
  if (!decode || (decode === decodeWebp && typeof createImageBitmap === 'undefined')) return null;
  let manifest;
  try {
    manifest = JSON.parse(new TextDecoder().decode(await load(`${BASE}/${id}/manifest.json`)));
  } catch {
    return null;
  }
  const [uvBytes, ...pictures] = await Promise.all([load(`${BASE}/${id}/uv.bin`), ...Object.values(manifest.zones).map((z) => load(`${BASE}/${id}/${z.file}`))]);
  const uv = new Uint16Array(uvBytes);
  const textures = await Promise.all(pictures.map((b) => decode(b)));
  const zones = {};
  Object.entries(manifest.zones).forEach(([name, z], k) => {
    zones[name] = { texture: textures[k], meshes: z.meshes.map((m) => ({ key: m.key, count: m.count, uv: uv.subarray(m.at, m.at + m.count * 2) })) };
  });
  return { range: manifest.range, zones };
}
