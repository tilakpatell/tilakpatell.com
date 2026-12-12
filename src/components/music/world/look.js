// The music room’s look (components/worlds/looks.js): scanned, under the
// house look (houseOn: the terrace’s stone and wood, its lamps, the pool).
// Its bloom is at white and faint: the instruments glow as they are played,
// the sargam floats as light over the terrace and the lamps are hot, and
// each glows by being over the line, a glare round it and not a haze over
// the stone. This is the bloom at sunset; the courtyard keeps the hour of
// the raga, and each hour’s bloom is told against this one (./samay.js’s
// `bloom`: a little wider after dark, never lower, nearly off at noon).

export const LOOK = {
  art: 'scanned',
  tone: 'house',
  bloom: { strength: 0.3, radius: 0.55, threshold: 1 },
  why: {
    bloom: 'a terrace lit by lamps: the played instrument’s glow and the floating sargam are the light, and the stone stays under white',
  },
};
