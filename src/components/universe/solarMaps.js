// The real Solar System's bodies' maps, from measured data
// (public/textures/solar/, baked by scripts/real-maps.mjs; sources and
// credits in docs/assets/solar-bodies.md): which sizes each body has, and
// the file for a level. Every level gets every layer a body has, smaller
// where the device is; a size is never asked for that the source did not
// hold (Jupiter's map is 3,601 across, so that is its largest).
//
//   SOLAR_MAPS → { body: { colour: [widths], normal?: [widths] } }
//   solarWidth(level, { near, maxTextureSize, memory }) → the width wanted
//   solarMap(body, kind, wanted) → { url, width } | null (the largest it has at or under `wanted`)

const BASE = '/textures/solar/';
const LABEL = { 8192: '8k', 4096: '4k', 3601: '3k', 2048: '2k', 1024: '1k' };
const FULL = [8192, 4096, 2048, 1024];

export const SOLAR_MAPS = Object.freeze({
  moon: { colour: FULL, normal: [4096, 2048, 1024] },
  mercury: { colour: FULL, normal: FULL },
  venus: { colour: FULL, normal: FULL },
  mars: { colour: FULL, normal: FULL },
  jupiter: { colour: [3601, 2048, 1024] },
});

// What a level wears from afar, and near (as Earth does: planetMaps.js).
// The 8,192 set is a capable desktop's: textures that wide, and 8 GB where
// the browser says (as planetMaps.js's native set).
const FAR = { low: 1024, mid: 1024, high: 2048, ultra: 4096 };
const NEAR = { low: 1024, mid: 2048, high: 8192, ultra: 8192 };
export function solarWidth(level, { near = false, maxTextureSize = Infinity, memory = null } = {}) {
  let want = (near ? NEAR : FAR)[level] ?? FAR.high;
  if (want > 4096 && memory != null && memory < 8) want = 4096;
  while (want > maxTextureSize && want > 1024) want /= 2;
  return want;
}

export function solarMap(body, kind = 'colour', wanted = 2048) {
  const widths = SOLAR_MAPS[body]?.[kind];
  if (!widths) return null;
  const width = widths.find((w) => w <= wanted) ?? widths[widths.length - 1];
  return { url: `${BASE}${body}${kind === 'normal' ? '-normal' : ''}-${LABEL[width]}.webp`, width };
}
