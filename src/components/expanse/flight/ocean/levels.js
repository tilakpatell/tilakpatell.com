// What each level of detail draws of the sea. Every level draws the same sea: all three cascades,
// displaced water near the eye, foam, the shore, the tide. A lighter device gets smaller wave tiles,
// a shorter reach of displaced water and a coarser grid under it, never a missing or a painted-on
// feature (the owner, 2026-12-14: “Give low everything too just make it work … just increase
// performance or lower draw distance”).
//
//   OCEAN_LEVELS[tier] → { tile: a wave tile's texels a side, reach: metres of displaced water round
//     the eye, cell: the finest grid's metres, rings: how many times the grid doubles outward,
//     every: frames between the wave tiles' redraws, wake: the wake chart's texels a side }
//   oceanLevel(tier, touch?) → the row a device draws (a touch screen one row down, never below Low)

export const OCEAN_LEVELS = Object.freeze({
  low: Object.freeze({ tile: 128, reach: 150, cell: 2.5, rings: 4, every: 2, wake: 128 }),
  mid: Object.freeze({ tile: 256, reach: 400, cell: 1.5, rings: 5, every: 1, wake: 256 }),
  high: Object.freeze({ tile: 512, reach: 1200, cell: 1, rings: 6, every: 1, wake: 512 }),
  ultra: Object.freeze({ tile: 1024, reach: 2500, cell: 0.5, rings: 7, every: 1, wake: 1024 }),
});

const ORDER = ['low', 'mid', 'high', 'ultra'];

export function oceanLevel(tier = 'mid', touch = false) {
  const at = Math.max(0, ORDER.indexOf(tier));
  return OCEAN_LEVELS[ORDER[Math.max(0, at - (touch ? 1 : 0))]];
}
