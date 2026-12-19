// The Experience station’s nave and its six alcoves: his runner’s
// stations/experience.js (buildNave, buildAlcove), converted onto the site’s
// kit, his numbers kept. The nave is 32 m from the lobby to the crossing
// under a coffered barrel, a colonnade either side carrying each role’s year
// and name in light, an alcove a role behind it (the oldest by the lobby,
// west and east in turn): its case at the mouth with the role’s badge, its
// dais and lamp, the working model on it (./dioramas.js), its plaque on the
// partition beyond, the year on its back wall. The timeline runs down the
// floor and turns east under a compass at the crossing; the lectern’s three
// questions stand there (./wings.js). Walking it brings up the pair of
// alcoves you stand between (his Zone.rigAt). What differs from his says so
// beside it: the plaque says the whole summary (./fit.js), and a case, a
// plaque and the lectern are the dock’s spots (the stamps lit by the scene).
//
//   buildNave(ctx, M) → Promise (the alcoves’ models fetched); ctx.stamps[i] the ring over case i: { mat, lit }

import * as THREE from 'three';
import { createBuilder, mesh, glow, screenMat, hot, canvasTex, paintDecal, FONT_D, FONT_M, TAU, clamp, S, P } from '../../../../../../lib/three/built/kit';
import { fittedPanel } from './fit';
import { ACC, ACCH, WARM, CASE, DAIS, CROSS, NB, MU, VAULT, SHELLS, alcove } from './plan';
import { ROLES, YEAR, foot } from './data';
import { DIORAMAS } from './dioramas';
import { lectern } from './wings';

const { room, panel, nameSign, decal, spot, point, T: WT } = S;
const C = [CROSS[0], 1.75, CROSS[1]]; // (his C, where the ways through the station meet)

export async function buildNave(ctx, M) {
  const { zones } = ctx,
    Z = zones.nave,
    PM = P.mats(ctx),
    b = createBuilder(Z.group),
    H = NB.h,
    zm = (NB.z0 + NB.z1) / 2,
    len = NB.z1 - NB.z0,
    th = VAULT.th;
  room(ctx, Z, M.nave, NB, {
    open: SHELLS.nave.open,
    ceil: false,
    roof: false,
    skirt: M.bronze,
    frame: M.bronze,
  });
  // flat ceilings over the aisles, a coffered barrel over the middle, a rib and a ring lamp at every bay
  for (const s of [-1, 1]) b.bb(M.nave.ceil, s < 0 ? NB.x0 - WT : MU.col + 0.45, s < 0 ? -MU.col - 0.45 : NB.x1 + WT, H, H + WT, NB.z0 - WT, NB.z1 + WT);
  const vg = new THREE.CylinderGeometry(VAULT.R, VAULT.R, len, 48, 1, true, Math.PI - th, 2 * th),
    uv = vg.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 7);
  vg.rotateX(Math.PI / 2);
  mesh(Z.group, vg, M.coffer, 0, VAULT.cy, zm, { cast: false });
  const seg = new THREE.Shape();
  seg.moveTo(-VAULT.half, H);
  seg.absarc(0, VAULT.cy, VAULT.R, Math.PI / 2 + th, Math.PI / 2 - th, true);
  seg.closePath();
  b.geo(M.nave.wall, new THREE.ShapeGeometry(seg, 32), 0, 0, NB.z0 + 0.002).geo(M.nave.wall, new THREE.ShapeGeometry(seg, 32), 0, 0, NB.z1 - 0.002, { ry: Math.PI });
  for (let k = 0; k <= 4; k++) {
    const z = clamp(NB.z0 + k * MU.len, NB.z0 + 0.2, NB.z1 - 0.2);
    b.geo(M.bronze, new THREE.TorusGeometry(VAULT.R - 0.06, 0.11, 8, 40, 2 * th).rotateZ(Math.PI / 2 - th), 0, VAULT.cy, z, { cast: false });
  }
  b.box(glow(WARM, 2.2), 0.1, 0.03, len - 0.6, 0, VAULT.cy + VAULT.R - 0.05, zm, { cast: false }).box(M.bronze, 0.34, 0.06, len - 0.4, 0, VAULT.cy + VAULT.R - 0.03, zm, {
    cast: false,
  });
  for (let k = 0; k < 4; k++) {
    const z = NB.z0 + (k + 0.5) * MU.len,
      y = 8.7;
    b.geo(M.bronze, new THREE.TorusGeometry(2.1, 0.06, 10, 80), 0, y, z, {
      rx: Math.PI / 2,
    }).geo(glow(WARM, 4), new THREE.TorusGeometry(2.1, 0.026, 6, 80), 0, y - 0.064, z, { rx: Math.PI / 2, cast: false });
    for (let q = 0; q < 4; q++) {
      const a = (q * TAU) / 4 + 0.78,
        x = Math.cos(a) * 2.1,
        top = VAULT.cy + Math.sqrt(VAULT.R ** 2 - x * x);
      b.cyl(M.ink, 0.008, top - y, x, (top + y) / 2, z + Math.sin(a) * 2.1, {
        seg: 6,
        cast: false,
      });
    }
  }
  // the colonnade: a beam on five columns either side, the role's year and name on it in light
  for (const s of [-1, 1]) {
    b.bb(M.block, s * MU.col - 0.45, s * MU.col + 0.45, MU.beam, H, NB.z0, NB.z1)
      .bb(M.bronze, s * MU.col - 0.5, s * MU.col + 0.5, MU.beam - 0.08, MU.beam, NB.z0, NB.z1)
      .bb(M.bronze, s * MU.col - 0.5, s * MU.col + 0.5, H - 0.16, H - 0.1, NB.z0, NB.z1);
    for (const z of [NB.z0 + 0.56, 18.4, 26.4, 34.4, NB.z1 - 0.56])
      P.column(ctx, b, s * MU.col, z, MU.beam - 0.08, {
        r: MU.colR,
        shaft: M.stone,
        metal: M.bronze,
      });
    // partitions between the alcoves
    for (const z of [18.4, 26.4, 34.4]) {
      const xa = s * (MU.col + 0.62),
        xb = s * NB.x1;
      b.bb(M.part, Math.min(xa, xb), Math.max(xa, xb), 0, MU.partH, z - MU.part / 2, z + MU.part / 2)
        .bb(M.bronze, Math.min(xa, xb), Math.max(xa, xb), MU.partH, MU.partH + 0.07, z - MU.part / 2 - 0.04, z + MU.part / 2 + 0.04)
        .bb(M.bronze, xa - 0.05, xa + 0.05, 0, MU.partH, z - MU.part / 2 - 0.03, z + MU.part / 2 + 0.03);
      P.block(ctx, (s * (MU.col + 0.62 + NB.x1)) / 2, z, 0, NB.x1 - MU.col - 0.2, 0.36);
    }
  }
  ROLES.forEach((r, i) => {
    const a = alcove(i),
      t = canvasTex(1024, 150, (c, w, h) => {
        c.fillStyle = '#0c0e12';
        c.fillRect(0, 0, w, h);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = ACCH;
        c.font = `700 96px ${FONT_D}`;
        // (a name longer than his shrinks to the beam, never cut)
        c.fillText(`${YEAR(r)}  ·  ${r.short.toUpperCase()}`, w / 2, h / 2 + 6, w - 280);
        c.fillStyle = r.accent;
        c.fillRect(40, h / 2 - 4, 70, 8);
        c.fillRect(w - 110, h / 2 - 4, 70, 8);
      });
    mesh(Z.group, new THREE.PlaneGeometry(5.6, 0.82), screenMat(t, 1.15, { transparent: false, side: THREE.FrontSide }), a.s * (MU.col - 0.47), 9.16, a.zc, { ry: (-a.s * Math.PI) / 2, cast: false }).material.depthWrite = true;
    b.box(M.bronze, 0.02, 0.94, 5.74, a.s * (MU.col - 0.458), 9.16, a.zc, {
      cast: false,
    });
  });
  // the timeline down the floor: two lines of light 1.4 m apart, a tick a metre, the year and the names at each pair of alcoves
  const z0 = NB.z0 + 0.3,
    z1 = C[2] - 2.1,
    line = glow(ACC, 2.4);
  for (const s of [-1, 1])
    b.box(line, 0.035, 0.012, z1 - z0, s * 0.7, 0.008, (z0 + z1) / 2, {
      cast: false,
    }).box(line, NB.x1 - 2.1, 0.012, 0.035, (NB.x1 + 2.1) / 2, 0.008, C[2] + s * 0.7, { cast: false });
  for (let z = Math.ceil(z0); z < z1; z++) b.box(M.bronze, ((z - NB.z0) | 0) % 8 === 4 ? 1.2 : 0.34, 0.006, 0.03, 0, 0.004, z + 0.4, { cast: false });
  for (let x = 3; x < NB.x1; x++) b.box(M.bronze, 0.03, 0.006, 0.34, x, 0.004, C[2], { cast: false });
  for (let k = 0; k < 3; k++) {
    const w = ROLES[2 * k],
      e = ROLES[2 * k + 1];
    decal(
      Z,
      paintDecal(
        1024,
        512,
        (c, cw) => {
          c.textAlign = 'center';
          c.fillStyle = '#c98a3c';
          c.font = `700 150px ${FONT_D}`;
          // (his years: one where both began in it, both where not; never cut, the canvas shrinks it to the floor)
          c.fillText(YEAR(w) === YEAR(e) ? YEAR(w) : `${YEAR(w)} / ${YEAR(e)}`, cw / 2, 190, cw - 80);
          c.font = `600 74px ${FONT_D}`;
          c.fillStyle = '#a8adb6';
          c.textAlign = 'left';
          c.fillText('◄ ' + e.short, 40, 380, cw / 2 - 60);
          c.textAlign = 'right';
          c.fillText(w.short + ' ►', cw - 40, 380, cw / 2 - 60);
        },
        0.12,
        60 + k,
      ),
      1.3,
      0.65,
      0,
      NB.z0 + k * 8 + 2.6,
      Math.PI,
      0.007,
      { rough: 0.3 },
    );
  }
  decal(
    Z,
    paintDecal(
      1024,
      1024,
      (c, w) => {
        c.translate(w / 2, w / 2);
        c.strokeStyle = '#c98a3c';
        c.fillStyle = '#c98a3c';
        c.lineWidth = 8;
        c.beginPath();
        c.arc(0, 0, 480, 0, 7);
        c.stroke();
        c.lineWidth = 3;
        c.beginPath();
        c.arc(0, 0, 440, 0, 7);
        c.stroke();
        for (let k = 0; k < 16; k++) {
          c.save();
          c.rotate((k * TAU) / 16);
          const l = k % 4 === 0 ? 430 : k % 2 === 0 ? 290 : 170;
          c.globalAlpha = k % 2 ? 0.5 : 0.9;
          c.beginPath();
          c.moveTo(0, -l);
          c.lineTo(l * 0.08, 0);
          c.lineTo(-l * 0.08, 0);
          c.closePath();
          c.fill();
          c.restore();
        }
        c.globalAlpha = 1;
        c.fillStyle = '#16181d';
        c.beginPath();
        c.arc(0, 0, 40, 0, 7);
        c.fill();
      },
      0.15,
      64,
    ),
    4,
    4,
    C[0],
    C[2],
    0,
    0.0075,
    { rough: 0.28 },
  );
  b.geo(line, new THREE.TorusGeometry(2.05, 0.02, 6, 96), C[0], 0.012, C[2], {
    rx: Math.PI / 2,
    cast: false,
  });
  // the crossing: signs over the three doors, the hall's name high on the far wall, two sofas, the lectern
  nameSign(ctx, Z, NB.x1 - 0.07, 4.9, 38.4, -Math.PI / 2, 5.2, 1.05, 'The rotunda', 'The timeline, wound up', '#9fc4ff');
  nameSign(ctx, Z, NB.x0 + 0.07, 4.9, 38.4, Math.PI / 2, 5.2, 1.05, 'The instrument room', 'Each role’s tools', '#6fe3ff');
  nameSign(ctx, Z, 0, 5.35, NB.z1 - 0.07, Math.PI, 5.4, 1.05, 'The Experience screen', 'Straight ahead', ACCH);
  nameSign(ctx, Z, 0, 8.3, NB.z1 - 0.07, Math.PI, 9.4, 1.5, 'The hall of roles', `${ROLES.length} roles · the oldest by the lobby`, ACCH);
  for (const s of [-1, 1]) {
    P.sofa(ctx, Z, s * 10.4, 41.5, Math.PI, {
      w: 2.8,
      mat: PM.charcoal,
      base: M.block,
      pillow: PM.sand,
    });
    P.rug(ctx, Z, M.carpet, s * 10.4, 40.6, 4.4, 2.8);
  }
  lectern(ctx, Z, M, 4.9, 41, Math.PI);
  b.finish();
  ctx.stamps = [];
  await Promise.all(ROLES.map((r, i) => buildAlcove(ctx, M, r, i)));
  // light: the base rig is what the reflection probe sees; walking the nave brings up the pair of alcoves you stand between
  const rowRig = (k) => {
    const zc = NB.z0 + k * 8 + 4,
      w = ROLES[2 * k],
      e = ROLES[2 * k + 1],
      col = (r) => new THREE.Color(r.accent).lerp(new THREE.Color(0xffffff), 0.35).getHex();
    return {
      spots: [
        spot([-MU.dais + 1.6, 9.3, zc], [-MU.dais, 0.6, zc], 1150, {
          c: DAIS,
          a: 0.52,
          pen: 0.6,
          d: 14,
        }),
        spot([MU.dais - 1.6, 9.3, zc], [MU.dais, 0.6, zc], 1150, {
          c: DAIS,
          a: 0.52,
          pen: 0.6,
          d: 14,
        }),
        spot([-MU.dais, 6.6, zc - 0.4], [-MU.dais, 3.2, zc + 3.75], 430, {
          c: WARM,
          a: 0.66,
          d: 9,
        }),
        spot([MU.dais, 6.6, zc - 0.4], [MU.dais, 3.2, zc + 3.75], 430, {
          c: WARM,
          a: 0.66,
          d: 9,
        }),
      ],
      points: [point([0, 8.2, zc], 110, { c: WARM, d: 15 }), point([0, 2.6, zc - 1.9], 26, { c: CASE, d: 10 }), point([-MU.dais, 2.9, zc], 30, { c: col(w), d: 8 }), point([MU.dais, 2.9, zc], 30, { c: col(e), d: 8 })],
    };
  };
  const rows = [0, 1, 2].map(rowRig),
    cross = {
      spots: [
        spot([4.9, 8.6, 38.6], [4.9, 1, 41], 420, { c: WARM, a: 0.55, d: 11 }),
        spot([0, 9.4, 38.4], [0, 0, 38.4], 760, { c: WARM, a: 0.6, d: 12 }),
        spot([-10.4, 8.8, 38.6], [-10.4, 0.5, 41.4], 380, {
          c: WARM,
          a: 0.6,
          d: 11,
        }),
        spot([10.4, 8.8, 38.6], [10.4, 0.5, 41.4], 380, {
          c: WARM,
          a: 0.6,
          d: 11,
        }),
      ],
      points: [point([13.6, 3.2, 38.4], 26, { c: 0x9fc4ff, d: 8 }), point([-13.6, 3.2, 38.4], 26, { c: 0x6fe3ff, d: 8 }), point([0, 3.6, 40.8], 26, { c: WARM, d: 8 }), point([0, 6.4, 34.4], 30, { c: WARM, d: 10 })],
    };
  Z.rig = {
    spots: [
      spot([-9, 9.4, 14.4], [-11, 2, 22.4], 2600, {
        c: DAIS,
        a: 1.2,
        pen: 1,
        d: 26,
      }),
      spot([9, 9.4, 14.4], [11, 2, 22.4], 2600, {
        c: DAIS,
        a: 1.2,
        pen: 1,
        d: 26,
      }),
      spot([-9, 9.4, 38.4], [-11, 2, 30.4], 2600, {
        c: DAIS,
        a: 1.2,
        pen: 1,
        d: 26,
      }),
      spot([9, 9.4, 38.4], [11, 2, 30.4], 2600, {
        c: DAIS,
        a: 1.2,
        pen: 1,
        d: 26,
      }),
    ],
    points: [point([0, 8, 14.4], 260, { c: WARM, d: 22 }), point([0, 8, 22.4], 260, { c: WARM, d: 22 }), point([0, 8, 30.4], 260, { c: WARM, d: 22 }), point([0, 8, 38.4], 260, { c: WARM, d: 22 })],
  };
  let cur = rows[0];
  Z.rigAt = (p) => {
    const k = p.z > MU.cross ? 3 : clamp(Math.floor((p.z - NB.z0) / 8), 0, 2),
      want = k === 3 ? cross : rows[k],
      ck = cur === cross ? 3 : rows.indexOf(cur);
    if (want !== cur && Math.abs(p.z - (NB.z0 + Math.max(k, ck) * 8)) > 0.7) cur = want;
    return cur;
  };
}

/** One alcove: the case at its mouth, the dais and its lamp, the working model, the plaque on the partition beyond, the year on the back wall. */
async function buildAlcove(ctx, M, r, i) {
  const { zones } = ctx,
    Z = zones.nave,
    a = alcove(i),
    s = a.s,
    b = createBuilder(Z.group),
    acc = new THREE.Color(r.accent),
    hx = r.accent;
  // the dais and the lamp over it
  b.cyl(M.block, MU.daisR, MU.daisH, a.cx, MU.daisH / 2, a.zc, { seg: 64 })
    .geo(M.bronze, new THREE.TorusGeometry(MU.daisR, 0.035, 8, 96), a.cx, MU.daisH, a.zc, { rx: Math.PI / 2 })
    .geo(glow(acc.getHex(), 2.2), new THREE.TorusGeometry(MU.daisR + 0.05, 0.018, 6, 96), a.cx, 0.02, a.zc, { rx: Math.PI / 2, cast: false });
  b.cyl(M.ink, 0.3, 0.5, a.cx - s * 1.6, 9.55, a.zc, { seg: 20, r2: 0.2 })
    .cyl(M.ink, 0.02, 0.3, a.cx - s * 1.6, 9.9, a.zc, { seg: 8 })
    .cyl(glow(DAIS, 7), 0.24, 0.012, a.cx - s * 1.6, 9.294, a.zc, {
      seg: 20,
      cast: false,
    });
  ctx.blocks.push([a.cx, 0, a.zc, MU.daisR + 0.15]);
  // the back wall: the year, tall, between two bronze fins
  const back = canvasTex(1024, 512, (c, w, h) => {
    c.fillStyle = '#101319';
    c.fillRect(0, 0, w, h);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.strokeStyle = hx;
    c.globalAlpha = 0.9;
    c.lineWidth = 5;
    c.font = `700 330px ${FONT_D}`;
    c.strokeText(YEAR(r), w / 2, h * 0.46);
    c.globalAlpha = 1;
    c.fillStyle = '#9aa1ab';
    c.font = `500 40px ${FONT_M}`;
    c.fillText(`${r.field.toUpperCase()} · ${r.where.toUpperCase()}`, w / 2, h - 52, w - 60);
  });
  mesh(Z.group, new THREE.PlaneGeometry(6.4, 3.2), screenMat(back, 0.55, { transparent: false, side: THREE.FrontSide }), s * (NB.x1 - 0.04), 5.6, a.zc, { ry: (-s * Math.PI) / 2, cast: false }).material.depthWrite = true;
  for (const dz of [-3.45, 3.45]) b.box(M.bronze, 0.12, 7.6, 0.1, s * (NB.x1 - 0.06), 3.8, a.zc + dz);
  b.finish();
  // the case at the mouth, on the lobby side, with the role's badge in it
  const cx = s * 7.5,
    cz = a.z0 + 1.9,
    g = P.grp(Z.group, cx, 0, cz, (-s * Math.PI) / 2),
    cb = createBuilder(g);
  cb.box(M.bronze, 0.92, 0.08, 0.92, 0, 0.04, 0).box(M.block, 0.82, 0.94, 0.82, 0, 0.55, 0).box(M.bronze, 0.9, 0.06, 0.9, 0, 1.05, 0).box(M.felt, 0.74, 0.02, 0.74, 0, 1.09, 0).box(M.bronze, 0.86, 0.05, 0.86, 0, 1.925, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cb.cyl(M.bronze, 0.012, 0.84, sx * 0.4, 1.5, sz * 0.4, { seg: 8 });
  cb.cyl(glow(CASE, 6), 0.1, 0.008, 0, 1.895, 0, { seg: 16, cast: false })
    .cyl(M.bronze, 0.022, 0.2, 0, 1.2, -0.06, { seg: 10 })
    .cyl(M.bronze, 0.3, 0.03, 0, 1.42, -0.03, {
      rx: Math.PI / 2 - 0.3,
      seg: 48,
    });
  for (let k = 0; k < 3; k++) cb.cyl(M.bronze, 0.006, 0.46, Math.cos((k * TAU) / 3 + 0.5) * 0.44, 2.17, Math.sin((k * TAU) / 3 + 0.5) * 0.44, { seg: 6, cast: false });
  cb.finish();
  const glass = mesh(g, new THREE.BoxGeometry(0.8, 0.8, 0.8), M.caseGlass, 0, 1.5, 0, { cast: false, recv: false });
  ctx.noAO.push(glass);
  const badge = canvasTex(256, 256, (c, w) => {
    c.clearRect(0, 0, w, w);
    c.fillStyle = '#0c0e12';
    c.beginPath();
    c.arc(128, 128, 126, 0, 7);
    c.fill();
    c.strokeStyle = hx;
    c.lineWidth = 9;
    c.beginPath();
    c.arc(128, 128, 112, 0, 7);
    c.stroke();
    c.lineWidth = 2;
    c.beginPath();
    c.arc(128, 128, 96, 0, 7);
    c.stroke();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#f2ede2';
    let fs = 70;
    c.font = `700 ${fs}px ${FONT_D}`;
    while (c.measureText(r.short).width > 170 && fs > 20) {
      fs -= 2;
      c.font = `700 ${fs}px ${FONT_D}`;
    }
    c.fillText(r.short, 128, 124, 180);
    c.fillStyle = hx;
    c.font = `500 20px ${FONT_M}`;
    c.fillText(YEAR(r), 128, 176);
    c.fillText(`0${i + 1}`, 128, 76);
  });
  mesh(g, new THREE.CircleGeometry(0.28, 48), screenMat(badge, 1.1, { side: THREE.FrontSide }), 0, 1.425, -0.013, { rx: -0.3, cast: false });
  // (the passport’s ring: dim till the case’s card has been read, then the role’s colour, lit by the scene from the
  // dock’s record of what was read, his stamp())
  const rm = new THREE.MeshBasicMaterial({
    color: acc.clone().multiplyScalar(0.3),
  });
  ctx.stamps[i] = {
    mat: rm,
    lit: acc.clone().multiplyScalar(5),
    dim: acc.clone().multiplyScalar(0.3),
  };
  mesh(g, new THREE.TorusGeometry(0.46, 0.022, 8, 64), rm, 0, 2.4, 0, {
    rx: Math.PI / 2,
    cast: false,
  });
  ctx.blocks.push([cx, 0, cz, 0.68]);
  // (E at the case is the dock’s card of the role, which stamps the passport: the plan’s read spot, its slot)
  hot(ctx, 'nave', g, [1.1, 2.1, 1.1], [0, 1.1, 0], `Read the case: ${r.short}`, () => {}, 6, [0, 2.75, 0]).userData.hot.slot = `role${i}`;
  // the plaque on the partition beyond (the whole summary, fitted: his cut it at 120 characters)
  const plaque = {
    kicker: `${r.short} · role ${i + 1} of ${ROLES.length}`,
    title: r.org,
    sub: r.shortTitle,
    lines: [`${r.when} · ${r.where}`, r.summary],
    foot: foot(r),
    accent: hx,
    bullets: false,
    body: 0.036,
    slot: `role${i}`,
  };
  panel(ctx, Z, 's', { x0: 0, x1: 0, z0: 0, z1: a.z1 - MU.part / 2 }, a.cx + s * 0.4, 3.35, 4.8, 2.5, plaque, { frame: M.bronzeDark, range: 9, tex: fittedPanel(1024, 533, plaque) });
  // the working model on the dais, half as large again
  const dg = P.grp(Z.group, a.cx, MU.daisH, a.zc, (-s * Math.PI) / 2);
  dg.scale.setScalar(1.3);
  await DIORAMAS[i](ctx, Z, dg, M, r).catch((e) => console.warn('diorama', r.id, e));
}
