// The Experience station’s own surfaces, painted: the rows that paint its rooms
// from the owner’s parametric painters (./surfacesHome.js, his runner’s
// tex3.js), as his stations/experience_plan.js registered them. His numbers
// kept. Nothing here knows three.
//
//   EXPERIENCE: { [name]: { paint, tile, size } }, as ./surfacesHome.js’s HOME (./maps.js gathers it)

import { texCarpet, texMarble, texPadded, texPanelled, texParquet, texPlaster } from './surfacesHome';

// (size: a share of the level’s tile, as ./surfaces.js’s rows. tile: metres a tile where a look lays it bare)
const row = (paint, tile, size = 1) => Object.freeze({ paint, tile, size });
export const EXPERIENCE = Object.freeze({
  // the hall: charcoal panelling with a bronze rail, black marble with a bronze inlay, a coffered barrel
  xWall: row((S) => texPanelled(S, { base: '#4c515b', cols: 2, rows: 2, trim: '#7a5d3c', trimAt: [0.5], rough: 0.42, stain: 8, scratch: 14, seed: 401 }), 4),
  xFloor: row((S) => texMarble(S, { base: '#1d2026', vein: '#7b828c', slabs: 2, inlay: '#6b5236', polish: 0.1, veins: 7, seed: 402, normal: 0.6 }), 4),
  // pale stone for the columns, a darker block for plinths and daises
  xStone: row((S) => texMarble(S, { base: '#c9ccd3', vein: '#8d949c', slabs: 1, polish: 0.34, veins: 8, dir: 0.3, seed: 403 }), 2.4),
  xCoffer: row((S) => texPanelled(S, { base: '#262b35', cols: 2, rows: 2, gap: 24, fix: false, stain: 5, scratch: 0, rough: 0.6, trim: '#6b5236', trimAt: [0.5], seed: 404, normal: 3.2 }), 2),
  // the hangar’s brushed steel panels
  xSteel: row((S) => texPanelled(S, { base: '#a2a8b0', cols: 2, rows: 2, trim: '#6b5236', trimAt: [0.5], rough: 0.44, metal: 0.15, seed: 405 }), 4),
  // the rotunda’s night plaster, the instrument room’s green-grey panels and parquet
  xNight: row((S) => texPlaster(S, { base: '#27304a', band: '#7a5d3c', rough: 0.7, seed: 406 }), 4.5),
  xInstr: row((S) => texPanelled(S, { base: '#2f3d44', cols: 1, rows: 2, trim: '#7a5d3c', trimAt: [0.5], rough: 0.3, fix: false, stain: 4, scratch: 10, seed: 407, normal: 1.4 }), 3),
  xBlock: row((S) => texMarble(S, { base: '#4a4f58', vein: '#9aa1ab', slabs: 2, polish: 0.2, veins: 6, seed: 408 }), 2),
  // the screen room: a charcoal carpet, padded walls; the instrument room’s parquet
  xCarpet: row((S) => texCarpet(S, { base: '#20232a', motif: '#3c4048', n: 4, seed: 409 }), 2),
  xParquet: row((S) => texParquet(S, { base: '#4d443b', n: 4, strips: 4, rough: 0.3, seed: 411 }), 2.4),
  xPad: row((S) => texPadded(S, { base: '#3a2f26', cols: 2, rows: 2, band: '#7a5d3c', seed: 410 }), 2.4),
});
