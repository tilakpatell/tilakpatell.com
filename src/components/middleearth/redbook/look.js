// The Red Book’s look (components/worlds/looks.js): painted. Its pages are
// card washed in watercolour and inked in code (./paint.js), the study’s
// solids flat colours and painted canvases, under the house tone, with a
// softer bloom than the house for the candles, the fire and the Eye.

export const LOOK = {
  art: 'painted',
  palette: ['#7e1d17', '#efe3c4', '#2b2116', '#93a86a', '#9fc0d6', '#ffcf6a', '#33394a', '#5c3a20', '#e0571a', '#8b8494'],
  tone: 'house',
  bloom: { threshold: 1.1, strength: 0.4, radius: 0.55 },
  why: {
    bloom: 'the candles, the fire and the Eye in the window are the only lights in a dark room, and bloom from a threshold of 1.1 in linear light (a candle flame is 2 to 5 there, paper and plaster under 1) so they glow and nothing else hazes, ahead of the one AgX Punchy tone map in the grade pass (../nodes/post/finish.js); drawn only on the tiers that bloom at all',
  },
};
