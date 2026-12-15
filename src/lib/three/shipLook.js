// Every ship the site draws, dressed the one way: what its file holds bound,
// in the right colour space, sharp at a slant, casting and taking shadow, lit
// by the scene's own sky. It invents nothing: a layer the file lacks stays
// missing, and shipRow says so (docs/superpowers/evidence/ship-pbr/).
//
//   dressShip(root, { anisotropy = 16, envIntensity = 1, shadows = true }) → root
//     castShadow and receiveShadow on every mesh; colour and emissive maps sRGB, the
//     data maps (normal, roughness, metalness, occlusion) linear; every map's
//     anisotropy raised to `anisotropy` (the renderer's max: maxAnisotropy) and
//     mipmapped where it can be; the glTF ORM map bound as occlusion too when
//     the file packs it (red = occlusion) and binds no other; vertex colours
//     (COLOR_0) the file holds switched on; running lights (a glow, light or
//     engine material) emissive; the sky's light at `envIntensity`
//   shipRow(root) → { meshes, maps: { slot: px }, vertexColors, uv, shadows, envIntensity, missing: [slot] }
//   MAP_SLOTS: the slots a ship is held to (normal, roughness, metalness, base colour)

import * as THREE from 'three';

const COLOUR = ['map', 'plateColourMap', 'emissiveMap'];
const DATA = ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'clearcoatNormalMap'];
export const MAP_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap'];
const GLOW = /glow|light|engine|thrust|lamp/i;

const each = (root, fn) => root.traverse((o) => {
  if (o.isMesh && o.material) for (const m of [].concat(o.material)) fn(m, o);
});

function sharpen(t, space, anisotropy) {
  if (!t) return;
  if (t.colorSpace !== space) {
    t.colorSpace = space;
    t.needsUpdate = true;
  }
  if (t.anisotropy < anisotropy) {
    t.anisotropy = anisotropy;
    t.needsUpdate = true;
  }
  // (a compressed map carries its own mips; a plain one is given them)
  if (!t.isCompressedTexture && !t.mipmaps?.length && t.minFilter !== THREE.LinearMipmapLinearFilter) {
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.needsUpdate = true;
  }
}

export function dressShip(root, { anisotropy = 16, envIntensity = 1, shadows = true } = {}) {
  if (!root?.isObject3D) return root;
  root.userData.shipLook = { envIntensity, shadows };
  each(root, (m, o) => {
    o.castShadow = o.receiveShadow = shadows;
    for (const k of COLOUR) sharpen(m[k], THREE.SRGBColorSpace, anisotropy);
    for (const k of DATA) sharpen(m[k], THREE.NoColorSpace, anisotropy);
    // Light maps can be linear HDR or encoded colour. Keep the file's
    // colour space and UV channel, just as we keep a separate AO set.
    if (m.lightMap) sharpen(m.lightMap, m.lightMap.colorSpace, anisotropy);
    // Only a declared ORM texture has occlusion in its red channel.
    if (!m.aoMap && m.roughnessMap && m.roughnessMap === m.metalnessMap && m.roughnessMap.userData?.orm) {
      m.aoMap = m.roughnessMap;
      m.needsUpdate = true;
    }
    if (o.geometry?.attributes?.color && !m.vertexColors && m.userData?.vertexColors !== false) {
      m.vertexColors = true;
      m.needsUpdate = true;
    }
    if ('envMapIntensity' in m) m.envMapIntensity = envIntensity;
    if (!m.userData?.hull && GLOW.test(m.name ?? '') && m.emissive && !m.emissiveMap && m.emissive.getHex() === 0 && m.toneMapped !== false) {
      m.emissive.copy(m.color);
      m.emissiveIntensity = Math.max(m.emissiveIntensity ?? 1, 2.5);
    }
  });
  return root;
}

export function shipRow(root) {
  const maps = {};
  let meshes = 0;
  let shadows = true;
  let vertexColors = false;
  let uv = true;
  let envIntensity = null;
  root.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    shadows &&= o.castShadow && o.receiveShadow;
    vertexColors ||= Boolean(o.geometry?.attributes?.color);
    uv &&= Boolean(o.geometry?.attributes?.uv);
  });
  each(root, (m) => {
    for (const k of [...COLOUR, ...DATA, 'lightMap']) {
      const img = m[k]?.image;
      const px = Math.max(img?.width ?? 0, img?.height ?? 0);
      if (m[k]) maps[k] = Math.max(maps[k] ?? 0, px);
    }
    envIntensity ??= m.envMapIntensity ?? null;
  });
  return { meshes, maps, vertexColors, uv, shadows: meshes > 0 && shadows, envIntensity, missing: MAP_SLOTS.filter((k) => !(k in maps)) };
}
