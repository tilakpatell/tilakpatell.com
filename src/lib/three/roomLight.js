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
    let j = i;
    while (j < built.length && !same(built[j], row)) j++;
    // (no mesh of its shape is left: it is gone, and the next row looks from where this one did)
    if (j >= built.length) {
      refused.push(row);
      continue;
    }
    if (signOf(j, row.hints) === row.signature) {
      found.push({ at: j, row });
      i = j + 1;
      continue;
    }
    let k = j + 1;
    while (k < built.length && !(same(built[k], row) && signOf(k, row.hints) === row.signature)) k++;
    if (k < built.length) {
      found.push({ at: k, row });
      i = k + 1;
    } else {
      refused.push(row);
      i = j + 1;
    }
  }
  return { found, refused };
}

export const decode = (texel, range) => texel * texel * range;
