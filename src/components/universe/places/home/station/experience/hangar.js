// The Experience station’s hangar bay and its lobby: his runner’s
// stations/experience.js (buildHangar, buildLobby), converted onto the site’s
// kit and built to ./plan.js’s HANGAR, as Home’s (../home/hangar.js). He drew
// this bay round a twelve-metre fighter; the site’s ships are their true size,
// so the same walls, trusses, lamps and stone are laid over a room 72 by 104 m
// under 24. Nothing is scaled: a pylon, a bench, a sconce, a crate and a
// console are the size he made them. What stood by the back wall stands by it
// still; what stood by a side wall stands by that wall, out where it is now;
// what stood by the mouth stands by the mouth; and nothing stands on a pad’s
// line from the mouth to the pad. His rig hangs from the new roof over the
// same things, each lamp brighter by the square of how much further its light
// falls.
//
//   buildHangar(ctx, M), buildLobby(ctx, M)

import * as THREE from 'three';
import { createBuilder, mesh, glow, screenMat, canvasTex, paintDecal, FONT_D, FONT_M, seeded, TAU, S, P } from '../../../../../../lib/three/built/kit';
import { ACC, ACCH, BAY, HANGAR, HB, LB, SHELLS, WARM, alcove } from './plan';
import { ROLES, YEAR } from './data';

const { room, field, bay, nameSign, decal, panel, spot, point } = S;
// (how far each of his lamps’ light falls now against then: hung that much higher, brighter by its square)
const far = (y, his) => (y / his) ** 2;
const SIDE = HB.x1 - 20; // metres his side walls moved out: what stood by one stands by it

export function buildHangar(ctx, M) {
  const { L, zones } = ctx,
    Z = zones.hangar,
    PM = P.mats(ctx),
    b = createBuilder(Z.group),
    R = seeded(43),
    H = HB.h;
  room(ctx, Z, M.hangar, HB, { open: SHELLS.hangar.open, frame: M.bronze });
  field(ctx, Z, 'n', HB, BAY.mouth, [1, 0.6, 0.26]);
  // (the bay’s three pads, largest first, as Home’s: pad 01 painted with the station’s name)
  bay(ctx, Z, HB, { mouth: 'n', way: 's', pads: HANGAR.pads.map((p) => ({ id: p.id, centre: [p.x, p.z], radius: p.r })), name: 'Experience', sub: 'The hall of roles · pad 01', accent: ACC, truss: M.steel, pier: M.hangar.wall, lamp: 0xffe9d0 });
  // the way in: a stone portal, the station's name over it
  b.box(M.stone, 1, 5.2, 0.7, -3, 2.6, -0.36)
    .box(M.stone, 1, 5.2, 0.7, 3, 2.6, -0.36)
    .box(M.block, 7.6, 0.7, 0.8, 0, 5.55, -0.4)
    .box(M.bronze, 7.8, 0.1, 0.9, 0, 5.95, -0.4)
    .box(M.bronze, 7.8, 0.08, 0.9, 0, 5.18, -0.4)
    .box(M.block, 8, 0.12, 1.6, 0, 0.06, -0.8);
  nameSign(ctx, Z, 0, 7.4, -0.07, Math.PI, 10.6, 2.0, 'Experience', 'Six roles, AWS to SRC', ACCH);
  for (const sx of [-1, 1]) ctx.blocks.push([sx * 3, 0, -0.36, 0.6]);
  // six pylons along the way from the pad to the door, the oldest role first (behind the pad, by the back wall: as his)
  ROLES.forEach((r, i) => {
    const s = i % 2 ? 1 : -1,
      k = Math.floor(i / 2),
      x = s * 3.4,
      z = -6.3 + k * 1.85,
      g = P.grp(Z.group, x, 0, z, Math.PI - s * 0.5),
      pb = createBuilder(g);
    pb.box(M.block, 0.82, 0.16, 0.5, 0, 0.08, 0)
      .box(M.stone, 0.7, 2.5, 0.38, 0, 1.41, 0)
      .box(M.bronze, 0.78, 0.07, 0.46, 0, 2.7, 0)
      .box(glow(new THREE.Color(r.accent).getHex(), 3), 0.7, 0.025, 0.02, 0, 0.19, 0.2, { cast: false });
    pb.finish();
    const t = canvasTex(256, 880, (c, w, h) => {
      c.fillStyle = '#0b0d11';
      c.fillRect(0, 0, w, h);
      c.fillStyle = r.accent;
      c.fillRect(0, 0, w, 8);
      c.textAlign = 'center';
      c.fillStyle = ACCH;
      c.font = `500 30px ${FONT_M}`;
      c.fillText(`0${i + 1} / 06`, w / 2, 70);
      c.fillStyle = '#f2ede2';
      c.font = `700 96px ${FONT_D}`;
      c.fillText(YEAR(r), w / 2, 190);
      c.save();
      c.translate(w / 2 + 22, h - 60);
      c.rotate(-Math.PI / 2);
      c.textAlign = 'left';
      c.fillStyle = r.accent;
      c.font = `700 84px ${FONT_D}`;
      c.fillText(r.short.toUpperCase(), 0, 0);
      c.restore();
    });
    const pm = screenMat(t, 1.1, { transparent: false, side: THREE.FrontSide });
    pm.depthWrite = true;
    mesh(g, new THREE.PlaneGeometry(0.56, 1.93), pm, 0, 1.5, 0.192, { cast: false });
    mesh(g, new THREE.PlaneGeometry(0.56, 1.93), pm, 0, 1.5, -0.192, { ry: Math.PI, cast: false });
    ctx.blocks.push([x, 0, z, 0.52]);
  });
  // wall lights on the piers, a frieze down the east wall, benches (each by the wall it stood by)
  for (const s of [-1, 1]) {
    for (const z of [-21, -14, -7]) P.sconce(ctx, b, s * (19.3 + SIDE), 4.4, z, (-s * Math.PI) / 2, { i: 6, cup: M.steel });
    P.bench(ctx, Z, s * (18.6 + SIDE), -17.5, (-s * Math.PI) / 2, { w: 3, mat: PM.black, base: M.block, leg: M.bronze });
  }
  for (const [z, t, u] of [
    [-17.5, '2025 — 2026', 'Apr 2025 to today'],
    [-10.5, 'The hall of roles', 'An alcove for each role'],
    [-3.5, 'Six roles', 'AWS to SRC'],
  ])
    nameSign(ctx, Z, HB.x1 - 0.07, 6.9, z, -Math.PI / 2, 5, 1.5, t, u, ACCH);
  // exhibits in transit: crates by the walls (his four stacks, each by the wall it stood by: off the pads’ lines)
  const CRATES = [
    [-15.5 - SIDE, -3.2, 2],
    [15.4 + SIDE, -3.4, 3],
    [-16.4 - SIDE, -24.2, 2],
    [16.2 + SIDE, -23.6, 1],
  ];
  for (const [x, z, n] of CRATES) {
    for (let k = 0; k < n; k++) {
      const s = 1.2 - k * 0.16;
      b.box([L.crateGrey, L.crateSand, L.crateOlive][(k + n) % 3], s * 1.3, s, s, x + (R() - 0.5) * 0.3, s / 2 + (k ? 1.2 + (k - 1) * 1.04 : 0), z + (R() - 0.5) * 0.3, { ry: (R() - 0.5) * 0.5 });
    }
    ctx.blocks.push([x, 0, z, 1.3]);
  }
  b.finish();
  // the departures board: the six stations, and the way to them (his shared one; its card the site’s directory)
  S.departures(ctx, Z, 'w', HB, -10.5, 5.6, ACCH, { w: 6.6, slot: 'directory' });
  // step outside: his EVA console, by the mouth beside its east jamb (his stood inside the mouth’s span, which is a
  // pad’s line now: Home’s place)
  P.consoleStand(ctx, Z, HANGAR.door.half + 5, HB.z0 + 2.7, 0.3, '#6fd6ff', 'EVA', 'step outside the station', 'Go outside', () => {
    ctx.act.stop('ext');
    return 'The airlock cycles from your ship: board her and lift off to go outside.';
  });
  // the pool: his four lamps and four small lights over the same things (pad 01’s key and its fill, the way in to the
  // lobby, the mouth), hung from the new roof, each brighter by the square of how much further its light falls
  const [PX, PZ] = BAY.pad;
  Z.rig = {
    spots: [
      spot([PX + 7, H - 0.8, PZ + 7], [PX, 1.2, PZ], 3000 * far(H - 0.8, 13.2), { c: 0xfff0de, a: 0.74, pen: 0.7, d: 80 }),
      spot([PX - 11, H - 0.8, PZ - 4], [PX - 1, 1, PZ + 1], 1700 * far(H - 0.8, 13.2), { c: 0xcfe2ff, a: 0.72, d: 80 }),
      spot([0, H - 1.4, -8.5], [0, 0, -5], 1700 * far(H - 1.4, 12.6), { c: WARM, a: 0.9, d: 50 }),
      spot([0, H - 1, HB.z0 + 6], [0, 0, HB.z0 + 3.5], 1100 * far(H - 1, 13), { c: 0xffd9b0, a: 1, d: 50 }),
    ],
    points: [
      point([-18.2 - SIDE, 4.8, -14], 60, { c: WARM, d: 16 }),
      point([18.2 + SIDE, 4.8, -14], 60, { c: WARM, d: 16 }),
      point([0, 4.2, -1.8], 50, { c: WARM, d: 10 }),
      point([0, BAY.mouth.y1 - 1.5, HB.z0 + 0.8], 170 * far(BAY.mouth.y1 - 1.5, 9.5), { c: 0xffa860, d: 45 }),
    ],
  };
}

// (what reading the directory says in the dock: his card’s pick of the six, said as a line, since the dock speaks a
// use spot’s answer rather than opening his card)
export const DIRECTORY_SAYS = `Six alcoves, the oldest role by the lobby: ${ROLES.map((r, i) => `${i + 1}, ${r.org} (${alcove(i).side})`).join('; ')}.`;

export function buildLobby(ctx, M) {
  const { zones } = ctx,
    Z = zones.lobby,
    PM = P.mats(ctx),
    b = createBuilder(Z.group);
  room(ctx, Z, M.lobby, LB, { open: SHELLS.lobby.open, cove: WARM, coveIn: 0.5, coveI: 3.5, skirt: M.bronze, frame: M.bronze });
  // six bronze rings in the floor, a role’s colour on each, a stone bench either side, two torchères
  decal(
    Z,
    paintDecal(
      1024,
      1024,
      (c, w) => {
        c.translate(w / 2, w / 2);
        c.lineWidth = 9;
        for (let k = 0; k < 6; k++) {
          c.strokeStyle = k === 5 ? '#c98a3c' : '#7a5d3c';
          c.beginPath();
          c.arc(0, 0, 70 + k * 76, 0, 7);
          c.stroke();
          const a = k * 1.05 - 1.6;
          c.fillStyle = ROLES[k].accent;
          c.beginPath();
          c.arc(Math.cos(a) * (70 + k * 76), Math.sin(a) * (70 + k * 76), 15, 0, 7);
          c.fill();
        }
      },
      0.2,
      33,
    ),
    3.6,
    3.6,
    0,
    5.2,
    0,
    0.007,
    { rough: 0.3 },
  );
  const torch = new THREE.LatheGeometry(
    [
      [0.2, 0],
      [0.2, 0.03],
      [0.04, 0.08],
      [0.03, 1.7],
      [0.1, 1.76],
      [0.17, 1.95],
    ].map((p) => new THREE.Vector2(p[0], p[1])),
    20,
  );
  for (const s of [-1, 1]) {
    P.bench(ctx, Z, s * 5.1, 2.9, (-s * Math.PI) / 2, { w: 1.8, mat: PM.black, base: M.block, leg: M.bronze });
    b.geo(M.bronze, torch, s * 5.3, 0, 8.5).cyl(glow(WARM, 6), 0.15, 0.01, s * 5.3, 1.94, 8.5, { seg: 20, cast: false });
    ctx.blocks.push([s * 5.3, 0, 8.5, 0.3]);
  }
  b.geo(M.bronze, new THREE.TorusGeometry(1.5, 0.05, 10, 64), 0, 4.2, 5.2, { rx: Math.PI / 2 }).geo(glow(WARM, 5), new THREE.TorusGeometry(1.5, 0.022, 6, 64), 0, 4.145, 5.2, { rx: Math.PI / 2, cast: false });
  for (let k = 0; k < 3; k++) b.cyl(M.ink, 0.008, 0.8, Math.cos((k * TAU) / 3) * 1.5, 4.6, 5.2 + Math.sin((k * TAU) / 3) * 1.5, { seg: 6, cast: false });
  b.finish();
  // the directory on the west wall: the six alcoves, which side each is on
  const dir = canvasTex(1024, 1100, (c, w) => {
    c.fillStyle = '#07090c';
    c.fillRect(0, 0, w, 1100);
    c.fillStyle = ACCH;
    c.fillRect(0, 0, w, 12);
    c.font = `500 28px ${FONT_M}`;
    c.fillText('THE HALL OF ROLES', 56, 86);
    c.font = `700 92px ${FONT_D}`;
    c.fillStyle = '#f4efe2';
    c.fillText('Directory', 54, 184);
    ROLES.forEach((r, i) => {
      const a = alcove(i),
        y = 300 + i * 132;
      c.fillStyle = r.accent;
      c.fillRect(56, y - 58, 12, 92);
      c.font = `700 54px ${FONT_D}`;
      c.fillStyle = '#f4efe2';
      c.fillText(r.org, 96, y - 8, w - 420);
      c.font = `500 28px ${FONT_D}`;
      c.fillStyle = '#b9c2cc';
      c.fillText(`${r.shortTitle} · ${r.when}`, 96, y + 34, w - 160);
      c.textAlign = 'right';
      c.font = `500 24px ${FONT_M}`;
      c.fillStyle = ACCH;
      c.fillText(`ALCOVE ${i + 1} · ${a.side.toUpperCase()}`, w - 56, y - 14);
      c.textAlign = 'left';
    });
  });
  panel(ctx, Z, 'w', LB, 5.2, 2.55, 3.1, 3.33, { title: 'Directory', accent: ACCH }, { tex: dir, label: 'Read the directory', frame: M.bronzeDark, fn: () => DIRECTORY_SAYS });
  // (his board of things to do on the east wall is the site’s live board there: the dock draws it, ../../experience.js’s
  // `todo`, each row ticked as it is done)
  Z.rig = {
    spots: [spot([-1.2, 4.7, 5.2], [-6, 2.4, 5.2], 240, { a: 0.8, d: 9 }), spot([1.2, 4.7, 5.2], [6, 2.4, 5.2], 240, { a: 0.8, d: 9 }), spot([0, 4.8, 5.2], [0, 0, 5.2], 380, { c: WARM, a: 0.8, d: 8 })],
    points: [point([0, 3.6, 5.2], 30, { c: WARM, d: 9 }), point([0, 2.6, 2], 12, { c: WARM, d: 6 }), point([0, 2.4, 8.4], 16, { c: WARM, d: 7 })],
  };
}
