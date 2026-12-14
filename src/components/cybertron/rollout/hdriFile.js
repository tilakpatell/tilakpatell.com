// The file Roll out's light is read from at a detail level (lib/detail):
// `/games/hdri/<name>-hq.hdr`, 2,048 × 1,024 from the 4K (scripts/cc0.mjs),
// on High and Ultra, where PMREM's cube is then 512 a face; the 512 × 256
// `<name>.hdr` below.
//
//   hdriFile(name, level) → url

const SHARP = new Set(['high', 'ultra']);
export const hdriFile = (name, level = 'high') => `/games/hdri/${name}${SHARP.has(level) ? '-hq' : ''}.hdr`;
