// A still room's baked light put on it (./roomLight.js reads and checks the sheet; this signs the room as built,
// loads the map and lays it on the meshes the bake lit). It knows no ship or station: the caller gives the room's
// name, its folder, the room's scene and the detail level. Nothing happens when no sheet is published, when it is
// for another room, or when the room is not the room baked: the room draws as it did, on live light alone.
//
//   built(root) → [{ mesh, name, vertices, signature, count }]   every mesh, in the order the room was built
//   bakeRoom({ room, folder, root, level, fetchJson, loadMap, url }) → Promise<{ size, meshes, map } | null>
//
// The map holds the diffuse light of the room's own still fittings with two bounces (the bake's `bake: true`
// rows), stored as its square root over the room's range: the shader squares it back and adds it to the
// irradiance, as three's lightMap does. An instanced mesh's copies each read their own rectangle of the atlas
// (`lightMapST`, a per-copy vec4: uv1 · st.xy + st.zw). Specular, the star's light through the glass, the alarm,
// the people and the doors stay live. Each material laid is a copy of the room's own, marked
// `userData.bakedLight` (the room's name). Meshes the bake gives to probes (`takes: 'probes'`) are left as they
// are until the probes are read.
import * as T from 'three';
import { hashFloats, mapPath, match, readSheet, sheetPath, sizeFor } from './roomLight';

export function built(root) {
  const out = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const pos = o.geometry.attributes.position;
    const arrays = [pos.array, new Float32Array(o.matrixWorld.elements)];
    if (o.isInstancedMesh) arrays.push(o.instanceMatrix.array);
    out.push({ mesh: o, name: o.name, vertices: pos.count, signature: hashFloats(arrays), count: o.isInstancedMesh ? o.count : 1 });
  });
  return out;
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
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
};

// the square undone in the shader, and each copy's place in the atlas
function patch(material, instanced) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', T.ShaderChunk.lights_fragment_maps.replace(
        'vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;',
        'vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapTexel.rgb * lightMapIntensity;',
      ));
    if (instanced) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 lightMapST;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_LIGHTMAP\n\tvLightMapUv = vLightMapUv * lightMapST.xy + lightMapST.zw;\n#endif');
    }
  };
  const key = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${key ? key() : ''}|roomLight${instanced ? '|st' : ''}`;
}

export async function bakeRoom({ room, folder, root, level, fetchJson = fetchJsonDefault, loadMap = loadMapDefault, url = (p) => p }) {
  let sheet = null;
  try {
    sheet = readSheet(await fetchJson(url(sheetPath(folder, room))), room);
  } catch {
    sheet = null;
  }
  const meshes = built(root);
  // (a bake of another room, or of this one before it changed, would light the wrong corners: refused)
  const found = sheet && match(sheet, meshes);
  if (!found) return null;
  const size = sizeFor(level, sheet.sizes);
  let map = null;
  try {
    map = await loadMap(url(mapPath(folder, room, size)));
  } catch {
    map = null;
  }
  if (!map) return null;
  map.channel = sheet.uv;
  const copies = new Map();
  const own = (m, instanced) => {
    const k = m.uuid + (instanced ? ':st' : '');
    if (!copies.has(k)) {
      const c = m.clone();
      c.lightMap = map;
      c.lightMapIntensity = sheet.range;
      c.userData = { ...c.userData, bakedLight: room };
      patch(c, instanced);
      copies.set(k, c);
    }
    return copies.get(k);
  };
  let laid = 0;
  for (const { at, row } of found) {
    if (row.takes !== 'lightmap') continue;
    const { mesh } = meshes[at];
    if (!mesh.geometry.attributes.uv1) continue;
    const instanced = Boolean(row.st);
    if (instanced) mesh.geometry.setAttribute('lightMapST', new T.InstancedBufferAttribute(new Float32Array(row.st.flat()), 4));
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => (m && 'lightMap' in m ? own(m, instanced) : m)) : mesh.material && 'lightMap' in mesh.material ? own(mesh.material, instanced) : mesh.material;
    laid++;
  }
  return { size, meshes: laid, map };
}
