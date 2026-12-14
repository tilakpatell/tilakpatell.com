// The built kit, by the names the owner’s reference station gave its own
// (its kit.js and tex.js), so a room written for it is written the same
// here: the builder, the materials, a room’s zone, the signs. One import for
// a room’s file.
//
//   createBuilder, boxGeo, mesh (./builder.js);  glow, screenMat (./library.js)
//   canvasTex, wrapText, paintDecal, fontsReady, FONT_D, FONT_M (./signs.js);  seeded (./paint.js)
//   hot(ctx, zone, parent, size, pos, label, fn, range = 9, markOff = null) → an unseen box that makes
//     something usable: label the prompt (or a function that says it), fn what using it does
//   TAU, clamp, lerp, smooth

import * as THREE from 'three';

export { createBuilder, boxGeo, mesh } from './builder';
export { glow, screenMat } from './library';
export { canvasTex, wrapText, paintDecal, fontsReady, FONT_D, FONT_M } from './signs';
export { seeded } from './paint';

const PROXY = new THREE.MeshBasicMaterial({ visible: false });
export function hot(ctx, zone, parent, size, pos, label, fn, range = 9, markOff = null) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), PROXY);
  m.position.set(pos[0], pos[1], pos[2]);
  m.userData.hot = { label, fn, zone, range, markOff };
  parent.add(m);
  ctx.hots.push(m);
  return m;
}

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
