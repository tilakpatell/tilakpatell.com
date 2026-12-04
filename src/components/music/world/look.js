// The music room’s look (components/worlds/looks.js): scanned, under the
// house look (houseOn: the terrace’s stone and wood, its lamps, the pool).
// Its bloom is under white: the instruments glow as they are played, and the
// sargam floats as light over the terrace. This is the bloom at sunset; the
// courtyard keeps the hour of the raga, and each hour’s bloom is told
// against this one (./samay.js’s `bloom`: wider after dark, nearly off at noon).

export const LOOK = {
  art: 'scanned',
  tone: 'house',
  bloom: { strength: 0.6, radius: 0.55, threshold: 0.86 },
  why: {
    bloom: 'a terrace lit by lamps: the played instrument’s glow and the floating sargam are the light, and the stone stays under the threshold',
  },
};
