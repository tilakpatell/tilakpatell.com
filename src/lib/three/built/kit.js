// The built kit, by the names the owner’s reference station gave its own
// (its kit.js and tex.js), so a room written for it is written the same
// here: the builder, the materials, a room’s zone, the signs. One import for
// a room’s file.
//
//   createBuilder, boxGeo, mesh (./builder.js);  glow, screenMat (./library.js)
//   canvasTex, wrapText, paintDecal, fontsReady, FONT_D, FONT_M (./signs.js);  seeded (./paint.js)
//   hot(ctx, zone, parent, size, pos, label, fn, range = 9, markOff = null) → an unseen box that makes
//     something usable: label the prompt (or a function that says it), fn what using it does
//   TAU, clamp, lerp, smooth (./hot.js)
//   the shared shell (./shell.js: room, hull, bay, field, panel, nameSign, markers, …) as `S`, and the
//   furniture and plants (./props.js: sofa, plant, tree, consoleStand, …) as `P`

export { createBuilder, boxGeo, mesh } from './builder';
export { glow, screenMat } from './library';
export { canvasTex, wrapText, paintDecal, fontsReady, FONT_D, FONT_M } from './signs';
export { seeded } from './paint';
export { hot, TAU, clamp, lerp, smooth } from './hot';
export * as S from './shell';
export * as P from './props';
