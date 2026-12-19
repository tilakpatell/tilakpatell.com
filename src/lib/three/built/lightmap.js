// A station’s light that does not move, baked ahead (scripts/station-bake.mjs,
// Blender’s Cycles) and read here: a lightmap a room, in its own second UV
// set. What it holds is the light the room’s live lamps do not give: every
// bounce of every source (the room’s own lamps, the sun in through the mouth
// and the glass, the light bars and panels) and the direct light of whatever
// has no live lamp (the bars, the coves, the screens, the next room’s lamps
// through a door). The room’s live lamps and the sun still give their direct
// light, their shadows and their highlights, so a ship or a person standing
// in the room is lit and shadowed as before. A baked material takes its
// diffuse fill from the lightmap in place of the room’s cube (./room.js reads
// the define); the cube stays its reflection.
//
//   meshKeys(zone) → [{ mesh, key, i }]: every mesh under a room’s group in the order it was built, keyed
//     `<room>:<i>`, the bake’s names and the runtime’s alike
//   lightmapKind(mesh, { moved, left }) → 'lm' (stands still, opaque, lit: takes a lightmap) | 'occluder'
//     (opaque and lit, but it moves or is not the room’s: it blocks and bounces light in the bake, takes none) |
//     'emitter' (opaque and unlit: a light bar, a panel; its colour is light in the bake) | null (seen through,
//     added, or not a mesh the bake reads)
//   RGBM: the range a lightmap’s texel is stored in; encodeRGBM(r, g, b) → [r, g, b, m] bytes, decodeRGBM(bytes) →
//     [r, g, b] irradiance (W/m², three’s units: a white wall under it is irradiance / π bright): the square
//     root stored, so the dark end keeps its steps
//   applyLightmaps(zones, bake) → how many meshes took one: bake = { range, zones: { [room]: { texture,
//     meshes: [{ key, count, uv: Uint16Array (two a vertex, 0 … 65535 over the atlas) }] } } }. A mesh whose
//     vertex count is not the bake’s (the room built otherwise since) is left as it was.

import * as THREE from 'three';

export const RGBM = 64;

export function meshKeys(zone) {
  const out = [];
  let i = 0;
  zone.group.traverse((o) => {
    if (!o.isMesh) return;
    out.push({ mesh: o, key: `${zone.name}:${i}`, i });
    i++;
  });
  return out;
}

export function lightmapKind(mesh, { moved = false, left = false } = {}) {
  if (!mesh.isMesh || mesh.isInstancedMesh || mesh.isSkinnedMesh || !mesh.visible) return null;
  const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const m = list[0];
  if (!m || list.some((x) => x.transparent || x.opacity < 1 || x.transmission > 0 || x.alphaTest > 0 || (x.blending ?? THREE.NormalBlending) !== THREE.NormalBlending)) return null;
  if (m.isMeshBasicMaterial) return 'emitter';
  if (!m.isMeshStandardMaterial) return null;
  return moved || left ? 'occluder' : 'lm';
}

export function encodeRGBM(r, g, b, range = RGBM) {
  const x = [r, g, b].map((v) => Math.min(1, Math.sqrt(Math.max(0, v) / range)));
  const m = Math.max(Math.ceil(Math.max(...x) * 255) / 255, 1 / 255);
  return [...x.map((v) => Math.round((v / m) * 255)), Math.round(m * 255)];
}

export function decodeRGBM(bytes, range = RGBM) {
  const m = bytes[3] / 255;
  return [0, 1, 2].map((k) => ((bytes[k] / 255) * m) ** 2 * range);
}

export function applyLightmaps(zones, bake) {
  let n = 0;
  for (const [name, z] of Object.entries(bake.zones ?? {})) {
    const zone = zones[name];
    if (!zone || !z.texture) continue;
    const want = new Map(z.meshes.map((m) => [m.key, m]));
    const tex = z.texture;
    tex.channel = 1;
    tex.colorSpace = THREE.NoColorSpace;
    tex.flipY = false;
    const baked = new Set();
    const seenGeo = new Set();
    const others = [];
    for (const { mesh, key } of meshKeys(zone)) {
      const row = want.get(key);
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (!row) {
        others.push(mesh);
        continue;
      }
      let g = mesh.geometry;
      if (g.index) g = g.toNonIndexed();
      else if (seenGeo.has(g)) g = g.clone();
      if (g.attributes.position.count !== row.count) {
        if (g !== mesh.geometry) g.dispose();
        others.push(mesh);
        continue;
      }
      seenGeo.add(g);
      g.setAttribute('uv1', new THREE.BufferAttribute(row.uv, 2, true));
      mesh.geometry = g;
      const take = (m) => {
        if (m.lightMap === tex) return m;
        // (a material another room’s lightmap took already: a copy of it, this room’s)
        const own = m.lightMap ? zone.own(Object.assign(m.clone(), { lightMap: null })) : m;
        own.lightMap = tex;
        own.lightMapIntensity = 1;
        own.defines = { ...own.defines, LIGHTMAP_RGBM: f(bake.range ?? RGBM) };
        own.needsUpdate = true;
        baked.add(own);
        return own;
      };
      mesh.material = Array.isArray(mesh.material) ? mats.map(take) : take(mesh.material);
      n++;
    }
    // (a mesh of the room that took no lightmap but shares a material with one that did: its own copy, unbaked)
    const plain = new Map();
    for (const mesh of others) {
      const swap = (m) => {
        if (!baked.has(m)) return m;
        if (!plain.has(m)) {
          const c = m.clone();
          c.lightMap = null;
          c.defines = { ...c.defines };
          delete c.defines.LIGHTMAP_RGBM;
          c.userData = { ...c.userData, shared: false };
          plain.set(m, zone.own(c));
        }
        return plain.get(m);
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
    }
  }
  return n;
}

const f = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);
