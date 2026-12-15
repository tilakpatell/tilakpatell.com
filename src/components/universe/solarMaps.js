// The real Solar System's bodies' maps, from measured data
// (public/textures/solar/, baked by scripts/real-maps.mjs; sources and
// credits in docs/assets/solar-bodies.md): which sizes each body has, and
// the file for a level. Every level gets every layer a body has, smaller
// where the device is; a size is never asked for that the source did not
// hold (Jupiter's map is 3,601 across, so that is its largest).
//
//   SOLAR_MAPS → { body: { seen, colour: [widths], normal?: [widths], clouds?: [widths] } }
//   solarWidth(level, { near, maxTextureSize, memory }) → the width wanted
//   solarMap(body, kind, wanted) → { url, width } | null (the largest it has at or under `wanted`)

const BASE = '/textures/solar/';
const LABEL = { 8192: '8k', 4096: '4k', 3601: '3k', 2048: '2k', 1024: '1k' };
const FULL = [8192, 4096, 2048, 1024];

// `seen`: what the colour is a measurement of, so a scene can decline to
// draw one as something it is not: 'ground' is the surface as a camera saw
// it, 'radar' the ground's radar brightness tinted (Venus, under its
// clouds: not what an eye would see), 'clouds' the cloud tops as a camera
// saw them; 'modelled' the cloud tops made at this size from measurements
// (colour by latitude, the winds) with the fine detail generated, since no
// map of them exists (docs/assets/giant-planets.md). A body with no entry
// has no map. `clouds`: a deck over the ground (Venus's, which is the face
// it shows from space; modelled, docs/assets/venus-clouds.md).
export const SOLAR_MAPS = Object.freeze({
  moon: { seen: 'ground', colour: FULL, normal: [4096, 2048, 1024] },
  mercury: { seen: 'ground', colour: FULL, normal: FULL },
  venus: { seen: 'radar', colour: FULL, normal: FULL, clouds: FULL },
  mars: { seen: 'ground', colour: FULL, normal: FULL },
  jupiter: { seen: 'clouds', colour: [3601, 2048, 1024] },
  saturn: { seen: 'modelled', colour: FULL, normal: FULL },
  uranus: { seen: 'modelled', colour: FULL, normal: FULL },
  neptune: { seen: 'modelled', colour: FULL, normal: FULL },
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
  return { url: `${BASE}${body}${kind === 'colour' ? '' : `-${kind}`}-${LABEL[width]}.webp`, width };
}

// Saturn's rings by radius, measured (scripts/ring-maps.mjs): a strip from
// `inner` to `outer` kilometres from the planet's middle, left to right
// (Saturn's own equatorial radius is `planet`). Two files a size:
// `colour` (its alpha: how much of a ray straight through is stopped) and
// `light` (red: brightness on the lit side; green: on the unlit side, what
// comes through; blue: the optical depth over 5, for a ray on a slant).
export const SOLAR_RINGS = Object.freeze({
  saturn: { inner: 74000, outer: 141000, planet: 60268, widths: FULL },
});
//   solarRing(body, kind, wanted) → { url, width } | null
export function solarRing(body, kind = 'colour', wanted = 2048) {
  const ring = SOLAR_RINGS[body];
  if (!ring || !['colour', 'light'].includes(kind)) return null;
  const width = ring.widths.find((w) => w <= wanted) ?? ring.widths[ring.widths.length - 1];
  return { url: `${BASE}${body}-rings${kind === 'light' ? '-light' : ''}-${LABEL[width]}.webp`, width };
}
