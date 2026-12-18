// The Star Destroyer's light, baked ahead of time on the owner's desktop (Blender's Cycles on his card, the
// ships' light-bake builder, #3001 7796471224): on the hull's plating, laid on a second UV set the bake adds to
// the owner's model and nothing else of it changed. Two maps a level, the same bake smaller on each:
//   hull-light: R occlusion (rays to 24 m), G sky visibility (rays without end), B contact occlusion (to 3 m)
//   hull-bent:  the bent normal in the hull's own frame, as 0.5 + 0.5 n
// and one sheet beside them, hull-light.json: its version, the signature of the model it was baked for
// (scripts/destroyer-ao.mjs's hullSignature), its channels, sizes and UV channel. Direct sun is not baked: the
// ship turns under it. Pure: which files a level reads, and whether a sheet fits the model drawn.
//
//   HULL_LIGHT                       where the maps are, their sizes by level, the UV channel, the sheet's version
//   hullLightFiles(level) → { light, bent, size }   the two maps a level draws (an unknown level: High's)
//   bakeFits(sheet, { signature, size }) → whether the bake is this model's, on the second UVs, at this size

const DIR = '/ship-light/destroyer/';

export const HULL_LIGHT = Object.freeze({
  dir: DIR,
  sheet: `${DIR}hull-light.json`,
  sizes: Object.freeze({ ultra: 8192, high: 4096, mid: 2048, low: 1024 }),
  uv: 1,
  texcoord: 'TEXCOORD_1',
  version: 1,
});

export function hullLightFiles(level = 'high') {
  const size = HULL_LIGHT.sizes[level] ?? HULL_LIGHT.sizes.high;
  return { light: `${DIR}hull-light-${size}.webp`, bent: `${DIR}hull-bent-${size}.webp`, size };
}

// (the model's own signature is read from destroyerAO.bin's header, baked from the same file: hashing a million
// triangles in the visitor's browser is not done, and that bake's rows already hold the loaded model to it)
export function bakeFits(sheet, { signature, size }) {
  if (!sheet || typeof sheet !== 'object' || !signature || sheet.signature !== signature) return false;
  if (sheet.version !== HULL_LIGHT.version) return false;
  if (sheet.uv !== HULL_LIGHT.uv && sheet.uv !== HULL_LIGHT.texcoord) return false;
  if (Array.isArray(sheet.sizes)) return sheet.sizes.includes(size);
  if (sheet.levels && typeof sheet.levels === 'object') return Object.values(sheet.levels).some((l) => l?.size === size);
  return false;
}
