// The Home station’s hangar bay and its lift lobby: his runner’s
// stations/home.js (buildHangar, buildLobby), converted onto the site’s kit
// and built to ./plan.js’s HANGAR. He drew this bay round a twelve-metre
// fighter; the site’s ships are their true size, so the same walls, trusses,
// lamps and paint are laid over a room 108 by 156 m under 36 (./plan.js’s
// HANGAR: Projects’ true-size bay half as large again, a capital ship’s docking bay).
// Nothing is scaled: a bench, a sconce, a crate and a console are the size he
// made them. What stood by the back wall stands by it still; what stood by a
// side wall stands by that wall, out where it is now; what stood by the mouth
// stands by the mouth; and nothing stands on a pad’s line from the mouth to
// the back wall (the crates went to the walls). His rig hangs from the new
// roof over the same things, each lamp brighter by the square of how much
// further its light falls.
//
//   buildHangar(ctx, M), buildLobby(ctx, M)

import * as THREE from 'three';
import { createBuilder, mesh, glow, canvasTex, paintDecal, FONT_D, FONT_M, seeded, TAU, S, P } from '../../../../../../lib/three/built/kit';
import { ACC, ACCH, BAY, HANGAR, HB, LB, PANELS, SHELLS } from './plan';
import { PAGES } from './data';
import { wallPanel } from './surfaces';

const { room, field, bay, nameSign, decal, spot, point } = S;
// (how far each of his lamps’ light falls now against then: hung that much higher, brighter by its square)
const far = (y, his) => (y / his) ** 2;
const SIDE = HB.x1 - 20; // metres his side walls moved out: what stood by one stands by it

export function buildHangar(ctx, M) {
  const { L, zones } = ctx,
    Z = zones.hangar,
    PM = P.mats(ctx),
    b = createBuilder(Z.group),
    R = seeded(41),
    H = HB.h;
  room(ctx, Z, M.hangar, HB, { open: SHELLS.hangar.open, frame: L.brass });
  field(ctx, Z, 'n', HB, BAY.mouth, [1, 0.72, 0.34]);
  // (the bay’s three pads, largest first, his pads record: pad 01 painted with the station’s name, the two a fighter’s size with their numbers)
  bay(ctx, Z, HB, { mouth: 'n', way: 's', pads: HANGAR.pads.map((p) => ({ id: p.id, centre: [p.x, p.z], radius: p.r })), name: 'Home', sub: 'The concourse · pad 01', accent: ACC, truss: M.trim, pier: M.hangar.wall, lamp: 0xfff0dc });
  // the way in: a brass portal round the lobby door, the station's name over it
  b.box(L.brass, 0.5, 4.6, 0.3, -2.75, 2.3, -0.15).box(L.brass, 0.5, 4.6, 0.3, 2.75, 2.3, -0.15).box(L.brass, 6.6, 0.5, 0.36, 0, 4.6, -0.18).box(M.slate, 7.4, 0.12, 1.4, 0, 0.06, -0.7);
  nameSign(ctx, Z, 0, 6.3, -0.07, Math.PI, 9.6, 2.0, 'Home', 'Who I am, and what I do', ACCH);
  for (const s of [-1, 1]) P.plant(ctx, Z, s * 4.3, -1.3, { kind: 'palm', trunk: 2.3, len: 1.5, r: 0.46, h: 0.62, pot: L.brass, seed: 11 + s });
  // brass posts and a rope either side of the way from the pad to the door
  for (const s of [-1, 1]) {
    const zs = [-6.2, -4.5, -2.8];
    for (const z of zs)
      b.geo(
        L.brass,
        new THREE.LatheGeometry(
          [
            [0.15, 0],
            [0.15, 0.02],
            [0.03, 0.05],
            [0.022, 0.9],
            [0.04, 0.93],
            [0.045, 0.98],
            [0, 1.0],
          ].map((p) => new THREE.Vector2(p[0], p[1])),
          18,
        ),
        s * 1.7,
        0,
        z,
      );
    for (let k = 0; k < 2; k++)
      for (let q = 0; q < 6; q++) {
        const t0 = q / 6,
          t1 = (q + 1) / 6,
          y = (t) => 0.9 - Math.sin(t * Math.PI) * 0.2,
          za = zs[k] + (zs[k + 1] - zs[k]) * t0,
          zb = zs[k] + (zs[k + 1] - zs[k]) * t1;
        b.cyl(PM.wine, 0.017, Math.hypot(zb - za, y(t1) - y(t0)) + 0.01, s * 1.7, (y(t0) + y(t1)) / 2, (za + zb) / 2, { rx: Math.PI / 2 - Math.atan2(y(t1) - y(t0), zb - za), seg: 8 });
      }
  }
  // wall lights on the piers, long cloth banners between them
  const ban = L.own(
    canvasTex(256, 1024, (c, w, h) => {
      c.fillStyle = '#b8862e';
      c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 3) {
        c.fillStyle = `rgba(0,0,0,${0.04 + (y % 9) * 0.008})`;
        c.fillRect(0, y, w, 1);
      }
      c.strokeStyle = '#f1e6c8';
      c.lineWidth = 6;
      c.strokeRect(16, 16, w - 32, h - 32);
      c.lineWidth = 2;
      c.strokeRect(28, 28, w - 56, h - 56);
      c.translate(w / 2, h * 0.36);
      c.strokeStyle = '#f6ecd2';
      c.fillStyle = '#f6ecd2';
      c.beginPath();
      c.arc(0, 0, 26, 0, 7);
      c.fill();
      for (const r of [58, 84]) {
        c.lineWidth = 3;
        c.beginPath();
        c.ellipse(0, 0, r, r * 0.36, -0.35, 0, 7);
        c.stroke();
      }
      for (let k = 0; k < 6; k++) {
        const a = (k * TAU) / 6 + 0.3;
        c.beginPath();
        c.arc(Math.cos(a) * 84, Math.sin(a) * 84 * 0.36 - Math.cos(a) * 84 * 0.12, 6, 0, 7);
        c.fill();
      }
      c.font = `700 54px ${FONT_D}`;
      c.textAlign = 'center';
      c.fillText('HOME', 0, 190);
      c.font = `500 17px ${FONT_M}`;
      c.fillText('THE CONCOURSE', 0, 226);
    }),
  );
  const banM = L.plain({ map: ban, roughness: 0.86, metalness: 0, side: THREE.DoubleSide }, 0);
  for (const s of [-1, 1]) {
    for (const z of [-21, -14, -7]) P.sconce(ctx, b, s * (19.3 + SIDE), 4.4, z, (-s * Math.PI) / 2, { i: 7 });
    for (const z of [-24.5, -17.5, -10.5, -3.5]) {
      if (s < 0 && z === -10.5) continue;
      mesh(Z.group, new THREE.PlaneGeometry(2.3, 7.6), banM, s * (19.86 + SIDE), 7.4, z, { ry: (-s * Math.PI) / 2, cast: false });
      b.cyl(L.brass, 0.035, 2.7, s * (19.82 + SIDE), 11.25, z, { rx: Math.PI / 2, seg: 10 });
    }
    P.bench(ctx, Z, s * (18.6 + SIDE), -14, (-s * Math.PI) / 2, { w: 3, mat: PM.oxblood });
  }
  // freight waiting by the walls (his three stacks, each by the wall it stood by: off the pads’ lines)
  const FREIGHT = [
    [-15.5 - SIDE, -3.2, 3],
    [15.2 + SIDE, -3.6, 2],
    [-16.4 - SIDE, -24.2, 2],
  ];
  for (const [x, z, n] of FREIGHT)
    for (let k = 0; k < n; k++) {
      const s = 1.1 - k * 0.12;
      b.box([L.crateSand, L.crateOlive, L.crateGrey][(k + n) % 3], s * 1.3, s, s, x + (R() - 0.5) * 0.3, s / 2 + (k ? 1.1 + (k - 1) * 0.98 : 0) * 1, z + (R() - 0.5) * 0.3, { ry: (R() - 0.5) * 0.5 });
    }
  for (const [x, z] of FREIGHT) ctx.blocks.push([x, 0, z, 1.25]);
  b.finish();
  // the departures board: the six stations, and the way to them (his shared one; its card the site’s directory)
  const D = PANELS.departures;
  S.departures(ctx, Z, D.side, HB, D.a, D.y, ACCH, { w: D.w, slot: D.slot });
  // step outside: his EVA console, by the mouth beside its east jamb (his stood inside the mouth’s span, which is a
  // pad’s line now)
  P.consoleStand(ctx, Z, HANGAR.door.half + 5, HB.z0 + 2.7, 0.3, '#6fd6ff', 'EVA', 'step outside the station', 'Go outside', () => {
    ctx.act.stop('ext');
    return 'The airlock cycles from your ship: board her and lift off to go outside.';
  });
  // the pool: his four lamps and four small lights, over the same things (pad 01’s key and its fill, the way in to
  // the lobby, the mouth), hung from the new roof, each brighter by the square of how much further its light falls
  const [PX, PZ] = BAY.pad;
  Z.rig = {
    spots: [
      spot([PX + 7, H - 0.8, PZ + 7], [PX, 1.2, PZ], 3200 * far(H - 0.8, 13.2), { a: 0.74, pen: 0.7, d: 80 }),
      spot([PX - 11, H - 0.8, PZ - 4], [PX - 1, 1, PZ + 1], 1600 * far(H - 0.8, 13.2), { c: 0xcfe2ff, a: 0.72, d: 80 }),
      spot([0, H - 1.4, -6.5], [0, 0, -1.6], 1500 * far(H - 1.4, 12.6), { a: 0.95, d: 50 }),
      spot([0, H - 1, HB.z0 + 6], [0, 0, HB.z0 + 3.5], 1200 * far(H - 1, 13), { c: 0xffe6c2, a: 1, d: 50 }),
    ],
    points: [
      point([-18.2 - SIDE, 4.8, -14], 70, { c: 0xffd9a8, d: 16 }),
      point([18.2 + SIDE, 4.8, -14], 70, { c: 0xffd9a8, d: 16 }),
      point([0, 4.2, -1.6], 46, { c: 0xffd9a8, d: 10 }),
      point([0, BAY.mouth.y1 - 1.5, HB.z0 + 0.8], 170 * far(BAY.mouth.y1 - 1.5, 9.5), { c: 0xffc070, d: 45 }),
    ],
  };
}

export function buildLobby(ctx, M) {
  const { L, zones } = ctx,
    Z = zones.lobby,
    b = createBuilder(Z.group);
  room(ctx, Z, M.lobby, LB, { open: SHELLS.lobby.open, cove: 0xffe2b0, coveIn: 0.5, skirt: L.brass, frame: L.brass });
  // two lifts either side of the way in
  for (const s of [-1, 1]) {
    const x = s * 4.05,
      z = LB.z0;
    b.box(L.brass, 2.1, 2.9, 0.12, x, 1.45, z + 0.06).box(L.brushedDark, 0.86, 2.5, 0.05, x - 0.44, 1.27, z + 0.14).box(L.brushedDark, 0.86, 2.5, 0.05, x + 0.44, 1.27, z + 0.14).box(L.blackMetal, 0.03, 2.5, 0.06, x, 1.27, z + 0.15);
    b.box(L.blackMetal, 0.9, 0.22, 0.04, x, 3.12, z + 0.1)
      .box(glow(ACC, 3), 0.16, 0.1, 0.02, x - 0.22, 3.12, z + 0.125, { cast: false })
      .box(glow(0x7d8794, 1), 0.16, 0.1, 0.02, x + 0.22, 3.12, z + 0.125, { cast: false });
    b.box(L.brass, 0.12, 0.2, 0.03, x + s * -1.25, 1.2, z + 0.03).cyl(glow(ACC, 4), 0.022, 0.012, x + s * -1.25, 1.24, z + 0.05, { rx: Math.PI / 2, seg: 10, cast: false });
  }
  // a brass ring of light overhead, a compass let into the floor
  b.geo(L.brass, new THREE.TorusGeometry(1.5, 0.05, 10, 64), 0, 4.1, 5.2, { rx: Math.PI / 2 }).geo(glow(0xffe2b0, 5), new THREE.TorusGeometry(1.5, 0.022, 6, 64), 0, 4.045, 5.2, { rx: Math.PI / 2, cast: false });
  for (let k = 0; k < 3; k++) b.cyl(L.blackMetal, 0.008, 0.9, Math.cos((k * TAU) / 3) * 1.5, 4.55, 5.2 + Math.sin((k * TAU) / 3) * 1.5, { seg: 6, cast: false });
  for (const [x, z] of [
    [-5.2, 8.4],
    [5.2, 8.4],
  ])
    P.plant(ctx, Z, x, z, { kind: 'fern', r: 0.36, h: 0.62, len: 0.9, pot: L.brass });
  for (const s of [-1, 1]) for (const z of [2.9, 7.5]) P.sconce(ctx, b, s * LB.x1 - s * 0.02, 2.7, z, (-s * Math.PI) / 2);
  b.finish();
  decal(
    Z,
    paintDecal(
      1024,
      1024,
      (c, w) => {
        c.translate(w / 2, w / 2);
        c.strokeStyle = '#b08d57';
        c.fillStyle = '#b08d57';
        c.lineWidth = 10;
        c.beginPath();
        c.arc(0, 0, 470, 0, 7);
        c.stroke();
        c.lineWidth = 4;
        c.beginPath();
        c.arc(0, 0, 430, 0, 7);
        c.stroke();
        for (let k = 0; k < 16; k++) {
          c.save();
          c.rotate((k * TAU) / 16);
          const l = k % 4 === 0 ? 420 : k % 2 === 0 ? 300 : 190;
          c.beginPath();
          c.moveTo(0, -l);
          c.lineTo(l * 0.085, 0);
          c.lineTo(-l * 0.085, 0);
          c.closePath();
          c.globalAlpha = k % 2 ? 0.55 : 0.9;
          c.fill();
          c.restore();
        }
        c.globalAlpha = 1;
        c.fillStyle = '#3a3128';
        c.beginPath();
        c.arc(0, 0, 44, 0, 7);
        c.fill();
      },
      0.25,
      31,
    ),
    3.4,
    3.4,
    0,
    5.2,
    0,
    0.007,
    { rough: 0.3 },
  );
  // the directory on the west wall (the site’s every page a step away: its card, homeWords.js’s `directory`)
  const dir = canvasTex(1024, 1100, (c, w, h) => {
    c.fillStyle = '#07090c';
    c.fillRect(0, 0, w, h);
    c.fillStyle = ACCH;
    c.fillRect(0, 0, w, 12);
    c.font = `500 28px ${FONT_M}`;
    c.fillText('LIFT LOBBY', 56, 86);
    c.font = `700 92px ${FONT_D}`;
    c.fillStyle = '#f4efe2';
    c.fillText('Directory', 54, 184);
    PAGES.forEach((p, i) => {
      const y = 300 + i * 132;
      c.fillStyle = p.accent;
      c.fillRect(56, y - 58, 12, 92);
      c.font = `700 56px ${FONT_D}`;
      c.fillStyle = '#f4efe2';
      c.fillText(p.label, 96, y - 8);
      c.font = `500 30px ${FONT_D}`;
      c.fillStyle = '#b9c2cc';
      c.fillText(p.line, 96, y + 34);
    });
  });
  wallPanel(ctx, 'directory', { title: 'Directory', accent: ACCH }, { tex: dir, label: 'Read the directory' });
  // (his board of things to do on the east wall is the site’s live board there: the dock draws it, ../../home.js’s
  // `board`, each row ticked as it is done)
  Z.rig = {
    spots: [spot([-1.2, 4.7, 5.2], [-6, 2.4, 5.2], 240, { a: 0.8, d: 9 }), spot([1.2, 4.7, 5.2], [6, 2.4, 5.2], 240, { a: 0.8, d: 9 }), spot([0, 4.8, 5.2], [0, 0, 5.2], 420, { a: 0.8, d: 8 })],
    points: [point([0, 3.6, 5.2], 34, { c: 0xffe2b0, d: 9 }), point([0, 2.6, 2], 14, { c: 0xffd9a8, d: 6 })],
  };
}
