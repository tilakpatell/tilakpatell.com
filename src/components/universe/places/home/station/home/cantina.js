// The Home station’s cantina, the west wing off the atrium: his runner’s
// stations/home_wings.js (buildCantina), converted onto the site’s kit, his
// numbers kept. The bar is the dock’s thing to do there (../../home.js’s
// todo, homeSheets.jsx’s Bar); his drinks are the sheet’s.
//
//   buildCantina(ctx, M)

import * as THREE from 'three';
import { createBuilder, mesh, glow, screenMat, canvasTex, seeded, TAU, S, P, hot } from '../../../../../../lib/three/built/kit';
import { CB, POSTCARD_AT, SHELLS } from './plan';
import { PROFILE } from './data';
import { candle, postcard, wallPanel } from './surfaces';

const { room, spot, point } = S;

export function buildCantina(ctx, M) {
  const { L, zones } = ctx,
    Z = zones.cantina,
    PM = P.mats(ctx),
    b = createBuilder(Z.group),
    R = seeded(71),
    amber = 0xffae5c,
    flame = glow(0xffb060, 9);
  room(ctx, Z, M.cantina, CB, { open: SHELLS.cantina.open, cove: 0xff9a3c, coveI: 2.2, coveIn: 0.35, skirt: PM.darkwood, frame: L.brass });
  for (let z = CB.z0 + 1.5; z < CB.z1; z += 3) b.box(PM.darkwood, CB.x1 - CB.x0, 0.3, 0.26, (CB.x0 + CB.x1) / 2, CB.h - 0.15, z);
  for (const x of [CB.x0 + 4.5, CB.x1 - 4.5]) b.box(PM.darkwood, 0.3, 0.36, CB.z1 - CB.z0, x, CB.h - 0.18, (CB.z0 + CB.z1) / 2);
  // the bar: built against the west wall in its own frame, x along the wall, z out into the room
  const bg = P.grp(Z.group, CB.x0, 0, 17.4, Math.PI / 2),
    bb = createBuilder(bg),
    W = (lx, lz) => [CB.x0 + lz, 17.4 - lx];
  bb.box(PM.darkwood, 5.5, 1.0, 0.46, 0, 0.5, 0.23).box(M.slate, 5.6, 0.04, 0.52, 0, 1.02, 0.26, { tile: 2 });
  mesh(bg, new THREE.PlaneGeometry(5.2, 2.3), PM.mirror, 0, 2.25, 0.035, { cast: false });
  for (const y of [1.55, 2.15, 2.75]) {
    bb.box(PM.darkwood, 5.24, 0.035, 0.27, 0, y, 0.17).box(glow(0xff9a3c, 1.6), 5.2, 0.012, 0.012, 0, y - 0.024, 0.3, { cast: false });
    P.bottles(ctx, bb, R, -2.55, 2.55, y + 0.018, 0.17);
  }
  P.bottles(ctx, bb, R, -2.6, 2.6, 1.04, 0.2, { gap: 0.3 });
  for (const x of [-2.72, 2.72]) bb.box(L.brass, 0.08, 2.5, 0.34, x, 2.25, 0.17);
  bb.box(PM.darkwood, 5.7, 0.24, 0.44, 0, 3.55, 0.22).box(L.brass, 5.74, 0.03, 0.47, 0, 3.42, 0.23);
  // counter: walnut front in brass-edged panels, a slate top, a foot rail, a strip of amber light under the lip
  bb.box(PM.darkwood, 5.2, 1.06, 0.62, 0, 0.53, 2.35).box(M.slate, 5.5, 0.06, 0.86, 0, 1.09, 2.38, { tile: 2 }).box(L.brass, 5.5, 0.02, 0.03, 0, 1.05, 2.8);
  for (let k = 0; k < 5; k++) {
    const x = -2.08 + k * 1.04;
    bb.box(PM.oak, 0.9, 0.78, 0.02, x, 0.56, 2.67).box(L.brass, 0.94, 0.02, 0.024, x, 0.96, 2.67).box(L.brass, 0.94, 0.02, 0.024, x, 0.16, 2.67);
  }
  bb.cyl(L.brass, 0.026, 5.2, 0, 0.2, 2.86, { rz: Math.PI / 2, seg: 12 });
  for (const x of [-2.4, 0, 2.4]) bb.box(L.brass, 0.03, 0.2, 0.2, x, 0.1, 2.78);
  bb.box(glow(0xff9a3c, 2.5), 5.1, 0.014, 0.014, 0, 1.045, 2.72, { cast: false });
  // on the counter: taps, glasses, a candle or two
  for (const x of [-0.5, 0, 0.5])
    bb.geo(
      L.brass,
      new THREE.LatheGeometry(
        [
          [0.05, 0],
          [0.05, 0.02],
          [0.018, 0.04],
          [0.018, 0.3],
          [0.03, 0.34],
          [0, 0.36],
        ].map((p) => new THREE.Vector2(p[0], p[1])),
        14,
      ),
      x,
      1.12,
      2.2,
    ).box(L.blackMetal, 0.024, 0.1, 0.05, x, 1.42, 2.24);
  for (let k = 0; k < 9; k++) {
    const x = -2.4 + R() * 4.8,
      z = 2.15 + R() * 0.5;
    if (Math.abs(x) < 0.8 && z < 2.4) continue;
    bb.geo(PM.bottle[5], new THREE.CylinderGeometry(0.034, 0.028, 0.11, 12, 1, true), x, 1.175, z, { cast: false });
  }
  candle(ctx, bb, flame, -1.7, 1.12, 2.5);
  candle(ctx, bb, flame, 1.9, 1.12, 2.45);
  bb.finish();
  P.block(ctx, ...W(0, 2.35), Math.PI / 2, 5.4, 0.5);
  for (let k = 0; k < 5; k++) {
    const [x, z] = W(-2 + k, 3.25);
    P.stool(ctx, Z, x, z);
  }
  const lampsAt = [-1.6, 0, 1.6].map((lx) => {
    const [x, z] = W(lx, 2.4);
    return P.pendant(ctx, Z, x, 2.5, z, CB.h - 0.3, { c: amber, r: 0.2 });
  });
  // the house's sign, in light, over the bar
  const neon = canvasTex(1024, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.font = `italic 600 150px Georgia, "Times New Roman", serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.shadowColor = '#ff9a3c';
    c.shadowBlur = 34;
    c.fillStyle = '#ffd9a8';
    c.fillText('Off the clock', w / 2, h / 2);
    c.shadowBlur = 8;
    c.fillText('Off the clock', w / 2, h / 2);
  });
  {
    const m = mesh(bg, new THREE.PlaneGeometry(3.4, 0.85), screenMat(neon, 2.4, { additive: true, side: THREE.FrontSide }), 0, 4.2, 0.06, { cast: false });
    ctx.noAO.push(m);
  }
  // (E at the bar is the dock’s spot there, the things to do’s: its sheet the Bar, a drink a world)
  hot(ctx, 'cantina', bg, [5.4, 1.5, 1.2], [0, 1.1, 2.4], 'Order at the bar', () => {}, 7, [0, 1.3, 0]).userData.hot.use = 'bar';
  // a runner from the door to the bar, two timber posts carrying the beams
  P.rug(ctx, Z, M.wineRug, -32.4, 17.4, 9.6, 2.4);
  for (const z of [14.9, 19.9]) {
    b.box(PM.darkwood, 0.26, CB.h - 0.3, 0.26, -31.6, (CB.h - 0.3) / 2, z).box(L.brass, 0.32, 0.12, 0.32, -31.6, 0.06, z).box(L.brass, 0.32, 0.08, 0.32, -31.6, 3.2, z);
    P.sconce(ctx, b, -31.6 + 0.13, 2.3, z, Math.PI / 2, { c: amber, i: 5 });
    ctx.blocks.push([-31.6, 0, z, 0.36]);
  }
  // barrels, booths, tables
  P.barrel(ctx, Z, -42.2, 9.3);
  P.barrel(ctx, Z, -41.3, 9.25, { ry: 1 });
  P.barrel(ctx, Z, -41.75, 9.3, { y: 0.93, ry: 2 });
  const tables = [
      [-31.8, 10.6, 0],
      [-36.4, 12.2, 1],
      [-31.8, 24.2, 0],
      [-36.4, 22.6, 1],
      [-28.2, 21.4, 1],
    ],
    tb = createBuilder(Z.group);
  P.sofa(ctx, Z, -31.8, 9.02, 0, { w: 2.8, mat: PM.oxblood, base: PM.darkwood });
  P.sofa(ctx, Z, -31.8, 25.78, Math.PI, { w: 2.8, mat: PM.oxblood, base: PM.darkwood });
  tables.forEach(([x, z, free], i) => {
    P.roundTable(ctx, Z, x, z, { r: 0.5, h: 0.74, top: PM.darkwood });
    candle(ctx, tb, flame, x + 0.12, 0.74, z - 0.1);
    P.pendant(ctx, Z, x, 2.25, z, CB.h - 0.3, { c: amber, r: 0.19, i: 7 });
    const n = free ? 3 : 2;
    for (let k = 0; k < n; k++) {
      const a = free ? (k * TAU) / 3 + i : z < 17 ? 0.5 + k * 2.14 : -0.5 - k * 2.14;
      P.stool(ctx, Z, x + Math.cos(a) * 0.86, z + Math.sin(a) * 0.86, { h: 0.5, seat: PM.oxblood });
    }
    for (let k = 0; k < 2; k++) {
      const a = R() * TAU;
      tb.geo(PM.bottle[5], new THREE.CylinderGeometry(0.034, 0.028, 0.11, 12, 1, true), x + Math.cos(a) * 0.25, 0.795, z + Math.sin(a) * 0.25, { cast: false });
    }
  });
  tb.finish();
  for (const i of [1, 2, 3]) postcard(ctx, Z, i, ...POSTCARD_AT[i]);
  for (const z of [9.5, 25.3]) P.plant(ctx, Z, -26.3, z, { kind: 'palm', trunk: 1.7, r: 0.38, h: 0.58, pot: L.brass, seed: z | 0 });
  for (const [x, z, ry] of [
    [-28, CB.z0 + 0.02, 0],
    [-36, CB.z0 + 0.02, 0],
    [-28, CB.z1 - 0.02, Math.PI],
    [-36.4, CB.z1 - 0.02, Math.PI],
    [CB.x1 - 0.02, 11.5, -Math.PI / 2],
    [CB.x1 - 0.02, 23.3, -Math.PI / 2],
  ])
    P.sconce(ctx, b, x, 2.6, z, ry, { c: amber, i: 5 });
  b.finish();
  const off = PROFILE.offClock.replace(/^Off the clock:\s*/, '');
  wallPanel(ctx, 'clock', { kicker: 'After hours', title: 'Off the clock', accent: '#ffae5c', bullets: false, body: 0.058, lines: [off] });
  Z.rig = {
    spots: [
      spot([-37.6, 4.6, 17.4], [-41.6, 1.3, 17.4], 900, { c: 0xffc27a, a: 1.0, d: 10 }),
      spot([-33, 4.7, 11.4], [-33.6, 0, 11.4], 700, { c: 0xffc27a, a: 1.0, d: 9 }),
      spot([-33, 4.7, 23.4], [-33.6, 0, 23.2], 700, { c: 0xffc27a, a: 1.0, d: 9 }),
      spot([-28, 4.7, 17.4], [-30.5, 0, 17.4], 600, { c: 0xffd9a8, a: 1.0, d: 9 }),
    ],
    points: [point([lampsAt[1][0], 2.2, lampsAt[1][2]], 70, { c: amber, d: 10 }), point([CB.x0 + 1.4, 2.4, 17.4], 46, { c: 0xff9a3c, d: 8 }), point([-34, 2.6, 11], 70, { c: amber, d: 11 }), point([-34, 2.6, 23.8], 70, { c: amber, d: 11 })],
  };
}
