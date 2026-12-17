// A still room's baked light, read and checked (pure: no three.js). A room baked ahead of time (the light-bake
// builder's Cycles bake on the owner's desktop, from a room's export) is published as a sheet and a map a size
// beside it, in the room's own folder; this module knows no ship or station: a caller names the room, its folder
// and the signature of the room it built. ./roomLightLoad.js puts the map on the room's still surfaces.
//
//   SIZES                                     the map's size on each detail level (the same bake, smaller)
//   sheetPath(folder, room), mapPath(folder, room, size)   where the sheet and a map are published
//   readSheet(json, room) → sheet | null      a sheet of this shape for this room, else null
//   sizeFor(level, sizes) → size | null       the level's size, else the largest under it, else the smallest
//   describe(mesh) → text                     a still mesh as the signature reads it: its name, its counts, its box in mm
//   signatureOf(meshes) → 8 hex digits        the room as built: its still meshes, in any order
//   accepts(sheet, signature) → boolean       a bake is taken only for the room it was baked from
//
// The sheet (`<room>-lightmap.json`): { version: 1, room, signature, sizes: [8192, 4096, 2048, 1024], uv: 1,
// range }. The maps (`<room>-lightmap-<size>.webp`): lossless RGB, linear, glTF's orientation (flipY false),
// on the meshes' second UV set (TEXCOORD_1, three's uv1); a texel's value times `range` is the light it holds.
// Assumed on 17 December from the bake's formats (#3001, 7796471224 and 7796732326) before the rooms' own were
// posted: what the map holds (the fittings' bounce, their direct light staying live) is in roomLightLoad.js.

export const SIZES = Object.freeze({ ultra: 8192, high: 4096, mid: 2048, low: 1024 });
const ALLOWED = new Set(Object.values(SIZES));

const join = (folder, room, file) => `/${String(folder).replace(/^\/+|\/+$/g, '')}/${room}/${file}`;
export const sheetPath = (folder, room) => join(folder, room, `${room}-lightmap.json`);
export const mapPath = (folder, room, size) => join(folder, room, `${room}-lightmap-${size}.webp`);

export function readSheet(json, room) {
  if (!json || typeof json !== 'object' || json.version !== 1 || json.room !== room) return null;
  if (typeof json.signature !== 'string' || !json.signature) return null;
  const sizes = Array.isArray(json.sizes) ? json.sizes : [];
  if (!sizes.length || !sizes.every((s) => ALLOWED.has(s))) return null;
  const range = json.range ?? 1;
  if (!(Number.isFinite(range) && range > 0)) return null;
  return { version: 1, room, signature: json.signature, sizes: [...sizes], uv: json.uv ?? 1, range };
}

export function sizeFor(level, sizes) {
  if (!sizes?.length) return null;
  const want = SIZES[level] ?? SIZES.high;
  const under = sizes.filter((s) => s <= want);
  return under.length ? Math.max(...under) : Math.min(...sizes);
}

const mm = (v) => Math.round(v * 1000);
export const describe = ({ name, vertices, indices, min, max }) => `${name ?? ''}|${vertices}|${indices ?? 0}|${min.map(mm).join(',')}|${max.map(mm).join(',')}`;

// FNV-1a over the sorted descriptions: the same on the page as in the export, which runs this same module
export function signatureOf(meshes) {
  const text = meshes.map(describe).sort().join('\n');
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export const accepts = (sheet, signature) => Boolean(sheet) && sheet.signature === signature;
