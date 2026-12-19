// A still room's baked light, read and checked (pure: no three.js). A room baked ahead of time on the owner's
// desktop (scripts/room-light-bake.mjs, Blender's Cycles, from the room's export) is published as a sheet, its
// second UV set and a map a size, flat in the rooms' folder. It knows no ship or station: the caller names the
// room and its folder, and hands in what it built. ./roomLightLoad.js puts the map on the room's surfaces.
//
// The format (#3001: 7800610912, 7800807008, and way 1 of 7801529752):
//   <folder>/<room>-light.json   { room, range, sizes, metresPerTexel, corners, meshes: [{ name, vertices, indices,
//                                  copies, signature, hints, takes: 'lightmap' | 'probes', first? }] }, the meshes in
//                                  the order the tour builds them, each signed at export by
//                                  src/lib/light/roomSignature.js from the tour's own numbers
//   <folder>/<room>-uv1.bin      the second UV set: two unsigned 16-bit numbers a corner (u, v over 65,535, glTF's
//                                  orientation), `corners` of them, each lit copy's corners in order; a lit mesh's
//                                  copy c starts at first + c × vertices. The rooms are boxes stretched differently
//                                  on each axis by their copies, so each copy has its own
//   <folder>/<room>-light-<size>.webp   lossless RGB, linear, no alpha: the diffuse light from the room's own
//                                  `bake: true` fittings with two bounces, stored as sqrt(light / range), so
//                                  light = texel² × range
//   <folder>/<room>-probes.bin   an L1 grid for what takes no lightmap: not read yet
//
//   SIZES                                    the level's size, when the room has it (the same bake, smaller)
//   sheetPath(folder, room), uvPath(folder, room), mapPath(folder, room, size)
//   readSheet(json, room) → sheet | null     a sheet of this shape for this room, else null
//   sizeFor(level, sizes) → size | null      the level's size, else the largest under it, else the smallest
//   match(sheet, built, signOf) → { found: [{ at, row }], refused: [row] }   each of the sheet's meshes found among
//                                            the meshes built ({ name, vertices, indices, copies }), in order, skipping
//                                            what the bake left out (a person, a door's leaf); found when signOf(at,
//                                            row.hints) is its signature, else refused: a mesh changed since the
//                                            bake keeps its live light and the rest of the room its baked light
//   decode(texel, range) → light             the stored value undone

export const SIZES = Object.freeze({ ultra: 4096, high: 2048, mid: 2048, low: 1024 });
const ALLOWED = new Set([4096, 2048, 1024]);
const TAKES = new Set(['lightmap', 'probes']);

const at = (folder, file) => `/${String(folder).replace(/^\/+|\/+$/g, '')}/${file}`;
export const sheetPath = (folder, room) => at(folder, `${room}-light.json`);
export const uvPath = (folder, room) => at(folder, `${room}-uv1.bin`);
export const mapPath = (folder, room, size) => at(folder, `${room}-light-${size}.webp`);

const count = (n) => Number.isInteger(n) && n >= 0;
const rowOk = (m, corners) =>
  m &&
  typeof m.name === 'string' &&
  count(m.vertices) &&
  count(m.indices) &&
  count(m.copies) &&
  m.copies > 0 &&
  typeof m.signature === 'string' &&
  /^[0-9a-f]{8}$/.test(m.signature) &&
  Array.isArray(m.hints) &&
  m.hints.every(count) &&
  TAKES.has(m.takes) &&
  (m.takes !== 'lightmap' || (count(m.first) && m.first + m.copies * m.vertices <= corners));

export function readSheet(json, room) {
  if (!json || typeof json !== 'object' || json.room !== room) return null;
  const { range, corners } = json;
  if (!(Number.isFinite(range) && range > 0) || !count(corners)) return null;
  const sizes = Array.isArray(json.sizes) ? json.sizes : [];
  if (!sizes.length || !sizes.every((s) => ALLOWED.has(s))) return null;
  const meshes = Array.isArray(json.meshes) ? json.meshes : [];
  if (!meshes.length || !meshes.every((m) => rowOk(m, corners))) return null;
  return { room, range, sizes: [...sizes], metresPerTexel: json.metresPerTexel ?? null, corners, uv: 1, meshes };
}

export function sizeFor(level, sizes) {
  if (!sizes?.length) return null;
  const want = SIZES[level] ?? SIZES.high;
  const under = sizes.filter((s) => s <= want);
  return under.length ? Math.max(...under) : Math.min(...sizes);
}

const same = (b, row) => b.name === row.name && b.vertices === row.vertices && b.indices === row.indices && b.copies === row.copies;

export function match(sheet, built, signOf) {
  const found = [],
    refused = [];
  if (!sheet) return { found, refused };
  let i = 0;
  for (const row of sheet.meshes) {
    let hit = -1;
    for (let j = i; j < built.length; j++) {
      if (same(built[j], row) && signOf(j, row.hints) === row.signature) {
        hit = j;
        break;
      }
    }
    // (no matching mesh of its shape and signature is left: refuse this row alone without shifting later rows)
    if (hit < 0) {
      refused.push(row);
      continue;
    }
    found.push({ at: hit, row });
    i = hit + 1;
  }
  return { found, refused };
}

export const decode = (texel, range) => texel * texel * range;

const SKIP_NAMES = new Set(['force-props', 'deck-crew', 'deck-person', 'lift-shaft', 'door-view', 'dust']);
const isDoorLeaf = (name) => typeof name === 'string' && (name.endsWith('-door-leaf') || name.endsWith('-hatch-leaf'));
const shown = (o) => {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
};
const isPane = (o) => [].concat(o.material).some((x) => x?.map?.isRenderTargetTexture || x?.uniforms?.tDiffuse);
const isLitMaterial = (o) => [].concat(o.material).some((m) => m?.isMeshStandardMaterial || m?.isMeshBasicMaterial);
const isBig = (o) => {
  if (!o.geometry?.boundingSphere) o.geometry?.computeBoundingSphere?.();
  return (o.geometry?.boundingSphere?.radius ?? 0) * (o.matrixWorld?.getMaxScaleOnAxis?.() ?? 1) > 200;
};

// (left out of the bake: the hull outside, what a room marks noLightmap or, for its moving props, roomLightExclude
// (the crew, the Emperor's hologram, the tactical plot), the people, the doors' leaves and the dust)
export function isExcluded(o, extra = null) {
  for (let p = o; p; p = p.parent) {
    if (p.userData?.outside || p.userData?.noLightmap || p.userData?.roomLightExclude || SKIP_NAMES.has(p.name) || isDoorLeaf(p.name) || extra?.has(p)) return true;
  }
  return false;
}

export function built(root, { exclude = null } = {}) {
  const out = [];
  root.updateMatrixWorld?.(true);
  const skinned = new Set();
  root.traverse((o) => {
    if (o.isSkinnedMesh) skinned.add(o.parent && o.parent !== root ? o.parent : o);
  });
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    if (o.isInstancedMesh && o.count <= 0) return;
    if (o.isSkinnedMesh || !shown(o)) return;
    if (isExcluded(o, exclude) || isExcluded(o, skinned)) return;
    if (isPane(o) || isBig(o) || !isLitMaterial(o)) return;
    const g = o.geometry;
    out.push({ mesh: o, name: o.name, vertices: g.attributes.position.count, indices: g.index ? g.index.count : 0, copies: o.isInstancedMesh ? o.count : 1 });
  });
  return out;
}
