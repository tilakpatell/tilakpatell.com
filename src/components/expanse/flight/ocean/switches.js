// The sea's switches: each place the spectral sea differs from Astra's (astra-universe at a9405ee),
// so each can be shown on and off beside Astra's own. Astra is the baseline; a difference stays
// only where a side-by-side shows it better. Read once a page from the address, before the `#`:
//
//   ?sea=astra                      every switch at Astra's value
//   ?sea=cascades:2,foam:astra      some of them (the rest the sea's own)
//
//   SEA_OWN, SEA_ASTRA: the two whole sets
//   seaSwitches(search?) → { cascades: 2 | 3, foam: 'astra' | 'wind', fresnel: 'schlick' | 'mean', glint: 'astra' | 'table' }
//     cascades: Astra draws two tiles, 240 m and 24 m (ocean.js:80, 167); the sea adds a 960 m swell
//     foam: Astra breaks at .443 − .194 × breaking (ocean.js:113); the sea from the wind's whitecap cover
//     fresnel: Astra's is Schlick on the pixel's normal (ocean.js:410); the sea's the mean over hidden slopes
//     glint: Astra widens the sun's glint by a fitted share of the slopes a pixel hides (ocean.js:351-362); the
//       sea by all of them, from a table of its own waves (./spectrum.js's varianceTable)

export const SEA_OWN = Object.freeze({ cascades: 3, foam: 'wind', fresnel: 'mean', glint: 'table' });
export const SEA_ASTRA = Object.freeze({ cascades: 2, foam: 'astra', fresnel: 'schlick', glint: 'astra' });
const ALLOWED = { cascades: [2, 3], foam: ['astra', 'wind'], fresnel: ['schlick', 'mean'], glint: ['astra', 'table'] };

export function seaSwitches(search = typeof location === 'undefined' ? '' : location.search) {
  const asked = new URLSearchParams(search).get('sea');
  if (!asked) return SEA_OWN;
  if (asked === 'astra') return SEA_ASTRA;
  const out = { ...SEA_OWN };
  for (const part of asked.split(',')) {
    const [key, raw] = part.split(':');
    const value = key === 'cascades' ? Number(raw) : raw;
    // (a word it does not know changes nothing)
    if (ALLOWED[key]?.includes(value)) out[key] = value;
  }
  return Object.freeze(out);
}
