// The Home station from outside: his runner’s stations/home.js
// (buildExterior), converted onto the site’s kit. Cream plating round the
// same rooms you walk through (the shared shell’s hull()), the brass dome
// over the atrium with a halo on eight spokes, the garden’s glass roof in
// its curb, solar wings off the bay’s flanks, a mast and a dish on the bay’s
// roof, thrusters behind the screen room, tanks under the hall, and the
// station’s name over the mouth. Built inside the station (its `ext` zone)
// and alone for the map (universe/homeHull.js: the hull round the rooms’ boxes,
// ./plan.js’s SHELLS, with nothing inside it).
//
// What differs from his, for the bay built for a ship its true size: the
// wings, the mast and the dish stand where they stood against the larger
// bay (the wings off its flanks at its middle, the mast and the dish by its
// back corners), the name over the taller mouth, and the halo hung as much
// higher as the bay’s roof is, so it clears it.
//
//   buildExterior(ctx, M = plating(ctx)): M’s plate, plateDark and plateBrass
//   SURFACES: the painted surfaces it asks the maps for (exterior.test.js holds it to them), so the map can
//     paint them ahead, one a frame (universe/hullSteps.js)

import * as THREE from 'three';
import { createBuilder, mesh, glow, screenMat, canvasTex, FONT_D, FONT_M, TAU, S } from '../../../../../../lib/three/built/kit';
import { ACC, ACCH, AB, BAY, DOME, GB, HB, SB, SHELLS } from './plan';
import { plating } from './surfaces';

export const SURFACES = Object.freeze(['plating', 'micro', 'foil', 'solar', 'paint']);

const { hull, T: WT, CLAD } = S;
const SIDE = HB.x1 - 20; // metres his bay’s side walls moved out
const LIFT = HB.h - 14; // metres his bay’s roof went up

export function buildExterior(ctx, M = plating(ctx)) {
  const { L, zones } = ctx,
    Z = zones.ext,
    G = Z.group,
    b = createBuilder(G),
    O = WT + CLAD;
  // (alone for the map, no room was built: the hull goes round their boxes)
  ctx.rooms ??= Object.values(SHELLS).map((s) => ({ B: s.box, open: s.open, roof: s.roof !== false }));
  hull(ctx, { plate: M.plate, dark: M.plateDark, port: 0xffe1b0, portP: 0.13, accent: ACC, seed: 61, greeble: 0.7 });
  // atrium roof with the dome's seat cut out of it, and the brass dome over it
  const a2 = DOME.a + 1,
    top = AB.h + O,
    sh = new THREE.Shape();
  sh.moveTo(AB.x0 - O, -(AB.z0 - O));
  sh.lineTo(AB.x1 + O, -(AB.z0 - O));
  sh.lineTo(AB.x1 + O, -(AB.z1 + O));
  sh.lineTo(AB.x0 - O, -(AB.z1 + O));
  sh.closePath();
  const hp = new THREE.Path();
  hp.absarc(DOME.x, -DOME.z, a2 - 0.5, 0, TAU, true);
  sh.holes.push(hp);
  const rg = new THREE.ExtrudeGeometry(sh, { depth: CLAD, bevelEnabled: false, curveSegments: 64 });
  rg.rotateX(-Math.PI / 2);
  b.geo(M.plate, rg, 0, AB.h + WT, 0);
  const rise = 6.4,
    DR = (a2 * a2 + rise * rise) / (2 * rise),
    yc = top + rise - DR,
    th = Math.asin(a2 / DR);
  const dg = new THREE.SphereGeometry(DR, 72, 20, 0, TAU, 0, th),
    uv = dg.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 8, uv.getY(i) * 1.6);
  b.geo(M.plateBrass, dg, DOME.x, yc, DOME.z);
  for (let k = 0; k < 16; k++) b.geo(M.plateDark, new THREE.TorusGeometry(DR + 0.02, 0.13, 6, 24, th).rotateZ(Math.PI / 2 - th), DOME.x, yc, DOME.z, { ry: (k * TAU) / 16 });
  b.geo(M.plateDark, new THREE.TorusGeometry(a2, 0.32, 10, 96), DOME.x, top + 0.1, DOME.z, { rx: Math.PI / 2 });
  b.geo(
    L.brass,
    new THREE.LatheGeometry(
      [
        [1.3, 0],
        [1.1, 0.3],
        [0.5, 0.5],
        [0.3, 1.4],
        [0.42, 1.6],
        [0.2, 1.9],
        [0.07, 4.6],
        [0, 4.7],
      ].map((p) => new THREE.Vector2(p[0], p[1])),
      28,
    ),
    DOME.x,
    top + rise - 0.12,
    DOME.z,
  );
  const bl = mesh(G, new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff3020 }), DOME.x, top + rise + 4.7, DOME.z, { cast: false });
  Z.tick.push((t) => {
    const k = Math.max(0, Math.sin(t * 2.2)) ** 6;
    bl.material.color.setRGB(0.4 + 9 * k, 0.08 + 1.2 * k, 0.05);
  });
  for (let x = -21; x <= 21; x += 6) for (const z of [12.4, 24.4]) if (Math.hypot(x, z - DOME.z) > a2 + 2) b.box(M.plateDark, 2.6, 0.5, 2.2, x, top + 0.25, z);
  // the halo: a ring carried on eight spokes from the crown of the dome, lit along its rim (hung over the taller bay)
  const HR = 30,
    HY = 23 + LIFT,
    sy0 = top + rise - 1.2;
  b.geo(M.plate, new THREE.TorusGeometry(HR, 1.5, 14, 160), DOME.x, HY, DOME.z, { rx: Math.PI / 2, sz: 0.62 })
    .geo(M.plateDark, new THREE.TorusGeometry(HR - 1.56, 0.22, 6, 160), DOME.x, HY, DOME.z, { rx: Math.PI / 2 })
    .geo(M.plateDark, new THREE.TorusGeometry(HR + 1.56, 0.22, 6, 160), DOME.x, HY, DOME.z, { rx: Math.PI / 2 });
  b.geo(glow(0xffe1b0, 3), new THREE.TorusGeometry(HR, 0.12, 5, 160), DOME.x, HY - 0.95, DOME.z, { rx: Math.PI / 2, cast: false });
  for (let k = 0; k < 8; k++) {
    const a = (k * TAU) / 8 + TAU / 16,
      r0 = 2.2,
      r1 = HR - 1.4,
      len = Math.hypot(r1 - r0, HY - sy0),
      rm = (r0 + r1) / 2;
    b.cyl(M.plateDark, 0.2, len, DOME.x + Math.cos(a) * rm, (HY + sy0) / 2, DOME.z + Math.sin(a) * rm, { rz: -(Math.PI / 2 - Math.atan2(HY - sy0, r1 - r0)), ry: -a, seg: 10, r2: 0.14 });
    for (let q = 0; q < 3; q++) {
      const aa = a + ((q - 1) * TAU) / 24;
      b.box(M.plateDark, 2.2, 1.1, 3.6, DOME.x + Math.cos(aa) * HR, HY + (q === 1 ? 0.9 : -0.1), DOME.z + Math.sin(aa) * HR, { ry: -aa });
    }
  }
  // the garden's glass roof sits in a curb
  for (const [x0, x1, z0, z1] of [
    [GB.x0 - O, GB.x1 + O, GB.z0 - O, GB.z0],
    [GB.x0 - O, GB.x1 + O, GB.z1, GB.z1 + O],
    [GB.x0 - O, GB.x0, GB.z0, GB.z1],
    [GB.x1, GB.x1 + O, GB.z0, GB.z1],
  ])
    b.bb(M.plate, x0, x1, GB.h, GB.h + O + 0.3, z0, z1);
  // solar wings off the bay's flanks (at its middle)
  const WZ = (HB.z0 + HB.z1) / 2;
  for (const s of [-1, 1]) {
    const x0 = s * (HB.x1 + O);
    b.cyl(M.plateDark, 0.5, 9, x0 + s * 4.5, 8.5, WZ, { rz: Math.PI / 2, seg: 16 }).cyl(L.foil, 0.9, 2.2, x0 + s * 1.2, 8.5, WZ, { rz: Math.PI / 2, seg: 20 });
    for (const dz of [-6.3, 6.3]) {
      b.box(L.solar, 22, 0.12, 11, x0 + s * 20, 8.5, WZ + dz, { rx: -0.42 });
      b.box(M.plateDark, 22.4, 0.2, 0.3, x0 + s * 20, 8.5, WZ + dz, { rx: -0.42 });
    }
    b.cyl(M.plateDark, 0.28, 24, x0 + s * 20, 8.5, WZ, { rz: Math.PI / 2, seg: 12 }).box(M.plateDark, 0.5, 0.5, 13.5, x0 + s * 9, 8.5, WZ).box(M.plateDark, 0.5, 0.5, 13.5, x0 + s * 31, 8.5, WZ);
  }
  // mast on the bay roof, thrusters behind the screen room, tanks under the hall
  const ht = HB.h + O,
    MX = -13 - SIDE;
  b.cyl(M.plateDark, 0.5, 1.2, MX, ht + 0.6, -5, { seg: 12 }).cyl(M.plateDark, 0.16, 13, MX, ht + 7, -5, { seg: 8 });
  for (const y of [4, 8, 11.5]) b.box(M.plateDark, 3.4 - y * 0.2, 0.1, 0.1, MX, ht + y, -5).box(M.plateDark, 0.1, 0.1, 3.4 - y * 0.2, MX, ht + y, -5);
  b.geo(L.pWhite, new THREE.SphereGeometry(1.5, 24, 12, 0, TAU, 0, 1.2), 9 + SIDE, ht + 0.2, -8, { rx: Math.PI, sy: 0.5 }).cyl(M.plateDark, 0.12, 1.6, 9 + SIDE, ht + 0.8, -8, { seg: 8 });
  for (const s of [-1, 1]) {
    b.geo(
      M.plateDark,
      new THREE.LatheGeometry(
        [
          [0.7, 0],
          [0.9, 0.4],
          [1.5, 2.4],
          [1.6, 2.6],
          [1.45, 2.6],
          [0.8, 0.5],
          [0.5, 0.1],
        ].map((p) => new THREE.Vector2(p[0], p[1])),
        28,
      ),
      s * 4,
      4.5,
      SB.z1 + O - 0.1,
      { rx: Math.PI / 2 },
    );
    b.cyl(glow(0x8fc8ff, 3), 0.75, 0.05, s * 4, 4.5, SB.z1 + O + 0.5, { rx: Math.PI / 2, seg: 24, cast: false });
  }
  for (const x of [-12, 12])
    b.cyl(L.foil, 1.5, 11, x, -2.9, 18.4, { rz: Math.PI / 2, seg: 24 })
      .geo(L.foil, new THREE.SphereGeometry(1.5, 20, 12), x - 5.5, -2.9, 18.4)
      .geo(L.foil, new THREE.SphereGeometry(1.5, 20, 12), x + 5.5, -2.9, 18.4);
  b.finish();
  // the station's name over the mouth
  const st = canvasTex(2048, 320, (c, w, h) => {
    c.fillStyle = '#0a0c10';
    c.fillRect(0, 0, w, h);
    c.fillStyle = ACCH;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 250px ${FONT_D}`;
    c.fillText('H O M E', w / 2, h * 0.5 + 8);
    c.font = `500 46px ${FONT_M}`;
    c.textAlign = 'left';
    c.fillText('THE CONCOURSE', 60, 70);
    c.textAlign = 'right';
    c.fillText('TP · STATION 01 OF 06', w - 60, 70);
  });
  ctx.L.own?.(st);
  mesh(G, new THREE.PlaneGeometry(22, 3.44), screenMat(st, 1.5, { transparent: false, side: THREE.FrontSide }), 0, BAY.mouth.y1 + 1.95, HB.z0 - O - 0.86, { ry: Math.PI, cast: false }).material.depthWrite = true;
}
