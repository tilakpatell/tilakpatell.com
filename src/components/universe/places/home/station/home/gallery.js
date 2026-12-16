// The Home station’s observation gallery (south-east, two walls of glass)
// and its screen room (straight ahead): his runner’s
// stations/home_wings.js (buildGallery, buildScreen), converted onto the
// site’s kit, his numbers kept. What plays on the screen room’s wall is the
// dock’s own screen, the Home page itself going slowly down it, where his
// slides of it played (homeDress.js draws it where ../../home.js’s `screen`
// says, the size his was); walking into it is the way into the page.
//
//   buildGallery(ctx, M), buildScreen(ctx, M)

import * as THREE from 'three';
import { createBuilder, mesh, glow, hot, canvasTex, FONT_D, FONT_M, seeded, TAU, S, P } from '../../../../../../lib/three/built/kit';
import { ACC, OB, POSTCARD_AT, SB, SCOPE, SCREEN, SHELLS } from './plan';
import { SCOPE_SAYS, WORLDS } from './data';
import { postcard, wallPanel } from './surfaces';

const { room, spot, point } = S;

export function buildGallery(ctx, M) {
  const { L, zones } = ctx,
    Z = zones.gallery,
    PM = P.mats(ctx),
    b = createBuilder(Z.group),
    R = seeded(97),
    cool = 0x7fb2ff;
  room(ctx, Z, M.gallery, OB, { open: SHELLS.gallery.open, cove: cool, coveI: 5, coveIn: 0.5, skirt: L.brass, frame: L.brass });
  // a strip of light under each sill, a brass rail in front of the glass
  b.box(glow(cool, 3), 13.6, 0.02, 0.03, 17.2, 0.5, OB.z1 - 0.03, { cast: false }).box(glow(cool, 3), 0.03, 0.02, 9.6, OB.x1 - 0.03, 0.5, 33.6, { cast: false });
  b.cyl(L.brass, 0.025, 13.8, 17.2, 1.02, OB.z1 - 0.5, { rz: Math.PI / 2, seg: 10 }).cyl(L.brass, 0.025, 9.8, OB.x1 - 0.5, 1.02, 33.6, { rx: Math.PI / 2, seg: 10 });
  for (let x = 10.4; x <= 24.1; x += 2.28) b.cyl(L.brass, 0.02, 1.02, x, 0.51, OB.z1 - 0.5, { seg: 8 });
  for (let z = 28.8; z <= 38.5; z += 2.4) b.cyl(L.brass, 0.02, 1.02, OB.x1 - 0.5, 0.51, z, { seg: 8 });
  // loungers in pairs, turned to the windows, a side table between each pair
  const pair = (x, z, ry, card) => {
    const dx = Math.cos(ry) * 0.78,
      dz = -Math.sin(ry) * 0.78;
    P.armchair(ctx, Z, x - dx, z - dz, ry, { mat: PM.navy, base: PM.darkwood });
    P.armchair(ctx, Z, x + dx, z + dz, ry, { mat: PM.navy, base: PM.darkwood });
    const tx = x + Math.sin(ry) * 0.2,
      tz = z + Math.cos(ry) * 0.2;
    P.roundTable(ctx, Z, tx, tz, { r: 0.24, h: 0.52, top: L.brass });
    if (card != null) postcard(ctx, Z, card, ...POSTCARD_AT[card]); // (./plan.js’s, where this table stands)
    else {
      const tb = createBuilder(Z.group);
      P.books(ctx, tb, R, tx, 0.52, tz, 2);
      tb.finish();
    }
  };
  pair(13.4, 37.2, 0, 4);
  pair(18.6, 37.2, 0, null);
  pair(23, 31.4, Math.PI / 2, 5);
  P.rug(ctx, Z, M.wineRug, 16, 36.9, 9.4, 3);
  P.telescope(ctx, Z, SCOPE.at[0], SCOPE.at[1], 0.72, { tilt: 0.12 });
  // (his telescope flew the camera to its eyepiece and showed a card; in the dock the camera is yours, so it is one
  // of the station’s things to do, home/home.js’s `scope` row: the plan stands its spot at SCOPE and E says his line)
  hot(ctx, 'gallery', Z.group, [1.4, 2, 1.4], [SCOPE.at[0], 1.1, SCOPE.at[1]], 'Look through the telescope', () => SCOPE_SAYS, 6, [0, 1.3, 0]).userData.hot.use = 'scope';
  // the globe of light on its stand
  const gx = 12.3,
    gz = 30.3;
  b.geo(
    L.brass,
    new THREE.LatheGeometry(
      [
        [0.5, 0],
        [0.5, 0.04],
        [0.12, 0.1],
        [0.06, 0.3],
        [0.06, 0.86],
        [0.16, 0.92],
        [0.2, 1.0],
      ].map((p) => new THREE.Vector2(p[0], p[1])),
      28,
    ),
    gx,
    0,
    gz,
  );
  b.geo(L.brass, new THREE.TorusGeometry(1.12, 0.03, 8, 72, Math.PI), gx, 2.1, gz, { rz: -Math.PI / 2 + 0.4 });
  ctx.blocks.push([gx, 0, gz, 1.2]);
  const gt = ctx.L.own(
    canvasTex(1024, 512, (c, w, h) => {
      c.fillStyle = '#04101e';
      c.fillRect(0, 0, w, h);
      const Rr = seeded(4);
      c.strokeStyle = 'rgba(159,208,255,.32)';
      c.lineWidth = 1;
      for (let k = 1; k < 12; k++) {
        c.beginPath();
        c.moveTo(0, (h * k) / 12);
        c.lineTo(w, (h * k) / 12);
        c.stroke();
      }
      for (let k = 0; k < 24; k++) {
        c.beginPath();
        c.moveTo((w * k) / 24, 0);
        c.lineTo((w * k) / 24, h);
        c.stroke();
      }
      for (let k = 0; k < 22; k++) {
        const x = Rr() * w,
          y = h * (0.18 + Rr() * 0.64);
        for (let q = 0; q < 26; q++) {
          const a = Rr() * TAU,
            d = Rr() * 60,
            r = 10 + Rr() * 34;
          c.fillStyle = 'rgba(159,208,255,.07)';
          for (const ox of [-w, 0, w]) {
            c.beginPath();
            c.ellipse(x + ox + Math.cos(a) * d * 1.6, y + Math.sin(a) * d, r * 1.5, r, 0, 0, 7);
            c.fill();
          }
        }
      }
      WORLDS.forEach((wd, i) => {
        const x = (i * 197 + 60) % w,
          y = h * (0.2 + ((i * 53) % 60) / 100);
        c.fillStyle = wd[2];
        c.beginPath();
        c.arc(x, y, 7, 0, 7);
        c.fill();
        c.strokeStyle = wd[2];
        c.beginPath();
        c.arc(x, y, 15, 0, 7);
        c.stroke();
      });
    }),
  );
  const globe = mesh(Z.group, new THREE.SphereGeometry(1.05, 48, 32), new THREE.MeshBasicMaterial({ map: gt, color: new THREE.Color(1.1, 1.2, 1.5), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), gx, 2.1, gz, { cast: false });
  globe.rotation.z = 0.4;
  ctx.noAO.push(globe);
  mesh(Z.group, new THREE.SphereGeometry(0.98, 32, 20), L.plain({ color: 0x05101c, metalness: 0, roughness: 0.2 }), gx, 2.1, gz, { cast: false });
  Z.tick.push((t, dt) => {
    globe.rotation.y += dt * 0.12;
  });
  for (const [x, z] of [
    [10, 38.6],
    [10, 28.6],
  ])
    P.plant(ctx, Z, x, z, { kind: 'palm', trunk: 1.4, r: 0.36, h: 0.56, pot: L.brass, seed: z | 0 });
  b.finish();
  const wl = canvasTex(1024, 1130, (c, w) => {
    c.fillStyle = '#060a10';
    c.fillRect(0, 0, w, 1130);
    c.fillStyle = '#9fd0ff';
    c.fillRect(0, 0, w, 12);
    c.font = `500 28px ${FONT_M}`;
    c.fillText(`${WORLDS.length} WORLDS BEYOND THE HOME SYSTEM`, 56, 88);
    c.fillStyle = '#f2f6fa';
    c.font = `700 84px ${FONT_D}`;
    c.fillText('Out of the windows', 54, 184);
    // (a row a world: his thirteen at 62 px; more are set closer, never cut)
    const step = Math.min(62, 800 / Math.max(1, WORLDS.length));
    WORLDS.forEach((wd, i) => {
      const y = 280 + i * step;
      c.fillStyle = wd[2];
      c.beginPath();
      c.arc(72, y - 12, 11, 0, 7);
      c.fill();
      c.fillStyle = '#eef3f8';
      c.font = `600 38px ${FONT_D}`;
      c.fillText(wd[0], 104, y);
      c.fillStyle = '#93a4b6';
      c.font = `500 24px ${FONT_M}`;
      c.textAlign = 'right';
      c.fillText(wd[1].toUpperCase(), w - 56, y - 2);
      c.textAlign = 'left';
    });
  });
  wallPanel(ctx, 'worlds', { title: 'Out of the windows', accent: '#9fd0ff' }, { tex: wl });
  Z.rig = {
    spots: [
      spot([gx, 6.7, gz], [gx, 1, gz], 360, { c: 0x9fd0ff, a: 0.6, d: 9 }),
      spot([12.6, 6.4, 34.2], [OB.x0, 2.8, 34.2], 280, { a: 0.75, d: 9 }),
      spot([16, 6.7, 35.4], [16, 0, 37], 700, { c: 0xffe2bd, a: 1.0, d: 10 }),
      spot([21.2, 6.7, 31.4], [22.8, 0, 31.4], 520, { c: 0xffe2bd, a: 0.9, d: 10 }),
    ],
    points: [point([gx, 2.1, gz], 70, { c: 0x9fd0ff, d: 10 }), point([17.2, 5.2, 36.4], 130, { c: 0xa9c8ff, d: 13 }), point([22, 5.2, 32], 100, { c: 0xa9c8ff, d: 12 }), point([15, 4.6, 30], 80, { c: 0xffe2bd, d: 11 })],
  };
}

export function buildScreen(ctx, M) {
  const { L, zones } = ctx,
    Z = zones.screen,
    PM = P.mats(ctx),
    b = createBuilder(Z.group),
    SW = SCREEN.w,
    SH = SCREEN.h,
    sy = SCREEN.y,
    zs = SB.z1 - 0.12;
  room(ctx, Z, M.screen, SB, { open: SHELLS.screen.open, skirt: L.brass, frame: L.brass });
  // the screen in a brass frame, wine curtains drawn back either side
  b.box(L.blackMetal, SW + 0.5, SH + 0.5, 0.1, 0, sy, SB.z1 - 0.06)
    .box(L.brass, SW + 0.7, 0.12, 0.16, 0, sy + SH / 2 + 0.3, zs)
    .box(L.brass, SW + 0.7, 0.12, 0.16, 0, sy - SH / 2 - 0.3, zs)
    .box(L.brass, 0.12, SH + 0.7, 0.16, -SW / 2 - 0.3, sy, zs)
    .box(L.brass, 0.12, SH + 0.7, 0.16, SW / 2 + 0.3, sy, zs);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 11; k++) b.cyl(PM.wine, 0.14, 8.2, s * (5.75 + k * 0.2), 4.1, SB.z1 - 0.22 - (k % 2) * 0.1, { seg: 10, tile: 0.5 });
    b.cyl(L.brass, 0.03, 2.6, s * 6.8, 8.3, SB.z1 - 0.3, { rz: Math.PI / 2, seg: 8 });
  }
  b.box(PM.darkwood, SW + 3.6, 0.5, 1.5, 0, 0.25, SB.z1 - 0.75).box(L.brass, SW + 3.6, 0.03, 0.04, 0, 0.5, SB.z1 - 1.5);
  for (const s of [-1, 1]) {
    b.box(glow(ACC, 2.5), 0.03, 0.02, 10.6, s * (SB.x1 - 0.04), 0.2, 33.4, { cast: false });
    for (const z of [29.6, 33.2, 36.4]) P.sconce(ctx, b, s * (SB.x1 - 0.02), 3.2, z, (-s * Math.PI) / 2, { i: 3.5 });
  }
  for (let x = -6; x <= 6; x += 4) for (const z of [30, 34]) b.cyl(L.blackMetal, 0.16, 0.04, x, SB.h - 0.02, z, { seg: 16, cast: false }).cyl(glow(0xffd9a8, 2.5), 0.1, 0.012, x, SB.h - 0.045, z, { seg: 16, cast: false });
  b.finish();
  P.sofa(ctx, Z, -3.5, 32.3, 0, { w: 3, mat: PM.wine, base: PM.darkwood, pillow: PM.sand });
  P.sofa(ctx, Z, 3.5, 32.3, 0, { w: 3, mat: PM.wine, base: PM.darkwood, pillow: PM.sand });
  for (const s of [-1, 1]) {
    P.roundTable(ctx, Z, s * 5.7, 32.5, { r: 0.28, h: 0.5, top: L.brass });
    P.plant(ctx, Z, s * 7, 28.6, { kind: 'palm', trunk: 1.6, r: 0.36, h: 0.56, pot: L.brass, seed: 5 + s });
  }
  // (what plays: the dock’s screen, the Home page itself, where his slides of it played; and his light on it)
  Z.rig = {
    spots: [spot([-3.5, 8.7, 31.6], [-3.5, 0, 32.4], 260, { c: 0xffd9a8, a: 0.62, d: 11 }), spot([3.5, 8.7, 31.6], [3.5, 0, 32.4], 260, { c: 0xffd9a8, a: 0.62, d: 11 }), spot([0, 8.6, 34.6], [0, 0, 37.6], 200, { c: 0xcfd8ff, a: 0.9, d: 12 })],
    points: [point([0, sy, SB.z1 - 2.2], 160, { c: 0xd8dcff, d: 16 }), point([-6.6, 3.6, 33.2], 60, { c: 0xffd9a8, d: 10 }), point([6.6, 3.6, 33.2], 60, { c: 0xffd9a8, d: 10 }), point([0, 5, 29], 50, { c: 0xffd9a8, d: 10 })],
  };
}
