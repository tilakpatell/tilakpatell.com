// The hall of roles’ nave, built (home/experience.js’s museumOf says where):
// the partitions between the alcoves, the colonnade and the beam it carries
// with each role’s year and name over its alcove, a dais an alcove with a
// lamp over it (a cone of light and its pool: no light of the scene’s is
// added, the light’s lane has those), the lamps down the nave and the
// timeline’s turn at the crossing, east to the rotunda. All of it stands
// still, so it goes into the hall’s three bags (kit.js).
//
//   buildNave(ctx): ctx is the scene’s ({ M, H, looks, lit, glow, haze, keep, inRoom, sheet, accent, low })

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MUSEUM } from '../experience';
import { BRONZE, DARK, INK, STEEL, WARM, band, box, cone, disc, drum, hoop } from './kit';

// a column: its base, its shaft narrowing a little, its capital and a ring of light under it
export function column(ctx, x, z, h) {
  const r = MUSEUM.column;
  ctx.lit.add(drum(r + 0.24, 0.16, 28), DARK, { at: [x, 0, z] });
  ctx.lit.add(drum(r + 0.12, 0.2, 28), BRONZE, { at: [x, 0.16, z] });
  ctx.lit.add(drum(r, h - 0.72, 28, r * 0.9), DARK, { at: [x, 0.36, z] });
  ctx.lit.add(drum(r * 0.9, 0.36, 28, r + 0.28), BRONZE, { at: [x, h - 0.36, z] });
  ctx.glow.add(hoop(r * 0.93, 0.03, 32), ctx.accent, { at: [x, h - 0.5, z], k: 1.7 });
}

// a lamp hung at `y` over (x, z), its cone down to `foot` and its pool there, `r` wide
export function spot(ctx, x, z, y, foot, r, colour = WARM, k = 1) {
  ctx.lit.add(drum(0.22, 0.34, 20, 0.14), DARK, { at: [x, y, z] });
  ctx.glow.add(disc(0.19, 20), colour, { at: [x, y - 0.005, z], rot: [Math.PI, 0, 0], k: 2.2 });
  if (!ctx.low) ctx.haze.add(cone(0.2, r, y - foot, 28), colour, { at: [x, foot, z], fade: [0.012 * k, 0.11 * k] });
  for (const [r0, r1, s] of [[0, r * 0.45, 0.11], [r * 0.45, r * 0.8, 0.07], [r * 0.8, r * 1.02, 0.03]]) ctx.haze.add(r0 ? band(r0, r1, 40) : disc(r1, 40), colour, { at: [x, foot + 0.012, z], k: s * k });
}

export function buildNave(ctx) {
  const { M, H, lit, glow, haze, accent } = ctx;
  const TOP = MUSEUM.top;
  const W = MUSEUM.wall;

  // the partitions: a dark wall, a bronze foot and cap, a line of light along the top of each face
  for (const p of M.partitions) {
    const len = p.x1 - p.x0;
    const x = (p.x0 + p.x1) / 2;
    lit.add(box(len, TOP, W), DARK, { at: [x, 0, p.z] });
    lit.add(box(len, 0.18, W + 0.1), BRONZE, { at: [x, 0, p.z] });
    lit.add(box(len, 0.2, W + 0.14), BRONZE, { at: [x, TOP, p.z] });
    for (const side of [-1, 1]) glow.add(box(len - 0.5, 0.04, 0.03), WARM, { at: [x, TOP - 0.16, p.z + side * (W / 2 + 0.015)], k: 1.5 });
  }
  for (const c of M.columns) column(ctx, c.x, c.z, TOP);
  // each alcove’s back wall, dark behind its diorama (in front of the hall’s own wall and its ribs)
  for (const a of M.alcoves) lit.add(box(0.16, TOP, MUSEUM.bay - W), DARK, { at: [a.sx * (H.x1 - 1.32), 0, a.zc] });
  // (and the first two’s south side, the hall’s own wall either side of the lobby’s door)
  for (const sx of [-1, 1]) lit.add(box(H.x1 - 1.32 - MUSEUM.aisle - 1.8, TOP, 0.16), DARK, { at: [(sx * (H.x1 - 1.32 + MUSEUM.aisle + 1.8)) / 2, 0, H.z1 - 1.32] });

  // the beam the colonnade carries, the alcoves’ names on its face to the nave
  const z0 = M.crossing.z1;
  const z1 = H.z1 - 0.3;
  const names = [];
  for (const sx of [-1, 1]) {
    const x = sx * MUSEUM.aisle;
    lit.add(box(0.95, 0.8, z1 - z0 + 0.6), DARK, { at: [x, TOP, (z0 + z1) / 2] });
    lit.add(box(1.1, 0.12, z1 - z0 + 0.7), BRONZE, { at: [x, TOP + 0.8, (z0 + z1) / 2] });
    glow.add(box(0.05, 0.03, z1 - z0 - 0.6), accent, { at: [x - sx * 0.4, TOP - 0.03, (z0 + z1) / 2], k: 1.4 });
  }
  for (const a of M.alcoves) {
    const g = ctx.sheet.quad(a.i, 6.4, 0.62);
    g.rotateY(a.sx < 0 ? Math.PI / 2 : -Math.PI / 2);
    g.translate(a.sx * (MUSEUM.aisle - 0.49), TOP + 0.4, a.zc);
    names.push(g);
  }
  const words = new THREE.Mesh(ctx.keep(mergeGeometries(names, false)), ctx.sheet.material);
  for (const g of names) g.dispose();
  words.name = 'exp-nave-names';
  ctx.inRoom('hall', words);

  // a dais an alcove: two steps, a ring of light round the top one, its lamp over it
  const D = MUSEUM.dais;
  for (const a of M.alcoves) {
    lit.add(drum(a.r + 0.36, D.h * 0.45, 56), BRONZE, { at: [a.x, 0, a.z] });
    lit.add(drum(a.r, D.h, 56), INK, { at: [a.x, 0, a.z] });
    glow.add(hoop(a.r - 0.05, 0.022, 72), accent, { at: [a.x, D.h + 0.012, a.z], k: 1.6 });
    spot(ctx, a.x, a.z, H.h - 0.5, D.h, a.r * 0.98);
    // (the lamp’s rod to the ceiling)
    lit.add(drum(0.02, 0.2, 12), STEEL, { at: [a.x, H.h - 0.2, a.z] });
  }

  // the lamps down the nave: a ring of light a bay, hung on three rods
  for (let k = 0; k < 4; k++) {
    const z = H.z1 - MUSEUM.bay / 2 - k * MUSEUM.bay;
    glow.add(hoop(1.5, 0.035, 64), WARM, { at: [0, H.h - 1.7, z], k: 1.9 });
    lit.add(hoop(1.5, 0.06, 64), DARK, { at: [0, H.h - 1.64, z] });
    for (let i = 0; i < 3; i++) lit.add(drum(0.012, 1.64, 12), STEEL, { at: [Math.cos((i / 3) * Math.PI * 2) * 1.5, H.h - 1.64, z + Math.sin((i / 3) * Math.PI * 2) * 1.5] });
    if (!ctx.low) haze.add(cone(1.5, 2.6, H.h - 1.7, 32), WARM, { at: [0, 0, z], fade: [0.0, 0.03] });
  }

  // the crossing: where the timeline turns, a compass of light in the floor, and its way east into the rotunda
  const cz = M.crossing.z;
  glow.add(band(1.7, 1.76, 64), accent, { at: [0, 0.03, cz], k: 1.5 });
  glow.add(band(2.3, 2.33, 64), WARM, { at: [0, 0.03, cz], k: 0.9 });
  for (let i = 0; i < 16; i++) glow.add(box(0.03, 0.012, i % 4 ? 0.22 : 0.42), i % 4 ? WARM : accent, { at: [Math.sin((i / 16) * Math.PI * 2) * 2.02, 0.025, cz + Math.cos((i / 16) * Math.PI * 2) * 2.02], rot: [0, (i / 16) * Math.PI * 2, 0], k: 1.2 });
  glow.add(box(H.x1 - 2.6, 0.012, 0.3), accent, { at: [(H.x1 + 2.6) / 2, 0.025, cz], k: 1.5 });
  glow.add(box(-H.x0 - 2.6, 0.012, 0.1), WARM, { at: [(H.x0 - 2.6) / 2, 0.025, cz], k: 0.9 });
}
