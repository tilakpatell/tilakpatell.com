// The Experience station’s rooms off the crossing: his runner’s
// stations/experience_wings.js (buildRotunda, buildInstruments, buildScreen,
// quiz), converted onto the site’s kit, his numbers kept. The rotunda east:
// the timeline wound up, a ribbon of light round a column of light under a
// dome with an eye, a medallion a role, each role’s mark on the walls, the
// lectern that winds it up. The instrument room west: six panels of tools,
// three instruments on plinths, the armillary a ring a role. The screen room
// straight on. The lectern of three questions in the crossing.
//
// What differs from his says so beside it. His cards (ctx.act.card) are the
// dock’s: a panel names its words’ slot (places/homeWords.js) and the plan
// stands its read spot (./plan.js’s readSpots); a thing he made usable says
// its card’s words as a line. The screen is the dock’s own (the Experience
// page itself, where his slides of it played, the size his was: Home’s, its
// gallery.js); his three questions are the site’s (../../experience/quiz.js),
// asked in the dock’s sheet, and the lectern is where they are asked.
//
//   buildRotunda(ctx, M), buildInstruments(ctx, M), buildScreen(ctx, M), lectern(ctx, Z, M, x, z, ry)
//   TIMELINE_SAYS, ARMILLARY_SAYS: what winding the one up and turning the other say (his cards’ words)

import * as THREE from 'three';
import { createBuilder, mesh, glow, hot, canvasTex, paintDecal, wrapText, FONT_D, FONT_M, seeded, TAU, S, P } from '../../../../../../lib/three/built/kit';
import { roles as SITE_ROLES } from '../../../../../../data/roles';
import { questionsOf } from '../../experience/quiz';
import { ACC, ACCH, WARM, RB, IB, SB, RDOME, ICEN, RING, SCREEN, SHELLS } from './plan';
import { ROLES, YEAR } from './data';

const { room, panel, decal, spot, point, T: WT } = S;
const soft = (c, op, k = 1) =>
  new THREE.MeshBasicMaterial({
    color: new THREE.Color(c).multiplyScalar(k),
    transparent: true,
    opacity: op,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
const lathe = (pts, seg = 32) =>
  new THREE.LatheGeometry(
    pts.map((p) => new THREE.Vector2(p[0], p[1])),
    seg,
  );

// (his cards, said: the rotunda’s lectern and the armillary)
export const TIMELINE_SAYS = `The timeline, ${YEAR(ROLES[0])} to ${YEAR(ROLES.at(-1))}: ${ROLES.map((r) => `${r.when}, ${r.org}`).join('; ')}. The medallions go up in order: the newest is at the top.`;
const PY = ROLES.filter((r) => r.stack.includes('Python')).length;
export const ARMILLARY_SAYS = `Each role’s tools, a ring a role: ${PY} of the ${ROLES.length} list Python. ${ROLES.map((r) => `${r.short}: ${r.stack.join(', ')}`).join('. ')}.`;

// ------------------------------------------------------------------ the rotunda: the timeline, wound up
export function buildRotunda(ctx, M) {
  const { zones } = ctx,
    Z = zones.rotunda,
    PM = P.mats(ctx),
    b = createBuilder(Z.group),
    H = RB.h,
    { x: X, z: ZC, a: A, rise } = RDOME,
    top = H + rise;
  room(ctx, Z, M.rotunda, RB, {
    open: SHELLS.rotunda.open,
    ceil: false,
    roof: false,
    skirt: M.bronze,
    frame: M.bronze,
  });
  // the soffit with the dome let into it: night blue, twelve meridians of light, an eye at the crown
  const sh = new THREE.Shape();
  sh.moveTo(RB.x0 - WT, -(RB.z0 - WT));
  sh.lineTo(RB.x1 + WT, -(RB.z0 - WT));
  sh.lineTo(RB.x1 + WT, -(RB.z1 + WT));
  sh.lineTo(RB.x0 - WT, -(RB.z1 + WT));
  sh.closePath();
  const hp = new THREE.Path();
  hp.absarc(X, -ZC, A, 0, TAU, true);
  sh.holes.push(hp);
  const cg = new THREE.ExtrudeGeometry(sh, {
    depth: WT,
    bevelEnabled: false,
    curveSegments: 72,
  });
  cg.rotateX(-Math.PI / 2);
  b.geo(M.rotunda.ceil, cg, 0, H, 0);
  const DR = (A * A + rise * rise) / (2 * rise),
    yc = top - DR,
    th = Math.asin(A / DR);
  mesh(Z.group, new THREE.SphereGeometry(DR, 72, 24, 0, TAU, 0, th), M.dome, X, yc, ZC, { cast: false });
  for (let k = 0; k < 12; k++) b.geo(glow(0x9fc4ff, 2.2), new THREE.TorusGeometry(DR - 0.03, 0.016, 6, 28, th - 0.16).rotateZ(Math.PI / 2 - th), X, yc, ZC, { ry: (k * TAU) / 12 + TAU / 24, cast: false });
  for (const [f, i] of [
    [0.45, 1.2],
    [0.75, 0.9],
  ]) {
    const a = th * f;
    b.geo(glow(0x9fc4ff, i), new THREE.TorusGeometry(DR * Math.sin(a) - 0.02, 0.012, 6, 96), X, yc + DR * Math.cos(a), ZC, { rx: Math.PI / 2, cast: false });
  }
  b.cyl(glow(0xdfeaff, 5), 1.15, 0.04, X, top - 0.1, ZC, {
    seg: 48,
    cast: false,
  }).geo(M.bronze, new THREE.TorusGeometry(1.2, 0.08, 8, 48), X, top - 0.12, ZC, { rx: Math.PI / 2, cast: false });
  b.geo(M.bronze, new THREE.TorusGeometry(A, 0.14, 10, 96), X, H, ZC, {
    rx: Math.PI / 2,
    cast: false,
  }).geo(glow(WARM, 3.5), new THREE.TorusGeometry(A - 0.1, 0.04, 6, 96), X, H + 0.18, ZC, { rx: Math.PI / 2, cast: false });
  // twelve columns in a ring under an entablature
  b.geo(
    M.block,
    lathe(
      [
        [RDOME.ring - 0.5, H - 0.7],
        [RDOME.ring + 0.5, H - 0.7],
        [RDOME.ring + 0.5, H],
        [RDOME.ring - 0.5, H],
        [RDOME.ring - 0.5, H - 0.7],
      ],
      96,
    ),
    X,
    0,
    ZC,
  )
    .geo(M.bronze, new THREE.TorusGeometry(RDOME.ring - 0.5, 0.04, 6, 96), X, H - 0.7, ZC, { rx: Math.PI / 2 })
    .geo(M.bronze, new THREE.TorusGeometry(RDOME.ring + 0.5, 0.04, 6, 96), X, H - 0.7, ZC, { rx: Math.PI / 2 });
  for (let k = 0; k < 12; k++) {
    const a = ((k + 0.5) * TAU) / 12,
      cx = X + Math.cos(a) * RDOME.ring,
      cz = ZC + Math.sin(a) * RDOME.ring;
    P.column(ctx, b, cx, cz, H - 0.7, {
      r: 0.42,
      shaft: M.stone,
      metal: M.bronze,
    });
    // (a column stops a walker: his ring stood where his camera flew, the dock’s is walked)
    ctx.blocks.push([cx, 0, cz, 0.55]);
  }
  // the floor: rings, a mark for each role, the timeline running in from the door
  decal(
    Z,
    paintDecal(
      2048,
      2048,
      (c, w) => {
        const u = w / 19;
        c.translate(w / 2, w / 2);
        c.strokeStyle = '#8a6a45';
        c.fillStyle = '#8a6a45';
        for (const [r, lw] of [
          [9.2, 6],
          [RDOME.ring, 3],
          [6.2, 8],
          [5.9, 2],
          [3.4, 5],
          [1.9, 2],
        ]) {
          c.lineWidth = lw;
          c.beginPath();
          c.arc(0, 0, r * u, 0, 7);
          c.stroke();
        }
        for (let k = 0; k < 72; k++) {
          c.save();
          c.rotate((k * TAU) / 72);
          c.fillRect(-1.5, -6.2 * u, 3, k % 6 ? 16 : 44);
          c.restore();
        }
        ROLES.forEach((r, i) => {
          const a = Math.PI + ((i + 0.5) * TAU) / 6;
          c.save();
          c.rotate(a);
          c.translate(4.7 * u, 0);
          c.rotate(Math.PI / 2);
          c.fillStyle = r.accent;
          c.beginPath();
          c.arc(0, 70, 14, 0, 7);
          c.fill();
          c.fillStyle = '#b7926a';
          c.textAlign = 'center';
          c.font = `700 74px ${FONT_D}`;
          c.fillText(r.short.toUpperCase(), 0, 0, 2.6 * u);
          c.font = `500 40px ${FONT_M}`;
          c.fillText(YEAR(r), 0, 50);
          c.restore();
        });
      },
      0.14,
      91,
    ),
    19,
    19,
    X,
    ZC,
    0,
    0.007,
    { rough: 0.3 },
  );
  for (const s of [-1, 1]) b.box(glow(ACC, 2.4), X - RDOME.plinth - RB.x0 - 0.2, 0.012, 0.035, (RB.x0 + X - RDOME.plinth) / 2 - 0.1, 0.009, ZC + s * 0.7, { cast: false });
  // the middle: a plinth, a column of light, the ribbon round it, a medallion for each role with the newest at the top
  b.cyl(M.block, RDOME.plinth, 0.46, X, 0.23, ZC, { seg: 64 })
    .geo(M.bronze, new THREE.TorusGeometry(RDOME.plinth, 0.04, 8, 96), X, 0.46, ZC, { rx: Math.PI / 2 })
    .cyl(M.bronze, 0.5, 0.1, X, 0.51, ZC, { seg: 40 })
    .cyl(glow(0xfff0dc, 5), 0.34, 0.012, X, 0.566, ZC, {
      seg: 32,
      cast: false,
    });
  ctx.blocks.push([X, 0, ZC, RDOME.plinth + 0.15]);
  const y0 = 0.57,
    y1 = top - 0.5,
    shaft = mesh(Z.group, new THREE.CylinderGeometry(0.3, 0.3, y1 - y0, 32, 1, true), soft(0xffe2bd, 0.2), X, (y0 + y1) / 2, ZC, { cast: false }),
    core = mesh(Z.group, new THREE.CylinderGeometry(0.035, 0.035, y1 - y0, 10, 1, true), glow(0xfff0dc, 4), X, (y0 + y1) / 2, ZC, { cast: false });
  ctx.noAO.push(shaft, core);
  const wind = P.grp(Z.group, X, 0, ZC),
    turns = 3,
    hy0 = 1.5,
    hy1 = 10.7,
    RR = 1.15,
    at = (u) => new THREE.Vector3(Math.cos(u * turns * TAU) * RR, hy0 + (hy1 - hy0) * u, Math.sin(u * turns * TAU) * RR);
  class Helix extends THREE.Curve {
    getPoint(u, o = new THREE.Vector3()) {
      return o.copy(at(u));
    }
  }
  const rib = mesh(wind, new THREE.TubeGeometry(new Helix(), 260, 0.022, 6), glow(ACC, 2.6), 0, 0, 0, { cast: false });
  ctx.noAO.push(rib);
  const wb = createBuilder(wind);
  ROLES.forEach((r, i) => {
    const u = (i + 0.5) / ROLES.length,
      p = at(u),
      a = Math.atan2(p.x, p.z),
      t = canvasTex(256, 256, (c, w) => {
        c.clearRect(0, 0, w, w);
        c.fillStyle = '#0c0e12';
        c.beginPath();
        c.arc(128, 128, 126, 0, 7);
        c.fill();
        c.strokeStyle = r.accent;
        c.lineWidth = 10;
        c.beginPath();
        c.arc(128, 128, 114, 0, 7);
        c.stroke();
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = '#f2ede2';
        let fs = 66;
        c.font = `700 ${fs}px ${FONT_D}`;
        while (c.measureText(r.short).width > 176 && fs > 20) {
          fs -= 2;
          c.font = `700 ${fs}px ${FONT_D}`;
        }
        c.fillText(r.short, 128, 122, 190);
        c.fillStyle = r.accent;
        c.font = `500 24px ${FONT_M}`;
        c.fillText(YEAR(r), 128, 178);
        c.fillText(`0${i + 1}`, 128, 70);
      });
    wb.cyl(M.bronze, 0.44, 0.035, p.x * 1.1, p.y, p.z * 1.1, {
      rx: Math.PI / 2,
      ry: a,
      seg: 48,
    }).cyl(M.bronze, 0.012, RR * 1.1, p.x * 0.55, p.y, p.z * 0.55, {
      rx: Math.PI / 2,
      ry: a,
      seg: 6,
    });
    mesh(
      wind,
      new THREE.CircleGeometry(0.4, 48),
      new THREE.MeshBasicMaterial({
        map: t,
        color: new THREE.Color(1.15, 1.15, 1.15),
        transparent: true,
      }),
      p.x * 1.1 + Math.sin(a) * 0.02,
      p.y,
      p.z * 1.1 + Math.cos(a) * 0.02,
      { ry: a, cast: false },
    );
  });
  wb.finish();
  const NBD = 36,
    bp = new Float32Array(NBD * 3),
    bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.BufferAttribute(bp, 3));
  const beads = new THREE.Points(
    bg,
    new THREE.PointsMaterial({
      color: new THREE.Color(ACC).multiplyScalar(3),
      size: 0.09,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  beads.frustumCulled = false;
  wind.add(beads);
  ctx.noAO.push(beads);
  const ND = 220,
    dp = new Float32Array(ND * 3),
    dR = seeded(93),
    ds = Array.from({ length: ND }, () => [dR() * TAU, Math.sqrt(dR()) * 0.27, dR(), 0.05 + dR() * 0.12]),
    dgm = new THREE.BufferGeometry();
  dgm.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(
    dgm,
    new THREE.PointsMaterial({
      color: 0xfff0dc,
      size: 0.028,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  dust.frustumCulled = false;
  dust.position.set(X, 0, ZC);
  Z.group.add(dust);
  ctx.noAO.push(dust);
  let boost = 0;
  const v = new THREE.Vector3();
  Z.tick.push((t, dt) => {
    boost = Math.max(0, boost - dt * 0.22);
    wind.rotation.y -= dt * (0.12 + boost * 2.6);
    for (let k = 0; k < NBD; k++) {
      v.copy(at((t * (0.035 + boost * 0.1) + k / NBD) % 1));
      bp[k * 3] = v.x;
      bp[k * 3 + 1] = v.y;
      bp[k * 3 + 2] = v.z;
    }
    bg.attributes.position.needsUpdate = true;
    for (let k = 0; k < ND; k++) {
      const d = ds[k],
        u = (d[2] + t * d[3] * 0.12) % 1;
      dp[k * 3] = Math.cos(d[0] + t * 0.2) * d[1];
      dp[k * 3 + 1] = y0 + u * (y1 - y0);
      dp[k * 3 + 2] = Math.sin(d[0] + t * 0.2) * d[1];
    }
    dgm.attributes.position.needsUpdate = true;
    shaft.material.opacity = 0.17 + 0.04 * Math.sin(t * 1.7) + boost * 0.2;
  });
  // (his card of the timeline, said; and the dock’s card of it is the lectern’s slot, `rotunda`)
  P.consoleStand(
    ctx,
    Z,
    X - 4.6,
    ZC + 1.7,
    -Math.PI / 2 - 0.3,
    ACCH,
    'THE TIMELINE',
    `${YEAR(ROLES[0])} to ${YEAR(ROLES.at(-1))}`,
    'Wind up the timeline',
    () => {
      boost = 1;
      return TIMELINE_SAYS;
    },
    { body: M.bronzeDark, trim: M.ink },
  );
  // six marks on the walls, one from each role, going round from the door (each its role’s card: his roleCard)
  const spots = [
    ['n', 22.7],
    ['n', 31.7],
    ['e', 33.9],
    ['e', 42.9],
    ['s', 31.7],
    ['s', 22.7],
  ];
  ROLES.forEach((r, i) =>
    panel(
      ctx,
      Z,
      spots[i][0],
      RB,
      spots[i][1],
      3.1,
      3.2,
      2.5,
      {
        kicker: `${r.org} · ${r.when}`,
        title: r.result ? r.result[0] : r.short,
        sub: r.result ? r.result[1] : r.shortTitle,
        accent: r.accent,
        big: 0.17,
        slot: `role${i}`,
      },
      { frame: M.bronzeDark, range: 9, label: `Read the mark: ${r.short}` },
    ),
  );
  for (const [x, z, ry] of [
    [X + 9.2, ZC - 2.6, -Math.PI / 2],
    [X + 9.2, ZC + 2.6, -Math.PI / 2],
  ])
    P.bench(ctx, Z, x, z, ry, {
      w: 2.2,
      mat: PM.black,
      base: M.block,
      leg: M.bronze,
    });
  b.finish();
  Z.rig = {
    spots: [
      spot([X, top - 0.5, ZC], [X, 0, ZC], 2100, {
        c: 0xdfe8ff,
        a: 0.5,
        pen: 0.6,
        d: 16,
      }),
      spot([X - 2, 8, ZC - 4], [27.2, 3.1, RB.z0], 700, {
        c: WARM,
        a: 1.05,
        d: 13,
      }),
      spot([X + 4, 8, ZC], [RB.x1, 3.1, ZC], 700, { c: WARM, a: 1.05, d: 13 }),
      spot([X - 2, 8, ZC + 4], [27.2, 3.1, RB.z1], 700, {
        c: WARM,
        a: 1.05,
        d: 13,
      }),
    ],
    points: [point([X + 1.3, 3, ZC + 0.6], 60, { c: 0xffc98a, d: 11 }), point([X - 1.1, 7, ZC - 0.8], 70, { c: 0xffc98a, d: 12 }), point([X, 11, ZC], 60, { c: 0xbcd2ff, d: 12 }), point([RB.x0 + 1.4, 3, ZC], 22, { c: WARM, d: 7 })],
  };
}

// ------------------------------------------------------------------ the instrument room: each role's tools
export function buildInstruments(ctx, M) {
  const { L, zones } = ctx,
    Z = zones.instr,
    PM = P.mats(ctx),
    b = createBuilder(Z.group),
    R = seeded(97),
    [X, ZC] = ICEN,
    H = IB.h;
  room(ctx, Z, M.instr, IB, {
    open: SHELLS.instr.open,
    cove: 0xffd9a0,
    coveI: 2.6,
    coveIn: 0.6,
    skirt: M.bronze,
    frame: M.bronze,
  });
  // six panels of tools, three a wall (each its role’s tools card, the dock’s: slot tools<i>)
  ROLES.forEach((r, i) =>
    panel(
      ctx,
      Z,
      i < 3 ? 'n' : 's',
      IB,
      [-28.5, -24.2, -19.9][i % 3],
      2.75,
      3.5,
      2.3,
      {
        kicker: `${r.field} · ${YEAR(r)}`,
        title: r.short,
        sub: r.shortTitle,
        chips: r.stack,
        chip: 0.04,
        accent: RING[i],
        slot: `tools${i}`,
      },
      { frame: M.bronzeDark, label: `Read the tools: ${r.short}` },
    ),
  );
  // three plinths down the west wall: an astrolabe, a tool chest, a microscope
  const px = IB.x0 + 1.15;
  for (const z of [34.6, ZC, 42.2]) {
    b.box(M.block, 0.9, 0.95, 0.9, px, 0.475, z).box(M.bronze, 0.96, 0.04, 0.96, px, 0.97, z).box(M.bronze, 0.96, 0.05, 0.96, px, 0.025, z);
    ctx.blocks.push([px, 0, z, 0.72]);
  }
  {
    const z = 34.6,
      y = 0.99;
    b.geo(
      M.bronze,
      lathe(
        [
          [0.16, 0],
          [0.16, 0.02],
          [0.03, 0.06],
          [0.022, 0.2],
        ],
        20,
      ),
      px,
      y,
      z,
    )
      .cyl(M.bronze, 0.3, 0.016, px, y + 0.52, z, { rz: Math.PI / 2, seg: 48 })
      .geo(L.brass, new THREE.TorusGeometry(0.3, 0.02, 8, 48), px, y + 0.52, z, { ry: Math.PI / 2 })
      .geo(L.brass, new THREE.TorusGeometry(0.2, 0.008, 6, 40), px + 0.01, y + 0.52, z, { ry: Math.PI / 2 })
      .box(L.brass, 0.012, 0.03, 0.56, px + 0.014, y + 0.52, z, { rx: 0.7 })
      .geo(L.brass, new THREE.TorusGeometry(0.05, 0.01, 6, 20), px, y + 0.87, z, { ry: Math.PI / 2 });
    for (let k = 0; k < 24; k++) {
      const a = (k * TAU) / 24;
      b.box(M.ink, 0.004, k % 6 ? 0.02 : 0.04, 0.006, px + 0.011, y + 0.52 + Math.cos(a) * 0.27, z + Math.sin(a) * 0.27, { rx: a });
    }
  }
  {
    const z = ZC,
      y = 0.99;
    b.box(L.redGloss, 0.62, 0.34, 0.34, px, y + 0.17, z, { round: 0.012 })
      .box(L.redGloss, 0.62, 0.03, 0.34, px - 0.16, y + 0.5, z, { rz: 1.2 })
      .box(M.ink, 0.56, 0.012, 0.3, px, y + 0.345, z);
    for (let k = 0; k < 3; k++) b.box(M.ink, 0.004, 0.003, 0.3, px + 0.312, y + 0.09 + k * 0.09, z).box(L.chrome, 0.012, 0.014, 0.2, px + 0.32, y + 0.055 + k * 0.09, z);
    for (let k = 0; k < 5; k++) b.cyl(L.chrome, 0.011, 0.26, px - 0.02 + (R() - 0.5) * 0.1, y + 0.37, z - 0.1 + k * 0.05, { rz: Math.PI / 2 + (R() - 0.5) * 0.3, seg: 8 });
  }
  {
    const z = 42.2,
      y = 0.99;
    b.box(M.ink, 0.22, 0.03, 0.3, px, y + 0.015, z)
      .box(M.ink, 0.05, 0.36, 0.06, px - 0.06, y + 0.2, z - 0.1, { rz: -0.25 })
      .box(M.ink, 0.16, 0.012, 0.16, px + 0.02, y + 0.16, z + 0.02)
      .cyl(L.chrome, 0.028, 0.22, px + 0.035, y + 0.4, z + 0.01, {
        seg: 16,
        rz: -0.25,
      })
      .cyl(M.ink, 0.034, 0.07, px + 0.005, y + 0.285, z + 0.01, {
        seg: 16,
        rz: -0.25,
      })
      .cyl(L.chrome, 0.022, 0.05, px + 0.075, y + 0.53, z + 0.01, {
        seg: 12,
        rz: -0.25,
      })
      .cyl(M.steel, 0.03, 0.03, px - 0.1, y + 0.22, z - 0.15, {
        rx: Math.PI / 2,
        seg: 12,
      })
      .cyl(glow(0xfff4e0, 3), 0.03, 0.006, px + 0.02, y + 0.05, z + 0.02, {
        seg: 12,
        cast: false,
      });
  }
  // a long bench under the south panels, with what gets left on a bench
  b.box(PM.darkwood, 4.2, 0.06, 0.62, -21.4, 0.87, IB.z0 + 0.5).box(M.ink, 4.1, 0.5, 0.04, -21.4, 0.58, IB.z0 + 0.25);
  for (const x of [-23.4, -19.4]) b.box(M.steel, 0.05, 0.84, 0.56, x, 0.42, IB.z0 + 0.5);
  P.books(ctx, b, R, -22.6, 0.9, IB.z0 + 0.5, 4);
  P.books(ctx, b, R, -20.1, 0.9, IB.z0 + 0.45, 2);
  P.urn(b, L.brass, -21.2, 0.9, IB.z0 + 0.46, 0.55);
  b.box(M.ink, 0.5, 0.02, 0.34, -19.4, 0.91, IB.z0 + 0.5, { ry: 0.2 });
  P.block(ctx, -21.4, IB.z0 + 0.5, 0, 4.2, 0.45);
  b.finish();
  // the armillary: six rings, one for each role, a tile for each tool going round it
  const g = P.grp(Z.group, X, 0, ZC),
    gb = createBuilder(g),
    cy = 1.95;
  gb.geo(
    M.bronze,
    lathe(
      [
        [0.62, 0],
        [0.66, 0.05],
        [0.6, 0.1],
        [0.2, 0.18],
        [0.07, 0.3],
        [0.05, 0.86],
        [0.12, 0.92],
        [0.03, 1.0],
      ],
      40,
    ),
  )
    .cyl(M.block, 0.78, 0.06, 0, 0.03, 0, { seg: 48 })
    .cyl(M.bronze, 0.012, 2.9, 0, cy, 0, { seg: 8 })
    .geo(glow(0xffe2bd, 4), new THREE.SphereGeometry(0.09, 20, 14), 0, cy, 0, {
      cast: false,
    });
  gb.finish();
  ctx.blocks.push([X, 0, ZC, 1.0]);
  const rings = ROLES.map((r, i) => {
    const h = P.grp(g, 0, cy, 0),
      rr = 0.62 + i * 0.17,
      col = new THREE.Color(RING[i]);
    h.rotation.set(0.35 + i * 0.52, i * 1.05, 0.2 * i);
    mesh(h, new THREE.TorusGeometry(rr, 0.016, 8, 96), M.bronze, 0, 0, 0, {
      rx: Math.PI / 2,
    });
    const gl = mesh(h, new THREE.TorusGeometry(rr, 0.007, 6, 96), glow(col.getHex(), 3), 0, 0, 0, { rx: Math.PI / 2, cast: false });
    gl.scale.set(1.012, 1.012, 4);
    ctx.noAO.push(gl);
    const tiles = r.stack.map((s, k) => {
      const t = canvasTex(256, 64, (c, w, hh) => {
        c.fillStyle = '#0c0e12';
        c.fillRect(0, 0, w, hh);
        c.strokeStyle = RING[i];
        c.lineWidth = 5;
        c.strokeRect(3, 3, w - 6, hh - 6);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = '#f2ede2';
        let fs = 30;
        c.font = `600 ${fs}px ${FONT_M}`;
        while (c.measureText(s).width > w - 26 && fs > 12) {
          fs -= 1;
          c.font = `600 ${fs}px ${FONT_M}`;
        }
        c.fillText(s, w / 2, hh / 2 + 1, w - 20);
      });
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: t,
          transparent: true,
          depthWrite: false,
        }),
      );
      sp.scale.set(0.42, 0.105, 1);
      h.add(sp);
      ctx.noAO.push(sp);
      return { sp, a: (k * TAU) / r.stack.length };
    });
    return { h, rr, tiles, sp: 0.16 - i * 0.017 };
  });
  let boost = 0;
  Z.tick.push((t, dt) => {
    boost = Math.max(0, boost - dt * 0.25);
    const k = 1 + boost * 9;
    rings.forEach((q, i) => {
      q.h.rotation.y += dt * q.sp * k * (i % 2 ? -1 : 1);
      q.h.rotation.x += dt * 0.03 * (i - 2.5) * k;
      q.tiles.forEach((o) => {
        const a = o.a + t * 0.22 * (i % 2 ? 1 : -1);
        o.sp.position.set(Math.cos(a) * q.rr, 0, Math.sin(a) * q.rr);
      });
    });
  });
  hot(
    ctx,
    'instr',
    g,
    [3.6, 3.2, 3.6],
    [0, cy, 0],
    'Turn the armillary',
    () => {
      boost = 1;
      return ARMILLARY_SAYS;
    },
    9,
    [0, -1.2, 0],
  );
  Z.rig = {
    spots: [
      spot([X + 0.8, H - 0.2, ZC + 0.6], [X, 1.2, ZC], 620, {
        c: 0xffe2bd,
        a: 0.7,
        pen: 0.7,
        d: 9,
      }),
      spot([px + 2.2, H - 0.3, ZC], [px, 1.1, ZC], 300, {
        c: WARM,
        a: 1.1,
        d: 8,
      }),
      spot([X, H - 0.3, ZC - 2.6], [X, 2.7, IB.z0], 260, {
        c: WARM,
        a: 1.15,
        d: 8,
      }),
      spot([X, H - 0.3, ZC + 2.6], [X, 2.7, IB.z1], 260, {
        c: WARM,
        a: 1.15,
        d: 8,
      }),
    ],
    points: [point([X, cy, ZC], 34, { c: 0xffd9a0, d: 9 }), point([-19, 2.6, ZC], 22, { c: WARM, d: 7 }), point([-21.4, 2.2, IB.z0 + 1.2], 16, { c: WARM, d: 6 }), point([px + 0.8, 2.6, ZC], 16, { c: WARM, d: 6 })],
  };
}

// ------------------------------------------------------------------ the screen room
export function buildScreen(ctx, M) {
  const { zones } = ctx,
    Z = zones.screen,
    PM = P.mats(ctx),
    b = createBuilder(Z.group),
    SW = SCREEN.w,
    SH = SCREEN.h,
    sy = SCREEN.y,
    zs = SB.z1 - 0.12;
  room(ctx, Z, M.screen, SB, {
    open: SHELLS.screen.open,
    skirt: M.bronze,
    frame: M.bronze,
  });
  b.box(M.ink, SW + 0.5, SH + 0.5, 0.1, 0, sy, SB.z1 - 0.06)
    .box(M.bronze, SW + 0.7, 0.12, 0.16, 0, sy + SH / 2 + 0.3, zs)
    .box(M.bronze, SW + 0.7, 0.12, 0.16, 0, sy - SH / 2 - 0.3, zs)
    .box(M.bronze, 0.12, SH + 0.7, 0.16, -SW / 2 - 0.3, sy, zs)
    .box(M.bronze, 0.12, SH + 0.7, 0.16, SW / 2 + 0.3, sy, zs);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 11; k++) b.cyl(PM.charcoal, 0.14, 8.2, s * (5.75 + k * 0.2), 4.1, SB.z1 - 0.22 - (k % 2) * 0.1, { seg: 10, tile: 0.5 });
    b.cyl(M.bronze, 0.03, 2.6, s * 6.8, 8.3, SB.z1 - 0.3, {
      rz: Math.PI / 2,
      seg: 8,
    });
  }
  b.box(M.block, SW + 3.6, 0.5, 1.5, 0, 0.25, SB.z1 - 0.75).box(M.bronze, SW + 3.6, 0.03, 0.04, 0, 0.5, SB.z1 - 1.5);
  for (const s of [-1, 1]) {
    b.box(glow(ACC, 2.2), 0.03, 0.02, 10.6, s * (SB.x1 - 0.04), 0.2, (SB.z0 + SB.z1) / 2, { cast: false });
    for (const z of [45.6, 49.2, 52.4])
      P.sconce(ctx, b, s * (SB.x1 - 0.02), 3.2, z, (-s * Math.PI) / 2, {
        i: 3.2,
        cup: M.bronze,
      });
  }
  for (let x = -6; x <= 6; x += 4) for (const z of [46, 50]) b.cyl(M.ink, 0.16, 0.04, x, SB.h - 0.02, z, { seg: 16, cast: false }).cyl(glow(0xffd9a8, 2.4), 0.1, 0.012, x, SB.h - 0.045, z, { seg: 16, cast: false });
  b.finish();
  P.sofa(ctx, Z, -3.5, 48.3, 0, {
    w: 3,
    mat: PM.charcoal,
    base: M.block,
    pillow: PM.sand,
  });
  P.sofa(ctx, Z, 3.5, 48.3, 0, {
    w: 3,
    mat: PM.charcoal,
    base: M.block,
    pillow: PM.sand,
  });
  for (const s of [-1, 1])
    P.roundTable(ctx, Z, s * 5.7, 48.5, {
      r: 0.28,
      h: 0.5,
      top: M.bronze,
      stem: M.bronze,
    });
  // (what plays: the dock’s screen, the Experience page itself, where his slides of it played, the size his was: the
  // module’s `screen`, ../../experience.js; walking into it is the way into the page, and his light on it)
  Z.rig = {
    spots: [
      spot([-3.5, 8.7, 47.6], [-3.5, 0, 48.4], 260, {
        c: 0xffd9a8,
        a: 0.62,
        d: 11,
      }),
      spot([3.5, 8.7, 47.6], [3.5, 0, 48.4], 260, {
        c: 0xffd9a8,
        a: 0.62,
        d: 11,
      }),
      spot([0, 8.6, 50.6], [0, 0, 53.6], 200, { c: 0xcfd8ff, a: 0.9, d: 12 }),
    ],
    points: [point([0, sy, SB.z1 - 2.2], 160, { c: 0xd8dcff, d: 16 }), point([-6.6, 3.6, 49.2], 60, { c: 0xffd9a8, d: 10 }), point([6.6, 3.6, 49.2], 60, { c: 0xffd9a8, d: 10 }), point([0, 5, 45], 50, { c: 0xffd9a8, d: 10 })],
  };
}

// ------------------------------------------------------------------ three questions at the lectern
/** The lectern in the crossing, his: where the site’s three questions are asked (the dock’s sheet, a use spot). */
export function lectern(ctx, Z, M, x, z, ry) {
  const Q = questionsOf(SITE_ROLES);
  const g = P.grp(Z.group, x, 0, z, ry),
    b = createBuilder(g);
  b.box(M.bronze, 0.6, 0.05, 0.5, 0, 0.025, 0).box(M.block, 0.16, 1.0, 0.16, 0, 0.55, 0).box(M.bronzeDark, 0.78, 0.05, 0.56, 0, 1.12, 0.03, { rx: 0.5 }).box(M.bronze, 0.8, 0.03, 0.04, 0, 0.985, 0.27);
  b.finish();
  // (the sheet on it: the questions whole, wrapped and stepped down to fit, where his cut each at 44 characters)
  const t = canvasTex(512, 360, (c, w, h) => {
    c.fillStyle = '#efe6d2';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#20242c';
    c.font = `700 58px ${FONT_D}`;
    c.fillText('Three questions', 30, 84, w - 60);
    c.fillStyle = '#7a5d3c';
    c.font = `500 24px ${FONT_M}`;
    c.fillText('ANSWERED FROM THE HALL’S WALLS', 32, 126, w - 64);
    c.fillStyle = '#3a3f48';
    for (let fs = 26; fs >= 10; fs -= 1) {
      c.font = `500 ${fs}px ${FONT_D}`;
      const dry = { measureText: (s) => c.measureText(s), fillText() {} };
      let y = 166;
      for (const [i, q] of Q.entries()) y = wrapText(dry, `${i + 1}. ${q.ask}`, 32, y, w - 60, fs * 1.15) + fs * 0.3;
      if (y <= h - 10 || fs === 10) {
        y = 166;
        for (const [i, q] of Q.entries()) y = wrapText(c, `${i + 1}. ${q.ask}`, 32, y, w - 60, fs * 1.15) + fs * 0.3;
        break;
      }
    }
  });
  mesh(g, new THREE.PlaneGeometry(0.7, 0.49), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, metalness: 0 }), 0, 1.152, 0.045, { rx: -Math.PI / 2 + 0.5, cast: false });
  ctx.blocks.push([x, 0, z, 0.55]);
  hot(ctx, Z.name, g, [1, 1.5, 0.9], [0, 0.8, 0], 'Answer the three questions', () => {}, 7, [0, 1.75, 0]).userData.hot.use = 'questions';
}
