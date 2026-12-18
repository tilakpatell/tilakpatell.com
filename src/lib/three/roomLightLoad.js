// A still room's baked light put on it (./roomLight.js reads and checks the sheet; this signs the room as built,
// loads its second UV set and the map, and lays them on the meshes the bake lit). It knows no ship or station: the
// caller gives the room's name, its folder, the room's scene and the detail level. Nothing happens when no sheet is
// published or it is for another room; a mesh changed since the bake keeps its live light alone.
//
//   built(root) → [{ mesh, name, vertices, indices, copies }]   every mesh, in the order the room was built
//   bakeRoom({ room, folder, root, level, fetchJson, fetchBytes, loadMap, url }) →
//     Promise<{ size, meshes, refused, map } | null>   null with no sheet for this room; `meshes` lit (0: none),
//     `refused` the names of the bake's meshes changed or gone since
//
// The map holds the diffuse light of the room's own still fittings with two bounces (the bake's `bake: true`
// rows), stored as its square root over the room's range: the shader squares it back and adds it to the
// irradiance, as three's lightMap does. Each copy of a mesh has its own second UV set (the rooms are boxes
// stretched differently on each axis): a mesh drawn once takes its corners as `uv1`; an instanced one reads them
// in its vertex shader from the room's UV set as a data texture, at its copy's first corner (`lightMapFirst`, a
// number a copy) plus gl_VertexID. A lit mesh gets a geometry of its own that shares the room's corner arrays, so
// a geometry the tour shares between meshes is never written. Each material laid is a copy of the room's own,
// marked `userData.bakedLight` (the room's name). Specular, the star's light through the glass, the alarm, the
// people and the doors stay live; meshes the bake gives to probes are left as they are until the probes are read.
import * as T from 'three';
import { meshOf, sign } from '../light/roomSignature';
import { mapPath, match, readSheet, sheetPath, sizeFor, uvPath } from './roomLight';

export const UV_WIDTH = 4096; // the data texture's width: corner k is at (k mod width, k div width)

const skipLightmap = (o) => {
  for (let p = o; p; p = p.parent) if (p.userData?.outside || p.userData?.noLightmap) return true;
  return false;
};

export function built(root) {
  const out = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position || skipLightmap(o)) return;
    const g = o.geometry;
    out.push({ mesh: o, name: o.name, vertices: g.attributes.position.count, indices: g.index ? g.index.count : 0, copies: o.isInstancedMesh ? o.count : 1 });
  });
  return out;
}

const fetchJsonDefault = async (url) => {
  const r = await fetch(url);
  return r.ok ? r.json() : null;
};
const fetchBytesDefault = async (url) => {
  const r = await fetch(url);
  return r.ok ? r.arrayBuffer() : null;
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

// the room's second UV set as an integer texture, a corner a texel
export function uvTexture(uv) {
  const rows = Math.max(1, Math.ceil(uv.length / 2 / UV_WIDTH));
  const data = new Uint16Array(2 * UV_WIDTH * rows);
  data.set(uv);
  const tex = new T.DataTexture(data, UV_WIDTH, rows, T.RGIntegerFormat, T.UnsignedShortType);
  tex.internalFormat = 'RG16UI';
  tex.magFilter = tex.minFilter = T.NearestFilter;
  tex.generateMipmaps = false;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

// the square undone in the shader, and an instanced copy's own corners read from the room's UV set
function patch(material, uvTex) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_maps>',
      T.ShaderChunk.lights_fragment_maps.replace(
        'vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;',
        'vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapTexel.rgb * lightMapIntensity;',
      ),
    );
    if (uvTex) {
      shader.uniforms.roomUv = { value: uvTex };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nattribute float lightMapFirst;\nuniform highp usampler2D roomUv;`)
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>\n#ifdef USE_LIGHTMAP\n\tint roomCorner = int( lightMapFirst ) + gl_VertexID;\n\tvLightMapUv = vec2( texelFetch( roomUv, ivec2( roomCorner % ${UV_WIDTH}, roomCorner / ${UV_WIDTH} ), 0 ).rg ) / 65535.0;\n#endif`,
        );
    }
  };
  const key = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${key ? key() : ''}|roomLight${uvTex ? '|copies' : ''}`;
}

// a geometry of the mesh's own, sharing every array of the one it had
function ownGeometry(g) {
  const own = new T.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) own.setAttribute(name, a);
  own.setIndex(g.index);
  for (const { start, count, materialIndex } of g.groups) own.addGroup(start, count, materialIndex);
  own.boundingBox = g.boundingBox;
  own.boundingSphere = g.boundingSphere;
  own.drawRange = { ...g.drawRange };
  return own;
}

export async function bakeRoom({
  room,
  folder,
  root,
  level,
  fetchJson = fetchJsonDefault,
  fetchBytes = fetchBytesDefault,
  loadMap = loadMapDefault,
  url = (p) => p,
}) {
  let sheet = null;
  try {
    sheet = readSheet(await fetchJson(url(sheetPath(folder, room))), room);
  } catch {
    sheet = null;
  }
  if (!sheet) return null;
  const meshes = built(root);
  // (a mesh changed since the bake would be lit on the wrong corners: it keeps its live light)
  const { found, refused } = match(sheet, meshes, (at, hints) => sign(meshOf(meshes[at].mesh), hints));
  const lit = found.filter(({ row }) => row.takes === 'lightmap');
  const names = refused.map((r) => r.name);
  if (!lit.length) return { size: null, meshes: 0, refused: names, map: null };
  const size = sizeFor(level, sheet.sizes);
  let bytes = null,
    map = null;
  try {
    [bytes, map] = await Promise.all([fetchBytes(url(uvPath(folder, room))), loadMap(url(mapPath(folder, room, size)))]);
  } catch {
    return null;
  }
  if (!map || !bytes || bytes.byteLength !== 4 * sheet.corners) return null;
  const uv = new Uint16Array(bytes);
  map.channel = sheet.uv;
  const uvTex = lit.some(({ at }) => meshes[at].mesh.isInstancedMesh) ? uvTexture(uv) : null;
  const copies = new Map();
  const own = (m, instanced) => {
    const k = m.uuid + (instanced ? ':copies' : '');
    if (!copies.has(k)) {
      const c = m.clone();
      c.lightMap = map;
      c.lightMapIntensity = sheet.range;
      c.userData = { ...c.userData, bakedLight: room };
      patch(c, instanced ? uvTex : null);
      copies.set(k, c);
    }
    return copies.get(k);
  };
  for (const { at, row } of lit) {
    const { mesh } = meshes[at];
    const instanced = Boolean(mesh.isInstancedMesh);
    mesh.geometry = ownGeometry(mesh.geometry);
    if (instanced) {
      mesh.geometry.setAttribute(
        'lightMapFirst',
        new T.InstancedBufferAttribute(
          Float32Array.from({ length: row.copies }, (_, c) => row.first + c * row.vertices),
          1,
        ),
      );
    } else mesh.geometry.setAttribute('uv1', new T.BufferAttribute(uv.subarray(2 * row.first, 2 * (row.first + row.vertices)), 2, true));
    const take = (m) => (m && 'lightMap' in m ? own(m, instanced) : m);
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(take) : take(mesh.material);
  }
  return { size, meshes: lit.length, refused: names, map };
}
