// What each of the stove's ingredients looks like in the pot (./closeups.js
// stove): its colour and how much it tints the pot (`c`, `w`), how wet it
// makes it (`wet`), the bits floating in it (./foodkit.js BITS), and the
// pieces a curry or the biryani has in it (`chicken`, or `chunks`: their
// colour, `n` of them, scaled `k`); the saffron streaks the rice.

export const STUFF = {
  oil: { c: 0xd8a83a, w: 0.3, wet: 1 },
  ghee: { c: 0xf2c84a, w: 0.3, wet: 1 },
  mustard: { bits: [['mustard', 70]] },
  curry_leaves: { bits: [['curry', 10]] },
  onion: { c: 0xd8b0a8, w: 0.4, bits: [['onion', 60]] },
  rava: { c: 0xead48c, w: 2, bits: [['semolina', 700]] },
  water: { c: 0xe8e0c8, w: 0.6, wet: 2 },
  pepper: { bits: [['pepper', 40]] },
  cumin: { bits: [['cumin', 60]] },
  rice_dal: {
    c: 0xeee0b8,
    w: 2,
    bits: [
      ['sona', 500],
      ['dal', 120],
    ],
  },
  toor_dal: { c: 0xe8b434, w: 3, bits: [['dal', 160]] },
  tomato: { c: 0xd04a22, w: 0.6, bits: [['tomato', 40]] },
  tamarind: { c: 0x7a3a14, w: 0.5, wet: 1 },
  tempering: {
    bits: [
      ['mustard', 50],
      ['curry', 6],
      ['chilliRed', 3],
      ['urad', 20],
    ],
  },
  rice: { c: 0xf6f0e0, w: 2, bits: [['rice', 900]] },
  curd: { c: 0xf6f3e8, w: 2.5 },
  chicken: { c: 0xa8401c, w: 1.2, chicken: true },
  fried_onion: { bits: [['birista', 160]] },
  saffron_milk: { saffron: true },
  sugar: { c: 0xffffff, w: 0.1 },
  jaggery: { c: 0x9a5a1a, w: 0.6 },
  coconut: { c: 0xf7f3e6, w: 0.5, bits: [['grated', 80]] },
  chilli_powder: { c: 0xb81e12, w: 0.4 },
  milk: { c: 0xfdfbf4, w: 1.5, wet: 2 },
  brinjal: { c: 0x5a2a20, w: 0.8, chunks: 0x3a1430, n: 4, k: [1.2, 1.1, 1.3] },
  peanuts: { bits: [['peanut', 40]] },
  turmeric: { c: 0xe8a81a, w: 0.5 },
  ginger_garlic: { c: 0xd8c08a, w: 0.3 },
  green_chilli: { bits: [['greenChilli', 4]] },
  mutton: { c: 0x6a2414, w: 1.2, chunks: 0x5a2010, n: 8, k: [1.1, 1.3, 1] },
  gongura: { c: 0x3a4418, w: 1, bits: [['gongura', 40]] },
  kodi: { c: 0xa8401c, w: 1, chunks: 0xe0a080, n: 7, k: [1, 1, 1] },
  fish: { c: 0x8a3a1a, w: 0.6, chunks: 0xb05a2a, n: 4, k: [1.4, 0.7, 1.1] },
  prawns: { c: 0x9a4a1a, w: 0.6, chunks: 0xd8602a, n: 9, k: [0.6, 0.6, 0.6] },
  okra: { c: 0x4a6a22, w: 0.8, bits: [['okra', 160]] },
};