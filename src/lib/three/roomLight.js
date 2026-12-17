// A still room's baked light, read and checked (pure: no three.js). A room baked ahead of time on the owner's
// desktop (the ships' light-bake builder's Cycles bake, from a room's export) is published as a sheet and a map a
// size, flat in the rooms' folder. It knows no ship or station: the caller names the room and its folder, and
// hands in what it built. ./roomLightLoad.js puts the map on the room's surfaces.
//
// The format is the light-bake builder's (#3001, 7800610912) with the ships manager's two changes (7800807008):
//   <folder>/<room>-light.json   { room, range, sizes, metresPerTexel, meshes: [{ name, vertices, signature,
//                                  takes: 'lightmap' | 'probes', st?: [[sx, sy, ox, oy] a copy] }] }, the meshes
//                                  in the order the tour builds them
//   <folder>/<room>-light-<size>.webp   lossless RGB, linear, no alpha: the diffuse light from the room's own
//                                  `bake: true` fittings with two bounces, stored as sqrt(light / range), so
//                                  light = texel² × range; on TEXCOORD_1, an instanced copy's at uv1 · st.xy + st.zw
//   <folder>/<room>-probes.bin   an L1 grid for what takes no lightmap: not read yet
//
//   SIZES                                    the level's size, when the room has it (the same bake, smaller)
//   sheetPath(folder, room), mapPath(folder, room, size)
//   readSheet(json, room) → sheet | null     a sheet of this shape for this room, else null
//   sizeFor(level, sizes) → size | null      the level's size, else the largest under it, else the smallest
//   match(sheet, built) → [{ at, row }] | null   each of the sheet's meshes found, in order, among the meshes built
//                                            ({ name, vertices, signature, count }), skipping what the bake left
//                                            out (a person, a door's leaf); null if any is missing or differs
//   decode(texel, range) → light             the stored value undone
//   hashFloats(arrays) → 8 hex digits        a mesh's numbers signed (FNV-1a over their bytes): the export writes it
//                                            in the sheet, the page works it out again, the same module both sides

export const SIZES = Object.freeze({ ultra: 4096, high: 2048, mid: 2048, low: 1024 });
const ALLOWED = new Set([4096, 2048, 1024]);
const TAKES = new Set(['lightmap', 'probes']);

const at = (folder, file) => `/${String(folder).replace(/^\/+|\/+$/g, '')}/${file}`;
export const sheetPath = (folder, room) => at(folder, `${room}-light.json`);
export const mapPath = (folder, room, size) => at(folder, `${room}-light-${size}.webp`);

const rowOk = (m) => m && typeof m.name === 'string' && Number.isInteger(m.vertices) && typeof m.signature === 'string' && m.signature && TAKES.has(m.takes) &&
  (m.st == null || (Array.isArray(m.st) && m.st.every((r) => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite))));

export function readSheet(json, room) {
  if (!json || typeof json !== 'object' || json.room !== room) return null;
  const range = json.range;
  if (!(Number.isFinite(range) && range > 0)) return null;
  const sizes = Array.isArray(json.sizes) ? json.sizes : [];
  if (!sizes.length || !sizes.every((s) => ALLOWED.has(s))) return null;
  const meshes = Array.isArray(json.meshes) ? json.meshes : [];
  if (!meshes.length || !meshes.every(rowOk)) return null;
  return { room, range, sizes: [...sizes], metresPerTexel: json.metresPerTexel ?? null, uv: 1, meshes };
}

export function sizeFor(level, sizes) {
  if (!sizes?.length) return null;
  const want = SIZES[level] ?? SIZES.high;
  const under = sizes.filter((s) => s <= want);
  return under.length ? Math.max(...under) : Math.min(...sizes);
}

export function match(sheet, built) {
  if (!sheet) return null;
  const out = [];
  let i = 0;
  for (const row of sheet.meshes) {
    while (i < built.length && !(built[i].name === row.name && built[i].vertices === row.vertices && built[i].signature === row.signature)) i++;
    if (i >= built.length) return null;
    // (an instanced mesh has a place in the atlas for each copy it draws)
    if (row.st && row.st.length !== (built[i].count ?? 1)) return null;
    out.push({ at: i, row });
    i++;
  }
  return out;
}

export const decode = (texel, range) => texel * texel * range;

export function hashFloats(arrays) {
  let h = 0x811c9dc5;
  for (const a of arrays) {
    const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    // (an array's end is part of what is signed, so [a, b] and [ab] differ)
    h ^= 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
