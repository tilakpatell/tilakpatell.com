// The city's walls as the Downtown City MegaKit builds them: each bay a
// 4 m by 3 m piece of wall (a storey, two of the kit's 2 m modules or one of
// its 4 m ones) pictured face-on from the kit's own models into one sheet
// (scripts/kit/bays.mjs bakes it: public/kit/city/bays.webp, its colour and,
// in its alpha, where the glass is; bays-n.webp, the bay's own normals), so
// that ./facade.js can dress a tower of any size in the kit's brick, stone
// or metal, storey on storey, and the kit's modules near the camera
// (./buildingKit.js) match the walls round them. Pure: the list, and where
// each bay is on the sheet.
//
//   BAY                    { w: 4, h: 3 } metres; CELL the pixels a metre
//   BAYS                   [{ id, set, role, parts: [[model, x]] }] (x: the module's middle, −2…2)
//   SHEET                  { w, h, cols } pixels
//   bayRect(i) → [u, v, du, dv]    a bay's place on the sheet (v up, as three reads it)
//   baysOf(set, role) → [index]    the bays of a set and role

export const BAY = { w: 4, h: 3 };
export const CELL = 128; // pixels a metre: a bay is 512 by 384
const COLS = 4;
export const SHEET = { w: COLS * BAY.w * CELL, h: 5 * BAY.h * CELL, cols: COLS };

const two = (model) => [
  [model, -1],
  [model, 1],
];
// the sets: brick for the low blocks, the stone trim for the mid-rise, the metal for the towers;
// each a ground floor, its storeys' bays, a top storey, and a blank wall
export const BAYS = [
  { id: 'brick-ground', set: 'brick', role: 'ground', parts: two('Brick_BottomTrim') },
  { id: 'brick-trim', set: 'brick', role: 'floor', parts: two('Brick_Window_Trim') },
  { id: 'brick-inset', set: 'brick', role: 'floor', parts: [['Brick_Inset_Window', 0]] },
  { id: 'brick-curved', set: 'brick', role: 'floor', parts: [['Brick_Window_CurvedDouble', 0]] },
  { id: 'brick-redwhite', set: 'brick', role: 'floor', parts: [['Brick_RedWhite_DoubleWindow', 0]] },
  { id: 'brick-top', set: 'brick', role: 'top', parts: two('Brick_TopTrim') },
  { id: 'brick-plain', set: 'brick', role: 'plain', parts: two('Brick_Plain_3') },
  { id: 'trim-ground', set: 'trim', role: 'ground', parts: two('Trim_FirstFloor_Window_001') },
  { id: 'trim-ground-wall', set: 'trim', role: 'ground', parts: [['Trim_FirstFloor_Wall', -1], ['Trim_FirstFloor_Window_001', 1]] },
  { id: 'trim-window', set: 'trim', role: 'floor', parts: two('Trim_Window') },
  { id: 'trim-window-plain', set: 'trim', role: 'floor', parts: [['Trim_Window', -1], ['Trim_Plain_3', 1]] },
  { id: 'trim-plain', set: 'trim', role: 'plain', parts: two('Trim_Plain_3') },
  { id: 'metal-ground', set: 'metal', role: 'ground', parts: two('Metal_FirstFloor_Window') },
  { id: 'metal-full', set: 'metal', role: 'floor', parts: two('Metal_FullWindow') },
  { id: 'metal-window', set: 'metal', role: 'floor', parts: [['Metal_Window', 0]] },
  { id: 'metal-half', set: 'metal', role: 'floor', parts: two('Metal_Window_Half') },
  { id: 'metal-plain', set: 'metal', role: 'plain', parts: two('Metal_Plain_3') },
  // (three cornices a metre high each, brick, trim and metal, stacked in one bay)
  { id: 'cornices', set: 'all', role: 'cornice', parts: [['Cornice_Brick_Center', -1, 2], ['Cornice_Brick_Center', 1, 2], ['Cornice_Trim_Center', -1, 1], ['Cornice_Trim_Center', 1, 1], ['Cornice_Metal_Center', -1, 0], ['Cornice_Metal_Center', 1, 0]] },
];

// a bay's place on the sheet as [u, v, du, dv], v up
export function bayRect(i) {
  const col = i % SHEET.cols;
  const row = Math.floor(i / SHEET.cols);
  const w = (BAY.w * CELL) / SHEET.w;
  const h = (BAY.h * CELL) / SHEET.h;
  return [col * w, 1 - (row + 1) * h, w, h];
}
export const baysOf = (set, role) => BAYS.map((b, i) => [b, i]).filter(([b]) => b.set === set && b.role === role).map(([, i]) => i);
