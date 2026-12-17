// A still room's baked light put on it (./roomLight.js reads and checks the sheet; this loads the map and lays it
// on the room's still surfaces). It knows no ship or station: the caller gives the room's name, its folder, the
// room's scene and the detail level. Nothing happens when no sheet is published, when it is for another room,
// or when its signature is not the room as built: the room draws as it did, on live light alone.
//
//   stillMeshes(root) → [mesh]        what the bake lit: meshes that stand still and carry a second UV set
//                                      (not skinned, not a person, not marked `userData.moves`: a door's leaf)
//   signatureOfRoom(root) → hex        ./roomLight.js's signature of those meshes, in the room's frame
//   bakeRoom({ room, folder, root, level, fetchJson, loadMap }) → Promise<{ size, meshes } | null>
//
// What the map holds (assumed, 17 December: #3001 7796471224 for the hull, the rooms' own formats to come): the
// light the room's fittings bounce round it, linear, times the sheet's `range`. It goes on each still surface
// as three's `lightMap` on uv1, so it adds to the irradiance as a bounce does. The fittings' direct light, the
// star's light through the glass (not baked: the ship turns), the alarm's lamps, the people and the doors stay
// live. Each material it lays the map on is marked `userData.bakedLight` (the room's name), for the picture's
// occlusion and the room's own fill to stand down there, so no corner is shaded twice: not done yet (the
// line under docs/superpowers/left/universe/).
import * as T from 'three';
import { accepts, mapPath, readSheet, sheetPath, signatureOf, sizeFor } from './roomLight';

const moving = (o) => o.isSkinnedMesh || o.isInstancedMesh || o.userData?.moves || o.userData?.crew || o.parent?.name === 'deck-crew';

export function stillMeshes(root) {
  const out = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || moving(o) || !o.geometry?.attributes?.uv1) return;
    out.push(o);
  });
  return out;
}

const box = new T.Box3();
export function signatureOfRoom(root) {
  return signatureOf(stillMeshes(root).map((m) => {
    box.setFromObject(m, true);
    const g = m.geometry;
    return { name: m.name, vertices: g.attributes.position.count, indices: g.index?.count ?? 0, min: box.min.toArray(), max: box.max.toArray() };
  }));
}

const fetchJsonDefault = async (url) => {
  const r = await fetch(url);
  return r.ok ? r.json() : null;
};
// (the data is linear: no colour space, no premultiplying, glTF's orientation)
const loadMapDefault = async (url) => {
  const r = await fetch(url);
  if (!r.ok) return null;
  const image = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'none' });
  const tex = new T.Texture(image);
  tex.flipY = false;
  tex.colorSpace = T.NoColorSpace;
  tex.channel = 1;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
};

export async function bakeRoom({ room, folder, root, level, fetchJson = fetchJsonDefault, loadMap = loadMapDefault, url = (p) => p }) {
  let sheet = null;
  try {
    sheet = readSheet(await fetchJson(url(sheetPath(folder, room))), room);
  } catch {
    sheet = null;
  }
  // (a bake of another room, or of this one before it changed, would shade the wrong corners: refused)
  if (!sheet || !accepts(sheet, signatureOfRoom(root))) return null;
  const size = sizeFor(level, sheet.sizes);
  let map = null;
  try {
    map = await loadMap(url(mapPath(folder, room, size)));
  } catch {
    map = null;
  }
  if (!map) return null;
  map.channel = sheet.uv;
  const meshes = stillMeshes(root);
  const done = new Set();
  for (const mesh of meshes) {
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!m || done.has(m) || !('lightMap' in m)) continue;
      done.add(m);
      m.lightMap = map;
      m.lightMapIntensity = sheet.range;
      m.userData.bakedLight = room;
      m.needsUpdate = true;
    }
  }
  return { size, meshes: meshes.length, map };
}
