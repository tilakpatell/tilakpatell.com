// The Experience station’s hull: his runner’s stations/experience.js
// (buildExterior), converted onto the site’s kit, his numbers kept. The same
// rooms read from outside: one plated barrel over the nave with a bronze rib
// at every bay, three fins a side at the alcove walls with a pinnacle on
// each, the rotunda’s drum and dome with the lit eye at its crown, a mast
// behind with six rings of light in the roles’ colours (the oldest lowest),
// dishes on the instrument room, engines behind the screen room, tanks along
// the keel; slate plating with bronze. The shell’s hull() wraps every room,
// the larger bay too. What differs from his: the name board over the mouth
// stands at the larger mouth’s lintel, as high above it as his stood above
// his; its number is the station’s place among the site’s six, from the
// stations the stage is handed.
//
//   buildExterior(ctx, M)

import * as THREE from 'three';
import { createBuilder, mesh, glow, screenMat, canvasTex, FONT_D, FONT_M, TAU, clamp, S } from '../../../../../../lib/three/built/kit';
import { ACC, ACCH, WARM, HB, NB, RB, IB, SB, MU, RDOME, BAY } from './plan';
import { ROLES } from './data';

const { hull, T: WT, CLAD } = S;

export function buildExterior(ctx, M) {
  const { L, zones } = ctx,
    Z = zones.ext,
    G = Z.group,
    b = createBuilder(G),
    O = WT + CLAD,
    H = NB.h,
    zm = (NB.z0 + NB.z1) / 2,
    len = NB.z1 - NB.z0 + 2 * O;
  hull(ctx, { plate: M.plate, dark: M.plateDark, port: 0xffc98a, portP: 0.17, accent: ACC, seed: 71, greeble: 0.6 });
  // the nave's roof: one great plated barrel from wall to wall, a bronze rib at every bay, a lit spine, and a row of lights at the springing
  const hw = NB.x1 + O,
    rise2 = 7.2,
    R2 = (hw * hw + rise2 * rise2) / (2 * rise2),
    cy2 = H + O + rise2 - R2,
    th2 = Math.asin(hw / R2),
    arcAt = (f, dr = 0) => [(R2 + dr) * Math.sin(f), cy2 + (R2 + dr) * Math.cos(f)];
  b.bb(M.plateDark, NB.x0 - O, NB.x1 + O, H + WT, H + O, NB.z0 - O, NB.z1 + O);
  const vg = new THREE.CylinderGeometry(R2, R2, len, 72, 1, true, Math.PI - th2, 2 * th2),
    uv = vg.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.8, uv.getY(i) * 2.4);
  vg.rotateX(Math.PI / 2);
  b.geo(M.plate, vg, 0, cy2, zm);
  const seg = new THREE.Shape();
  seg.moveTo(-hw, H + O);
  seg.absarc(0, cy2, R2, Math.PI / 2 + th2, Math.PI / 2 - th2, true);
  seg.closePath();
  b.geo(M.plateDark, new THREE.ShapeGeometry(seg, 40), 0, 0, NB.z1 + O).geo(M.plateDark, new THREE.ShapeGeometry(seg, 40), 0, 0, NB.z0 - O, { ry: Math.PI });
  for (let k = 0; k <= 4; k++) b.geo(M.plateBronze, new THREE.TorusGeometry(R2 + 0.05, 0.36, 8, 48, 2 * th2).rotateZ(Math.PI / 2 - th2), 0, cy2, clamp(NB.z0 + k * MU.len, NB.z0 - O + 0.36, NB.z1 + O - 0.36));
  b.box(M.plateDark, 1.4, 0.6, len, 0, cy2 + R2 + 0.16, zm).box(glow(WARM, 3), 0.24, 0.06, len - 2, 0, cy2 + R2 + 0.5, zm, { cast: false });
  for (const s of [-1, 1]) {
    for (const f of [0.28, 0.52]) {
      const [x, y] = arcAt(s * f, 0.08);
      b.box(M.plateDark, 0.5, 0.22, len, x, y, zm, { rz: -s * f });
    }
    for (let z = NB.z0 + 1.4; z < NB.z1; z += 2) {
      const [x, y] = arcAt(s * (th2 - 0.1), 0.03);
      b.box(glow(0xffc98a, 2.8), 0.9, 0.5, 0.04, x, y, z, { rz: -s * (th2 - 0.1), cast: false });
    }
    for (let z = NB.z0 + 4; z < NB.z1; z += 8) {
      const [x, y] = arcAt(s * 0.4, 0.03);
      b.box(glow(0xffe2bd, 2.4), 2.6, 0.05, 1.2, x, y, z, { rz: -s * 0.4, cast: false });
    }
  }
  // three fins a side, one at each alcove wall, a pinnacle on each, carrying a long solar strip
  const fin = new THREE.Shape();
  fin.moveTo(0, -1.4);
  fin.lineTo(10.4, -1.4);
  fin.lineTo(10.4, 1.2);
  fin.lineTo(1.3, H + 0.9);
  fin.lineTo(0, H + 0.9);
  fin.closePath();
  const fh = new THREE.Path();
  fh.moveTo(1.3, 0.2);
  fh.lineTo(7.8, 0.2);
  fh.lineTo(1.3, 7.2);
  fh.closePath();
  fin.holes.push(fh);
  const pin = new THREE.LatheGeometry(
    [
      [0.75, 0],
      [0.8, 0.5],
      [0.5, 0.9],
      [0.42, 5.2],
      [0.55, 5.5],
      [0.2, 6.2],
      [0.08, 9.4],
      [0, 9.5],
    ].map((q) => new THREE.Vector2(q[0], q[1])),
    16,
  );
  for (const s of [-1, 1]) {
    for (const z of [NB.z0, 18.4, 26.4]) {
      const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.8, bevelEnabled: false }),
        fx = s * (hw - 0.05);
      b.geo(M.plateDark, fg, fx, 0, z + (s > 0 ? -0.4 : 0.4), { ry: s > 0 ? 0 : Math.PI });
      b.geo(M.plateBronze, pin, fx + s * 0.7, H + 0.9, z)
        .box(glow(0xff5a30, 4), 0.3, 0.3, 0.3, s * (hw + 10.4), 1.35, z, { cast: false })
        .geo(glow(0xffe2bd, 5), new THREE.SphereGeometry(0.14, 10, 8), fx + s * 0.7, H + 10.5, z, { cast: false });
    }
    b.box(L.solar, 6.2, 0.12, 18, s * (hw + 7.6), 2.6, 17.9, { rz: s * 0.3 })
      .box(M.plateDark, 6.5, 0.2, 0.3, s * (hw + 7.6), 2.54, 17.9, { rz: s * 0.3 })
      .box(M.plateDark, 0.3, 0.3, 18.5, s * (hw + 7.6), 2.4, 17.9, { rz: s * 0.3 });
  }
  // the rotunda: a flat roof with the drum let into it, a plated dome with bronze ribs, and the eye at its crown
  const a2 = RDOME.a + 1.7,
    top = RB.h + O,
    sh = new THREE.Shape();
  sh.moveTo(RB.x0 - O, -(RB.z0 - O));
  sh.lineTo(RB.x1 + O, -(RB.z0 - O));
  sh.lineTo(RB.x1 + O, -(RB.z1 + O));
  sh.lineTo(RB.x0 - O, -(RB.z1 + O));
  sh.closePath();
  const hp = new THREE.Path();
  hp.absarc(RDOME.x, -RDOME.z, a2 - 0.5, 0, TAU, true);
  sh.holes.push(hp);
  const rg = new THREE.ExtrudeGeometry(sh, { depth: CLAD, bevelEnabled: false, curveSegments: 64 });
  rg.rotateX(-Math.PI / 2);
  b.geo(M.plate, rg, 0, RB.h + WT, 0);
  const drum = 1.5,
    rise = 5.4,
    DR = (a2 * a2 + rise * rise) / (2 * rise),
    yc = top + drum + rise - DR,
    thd = Math.asin(a2 / DR),
    eye = 0.16;
  b.cyl(M.plateDark, a2 + 0.1, drum, RDOME.x, top + drum / 2, RDOME.z, { seg: 72, open: true })
    .geo(M.plateBronze, new THREE.TorusGeometry(a2 + 0.1, 0.26, 8, 96), RDOME.x, top + drum, RDOME.z, { rx: Math.PI / 2 })
    .geo(M.plateBronze, new THREE.TorusGeometry(a2 + 0.1, 0.2, 8, 96), RDOME.x, top + 0.1, RDOME.z, { rx: Math.PI / 2 });
  for (let k = 0; k < 24; k++) {
    const a = (k * TAU) / 24;
    b.box(glow(0xffc98a, 2.6), 0.7, 0.5, 0.04, RDOME.x + Math.cos(a) * (a2 + 0.13), top + drum * 0.5, RDOME.z + Math.sin(a) * (a2 + 0.13), { ry: Math.PI / 2 - a, cast: false });
  }
  const dg = new THREE.SphereGeometry(DR, 72, 20, 0, TAU, eye, thd - eye),
    duv = dg.attributes.uv;
  for (let i = 0; i < duv.count; i++) duv.setXY(i, duv.getX(i) * 8, duv.getY(i) * 1.5);
  b.geo(M.plate, dg, RDOME.x, yc, RDOME.z);
  for (let k = 0; k < 12; k++) b.geo(M.plateBronze, new THREE.TorusGeometry(DR + 0.02, 0.15, 6, 24, thd - eye).rotateZ(Math.PI / 2 - thd), RDOME.x, yc, RDOME.z, { ry: (k * TAU) / 12 });
  const er = DR * Math.sin(eye),
    ey = yc + DR * Math.cos(eye);
  b.geo(M.plateBronze, new THREE.TorusGeometry(er, 0.22, 8, 48), RDOME.x, ey, RDOME.z, { rx: Math.PI / 2 }).cyl(glow(0xdfeaff, 5), er, 0.08, RDOME.x, ey - 0.05, RDOME.z, { seg: 40, cast: false });
  // the mast behind: six rings of light, a ring for each role, the oldest lowest
  const mx = 0,
    mz = SB.z1 - 3.4,
    my = SB.h + O;
  b.cyl(M.plateDark, 0.9, 1.2, mx, my + 0.6, mz, { seg: 16 }).cyl(M.plateDark, 0.22, 15, mx, my + 8.5, mz, { seg: 10, r2: 0.1 });
  ROLES.forEach((r, i) => {
    const y = my + 3 + i * 2,
      rr = 2.3 - i * 0.25;
    b.geo(M.plateDark, new THREE.TorusGeometry(rr, 0.1, 6, 48), mx, y, mz, { rx: Math.PI / 2 }).geo(glow(new THREE.Color(r.accent).getHex(), 3.4), new THREE.TorusGeometry(rr + 0.12, 0.05, 5, 48), mx, y, mz, { rx: Math.PI / 2, cast: false });
    for (let q = 0; q < 3; q++) b.cyl(M.plateDark, 0.04, rr, mx + (Math.cos((q * TAU) / 3) * rr) / 2, y, mz + (Math.sin((q * TAU) / 3) * rr) / 2, { rz: Math.PI / 2, ry: (-q * TAU) / 3, seg: 6 });
  });
  const bl = mesh(G, new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff3020 }), mx, my + 16.1, mz, { cast: false });
  Z.tick.push((t) => {
    const k = Math.max(0, Math.sin(t * 2.2)) ** 6;
    bl.material.color.setRGB(0.4 + 9 * k, 0.08 + 1.2 * k, 0.05);
  });
  // dishes on the instrument room, engines behind the screen room, tanks along the keel
  for (const [x, z, r] of [
    [-27.6, 35.6, 1.7],
    [-21.4, 41.4, 1.2],
  ]) {
    const y = IB.h + O;
    b.cyl(M.plateDark, 0.16, 1.5, x, y + 0.75, z, { seg: 8 })
      .geo(L.pWhite, new THREE.SphereGeometry(r * 1.6, 28, 10, 0, TAU, 0, 0.68), x, y + 1.5 + r * 1.6 + 0.2, z, { rx: Math.PI, order: 'YXZ' })
      .cyl(M.plateDark, 0.04, r, x, y + 2 + r * 0.3, z, { seg: 6 });
  }
  const bell = new THREE.LatheGeometry(
    [
      [0.6, 0],
      [0.75, 0.4],
      [1.25, 2.2],
      [1.33, 2.4],
      [1.2, 2.4],
      [0.66, 0.5],
      [0.4, 0.1],
    ].map((p) => new THREE.Vector2(p[0], p[1])),
    28,
  );
  for (const x of [-4.6, 0, 4.6]) {
    b.geo(M.plateDark, bell, x, 4.2, SB.z1 + O - 0.1, { rx: Math.PI / 2 });
    b.cyl(glow(0x8fc8ff, 3), 0.6, 0.05, x, 4.2, SB.z1 + O + 0.5, { rx: Math.PI / 2, seg: 24, cast: false });
  }
  b.box(M.plateDark, 1.2, 1.2, 30, 0, -2.3, zm);
  for (const z of [14.4, 22.4, 30.4, 38.4]) for (const s of [-1, 1]) b.geo(L.foil, new THREE.SphereGeometry(1.7, 24, 14), s * 2.6, -3.1, z);
  b.finish();
  // the name board over the mouth (his stood 12.95 m up over a mouth 11 m tall: as far over the larger one)
  const no = Math.max(1, (ctx.stations ?? []).findIndex((s) => s.id === 'experience') + 1),
    of = Math.max(no, (ctx.stations ?? []).length || 6);
  const st = canvasTex(2048, 320, (c, w, h) => {
    c.fillStyle = '#0a0c10';
    c.fillRect(0, 0, w, h);
    c.fillStyle = ACCH;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 196px ${FONT_D}`;
    c.fillText('E X P E R I E N C E', w / 2, h * 0.56 + 8, w - 120);
    c.font = `500 44px ${FONT_M}`;
    c.textAlign = 'left';
    c.fillText('THE HALL OF ROLES', 60, 56);
    c.textAlign = 'right';
    c.fillText(`TP · STATION ${String(no).padStart(2, '0')} OF ${String(of).padStart(2, '0')}`, w - 60, 56);
  });
  mesh(G, new THREE.PlaneGeometry(22, 3.44), screenMat(st, 1.5, { transparent: false, side: THREE.FrontSide }), 0, BAY.mouth.y1 + 1.95, HB.z0 - O - 0.86, { ry: Math.PI, cast: false }).material.depthWrite = true;
  Z.rig = {
    spots: [zones.hangar.rig.spots[0], zones.hangar.rig.spots[1], zones.hangar.rig.spots[2], zones.hangar.rig.spots[3]],
    points: [zones.hangar.rig.points[3], zones.hangar.rig.points[0], zones.hangar.rig.points[1], zones.hangar.rig.points[2]],
  };
}
