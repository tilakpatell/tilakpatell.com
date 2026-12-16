// The Projects station’s hull, round the rooms’ own boxes. The owner’s
// reference station’s exterior.js, converted one for one onto the site’s kit.

import * as THREE from 'three';
import { createBuilder, mesh, glow, screenMat, TAU, paintDecal, canvasTex, FONT_D, seeded } from '../../../../../../lib/three/built/kit';
import { BAYS, SUN } from './world';
import { HANGAR } from './plan';

export function buildExterior(ctx) {
  const { L, zones } = ctx,
    Z = zones.ext,
    G = Z.group,
    b = createBuilder(G),
    P = L.plating,
    D = L.platingDark,
    Y0 = -1.2;
  // ---- hangar shell, round plan.js’s HANGAR (the reference’s was x ±22, z ±30, h 16, its door x ±16, y 0..12:
  // the same plating over the longer, wider, taller room the site’s ships need)
  const { x0: XW, x1: XE, z0: ZD, z1: ZB, h: H, cx: CX } = HANGAR;
  const DH = HANGAR.door.half;
  const DT = HANGAR.door.h;
  const MX = (XW + XE) / 2;
  const MZ = (ZD + ZB) / 2;
  const TOP = H + 1.35;
  b.bb(P, XW - 1.8, XE + 1.8, H + 1, TOP, ZD - 1.8, ZB + 1.8);
  b.bb(P, XW - 1.8, XW - 1, Y0, TOP, ZD - 1.8, ZB + 1.8).bb(P, XW - 1.8, XE + 1.8, Y0, TOP, ZB + 1, ZB + 1.8);
  b.bb(P, XW - 1.8, CX - DH, Y0, TOP, ZD - 1.8, ZD - 1)
    .bb(P, CX + DH, XE + 1.8, Y0, TOP, ZD - 1.8, ZD - 1)
    .bb(P, CX - DH, CX + DH, DT + 0.05, TOP, ZD - 1.8, ZD - 1);
  b.bb(P, XE + 1, XE + 1.8, Y0, TOP, ZD - 1.8, 7.1)
    .bb(P, XE + 1, XE + 1.8, Y0, TOP, 16.9, ZB + 1.8)
    .bb(P, XE + 1, XE + 1.8, 5.9, TOP, 7.1, 16.9);
  b.bb(D, XW - 1.8, XE + 1.8, -1.6, Y0, -37.4, ZB + 1.8);
  // door surround: heavy collar with guide lights
  for (const s of [-1, 1]) {
    b.bb(D, CX + s * (DH + 1.6) - 0.9, CX + s * (DH + 1.6) + 0.9, Y0, DT + 1.6, -32.6, -31.8);
    for (let y = 1; y < DT; y += 2.2) b.box(glow(0xbfe8ff, 5), 0.16, 0.7, 0.08, CX + s * (DH + 1.6), y, -32.64);
  }
  b.bb(D, CX - DH - 2.5, CX + DH + 2.5, DT + 0.6, DT + 2.2, -32.6, -31.8);
  for (let x = CX - DH + 1; x <= CX + DH - 1; x += 3) b.box(glow(0xffb454, 5), 0.7, 0.16, 0.08, x, DT + 1.4, -32.64);
  // ---- promenade
  b.bb(P, 23.8, 73.1, 5.6, 5.9, 7.1, 16.9);
  for (const [x0, x1] of [
    [23.8, 27.1],
    [44.9, 49.1],
    [66.9, 73.1],
  ]) {
    b.bb(P, x0, x1, Y0, 5.9, 7.1, 7.4).bb(P, x0, x1, Y0, 5.9, 16.6, 16.9);
  }
  b.bb(D, 23.8, 73.1, -1.6, Y0, 7.1, 16.9);
  // ---- bays
  for (const k of Object.keys(BAYS)) {
    const B = BAYS[k],
      cx = B.cx;
    if (B.front) {
      b.bb(P, cx - 8.9, cx + 8.9, 7.1, 7.4, -6.9, 8)
        .bb(P, cx - 8.9, cx - 8.6, Y0, 7.4, -6.9, 7.1)
        .bb(P, cx + 8.6, cx + 8.9, Y0, 7.4, -6.9, 7.1);
      b.bb(P, cx - 8.9, cx - 6, Y0, 7.4, -6.9, -6.6)
        .bb(P, cx + 6, cx + 8.9, Y0, 7.4, -6.9, -6.6)
        .bb(P, cx - 6, cx + 6, Y0, 0.7, -6.9, -6.6)
        .bb(P, cx - 6, cx + 6, 5.5, 7.4, -6.9, -6.6);
      b.bb(P, cx - 8.9, cx + 8.9, 5.9, 7.4, 8, 8.25).bb(D, cx - 8.9, cx + 8.9, -1.6, Y0, -6.9, 7.1);
      b.bb(D, cx - 6.5, cx + 6.5, 0.2, 0.6, -7.25, -6.9).bb(D, cx - 6.5, cx + 6.5, 5.6, 6, -7.25, -6.9);
      for (const s of [-1, 1]) b.bb(D, cx + s * 6.3 - 0.2, cx + s * 6.3 + 0.2, 0.2, 6, -7.25, -6.9);
    } else {
      b.bb(P, cx - 8.9, cx + 8.9, 7.1, 7.4, 16, 30.9)
        .bb(P, cx - 8.9, cx - 8.6, Y0, 7.4, 16.9, 30.9)
        .bb(P, cx + 8.6, cx + 8.9, Y0, 7.4, 16.9, 30.9);
      b.bb(P, cx - 8.9, cx + 8.9, Y0, 7.4, 30.6, 30.9)
        .bb(P, cx - 8.9, cx + 8.9, 5.9, 7.4, 15.75, 16)
        .bb(D, cx - 8.9, cx + 8.9, -1.6, Y0, 16.9, 30.9);
    }
  }
  // ---- observation deck (interior x 74..100, z -2..26, h 8; windows on -z and +x)
  b.bb(P, 73.1, 100.9, 8.6, 8.9, -2.9, 26.9).bb(P, 73.1, 100.9, Y0, 8.9, 26.6, 26.9);
  b.bb(P, 73.1, 73.4, Y0, 8.9, -2.9, 7.1).bb(P, 73.1, 73.4, Y0, 8.9, 16.9, 26.9).bb(P, 73.1, 73.4, 5.9, 8.9, 7.1, 16.9);
  b.bb(P, 73.1, 77, Y0, 8.9, -2.9, -2.6).bb(P, 97, 100.9, Y0, 8.9, -2.9, -2.6).bb(P, 77, 97, Y0, 0.8, -2.9, -2.6).bb(P, 77, 97, 7, 8.9, -2.9, -2.6);
  b.bb(P, 100.6, 100.9, Y0, 8.9, -2.9, 1).bb(P, 100.6, 100.9, Y0, 8.9, 23, 26.9).bb(P, 100.6, 100.9, Y0, 0.8, 1, 23).bb(P, 100.6, 100.9, 7, 8.9, 1, 23);
  b.bb(D, 73.1, 100.9, -1.6, Y0, -2.9, 26.9);
  b.bb(D, 76.6, 97.4, 0.3, 0.7, -3.25, -2.9).bb(D, 76.6, 97.4, 7.1, 7.5, -3.25, -2.9).bb(D, 100.9, 101.25, 0.3, 0.7, 0.6, 23.4).bb(D, 100.9, 101.25, 7.1, 7.5, 0.6, 23.4);
  // ---- keel: lower service hull with thrusters
  b.bb(D, -14, 92, -6.2, -1.6, 2, 22).bb(P, -10, 88, -7, -6.2, 5, 19);
  for (const x of [-8, 14, 36, 58, 80]) {
    b.bb(L.hull, x - 0.5, x + 0.5, -6.2, -1.6, 0.8, 23.2);
  }
  for (const [x, z] of [
    [-14.6, 6],
    [-14.6, 18],
    [92.6, 6],
    [92.6, 18],
  ]) {
    b.cyl(L.hull, 1.5, 2.4, x, -3.9, z, { rz: Math.PI / 2, seg: 24, r2: 1.0 });
    b.cyl(glow(0x7fb8ff, 1.6), 0.8, 0.1, x + (x < 0 ? -1.2 : 1.2), -3.9, z, { rz: Math.PI / 2, seg: 24 });
  }
  for (const z of [8, 12, 16]) b.cyl(L.foil, 0.45, 100, 39, -4, z + 0.0, { rz: Math.PI / 2, seg: 14 });
  // ---- roof greebles
  const R = seeded(91);
  const scatter = (x0, x1, z0, z1, y, n) => {
    for (let i = 0; i < n; i++) {
      const w = 1 + R() * 3.4,
        d = 1 + R() * 3.4,
        h = 0.18 + R() * 0.7,
        x = x0 + w / 2 + R() * (x1 - x0 - w),
        z = z0 + d / 2 + R() * (z1 - z0 - d),
        t = R();
      if (t < 0.14) {
        b.cyl(L.foil, 0.5 + R() * 0.5, 1.6 + R() * 2.4, x, y + 0.65, z, { rz: Math.PI / 2, ry: R() < 0.5 ? 0 : Math.PI / 2, seg: 16 });
      } else if (t < 0.22) {
        b.cyl(D, 0.35, 1.2 + R() * 1.2, x, y + 0.6, z, { seg: 12 });
        b.geo(L.steel, new THREE.SphereGeometry(0.38, 14, 8), x, y + 1.3, z);
      } else b.box(t < 0.6 ? P : D, w, h, d, x, y + h / 2, z);
    }
  };
  scatter(XW, XE, ZD, -1.5, TOP, 56);
  scatter(XW, XE, 9.5, ZB, TOP, 120);
  scatter(25, 72, 8, 16, 5.9, 18);
  for (const k of Object.keys(BAYS)) {
    const B = BAYS[k];
    scatter(B.cx - 8, B.cx + 8, B.front ? -6 : 17, B.front ? 7 : 30, 7.4, 12);
  }
  scatter(75, 99, -1, 25, 8.9, 26);
  // edge rails along the hangar roof
  for (const s of [-1, 1]) {
    b.box(D, 0.5, 0.5, ZB - ZD + 3, (s < 0 ? XW : XE) + s * 1.4, TOP + 0.25, MZ);
    b.box(D, XE - XW + 3, 0.5, 0.5, MX, TOP + 0.25, (s < 0 ? ZD : ZB) + s * 1.4);
  }
  // lit ports along the hull sides
  const port = glow(0xffe1b0, 2.6);
  const ROWS = [];
  for (let y = 5.5; y < H - 2; y += 4) ROWS.push(y);
  for (const y of ROWS)
    for (let z = ZD + 3; z <= ZB - 3; z += 3) {
      if (R() < 0.68) b.box(port, 0.06, 0.55, 1.1, XW - 1.83, y, z);
      if (R() < 0.6 && (z < 5 || z > 19 || y > 7)) b.box(port, 0.06, 0.55, 1.1, XE + 1.83, y, z);
    }
  for (const y of ROWS) for (let x = XW + 2; x <= XE - 2; x += 3) if (R() < 0.65) b.box(port, 1.1, 0.55, 0.06, x, y, ZB + 1.83);
  for (let x = 2; x <= 86; x += 3.5) if (R() < 0.7) b.box(port, 1.3, 0.5, 0.06, x, -3.6, 1.97);
  // ---- mid-scale structure: ribs, a service trench, tanks, engines, the hoop
  for (let z = ZD + 3; z <= ZB - 2.9; z += 9) {
    b.bb(D, XW - 2.2, XW - 1.8, Y0, TOP + 0.25, z - 0.35, z + 0.35);
    if (z < 5 || z > 19) b.bb(D, XE + 1.8, XE + 2.2, z > 19 ? Y0 : 7.6, TOP + 0.25, z - 0.35, z + 0.35);
  }
  for (let x = XW + 4; x <= XE - 3.9; x += 9) b.bb(D, x - 0.35, x + 0.35, Y0, TOP + 0.25, ZB + 1.8, ZB + 2.2);
  b.bb(D, XW - 2.05, XW - 1.8, 7.4, 8.6, ZD - 1.8, ZB + 1.8).bb(D, XW - 1.8, XE + 1.8, 7.4, 8.6, ZB + 1.8, ZB + 2.05);
  // (the reference’s two tanks on the west side, the size it made them, and a second pair along the longer hull)
  for (const tz of [-1, 45])
    for (const y of [4.2, 11.6]) {
      b.cyl(P, 2.7, 38, XW - 5.6, y, tz, { rx: Math.PI / 2, seg: 32 });
      for (const s2 of [-1, 1]) b.geo(P, new THREE.SphereGeometry(2.7, 32, 12, 0, TAU, 0, Math.PI / 2), XW - 5.6, y, tz + s2 * 19, { rx: (s2 * Math.PI) / 2, sy: 0.7 });
      for (const z of [-14, -5, 5, 14]) {
        b.cyl(L.foil, 2.76, 1.1, XW - 5.6, y, tz + z, { rx: Math.PI / 2, seg: 32 });
        b.box(D, 2.4, 0.5, 0.5, XW - 3.2, y, tz + z + 1.6);
      }
    }
  for (const x of [CX - 24, CX - 8, CX + 8, CX + 24]) {
    b.cyl(D, 3.4, 2.2, x, H / 2, ZB + 2.9, { rx: Math.PI / 2, seg: 32 }).cyl(L.hull, 4.3, 4.6, x, H / 2, ZB + 6.2, { rx: -Math.PI / 2, seg: 40, r2: 2.4, open: true });
    b.cyl(glow(0x7fb8ff, 2.2), 2.3, 0.1, x, H / 2, ZB + 4.6, { rx: Math.PI / 2, seg: 32 });
  }
  const ring = new THREE.TorusGeometry(33, 1.25, 14, 160),
    ruv = ring.attributes.uv;
  for (let i = 0; i < ruv.count; i++) ruv.setXY(i, ruv.getX(i) * 23, ruv.getY(i) * 0.87);
  b.geo(P, ring, 48, 4, 12, { ry: Math.PI / 2 });
  b.geo(glow(0xffe1b0, 2.2), new THREE.TorusGeometry(33, 0.09, 6, 160), 46.72, 4, 12, { ry: Math.PI / 2 });
  for (const a of [0.62, 2.2, 3.76, 5.34]) {
    const cy = Math.sin(a),
      cz = Math.cos(a);
    const r0 = cy > 0 ? 4 : 11,
      len = 33 - r0,
      rm = r0 + len / 2;
    b.cyl(D, 0.55, len, 48, 4 + cy * rm, 12 + cz * rm, { rx: Math.PI / 2 - a, seg: 12 });
    b.box(D, 2.6, 2.6, 2.6, 48, 4 + cy * 33, 12 + cz * 33, { rx: -a });
  }
  // ---- solar wing on a mast above the hangar
  const UP = H - 16; // (what stood on the reference’s roof stands on this one)
  b.cyl(L.steel, 0.7, 12, CX, 23 + UP, 22, { seg: 16 })
    .cyl(L.hull, 1.1, 1.2, CX, 17.9 + UP, 22, { seg: 16 })
    .cyl(L.steel, 0.42, 112, CX, 28.4 + UP, 22, { rz: Math.PI / 2, seg: 14 });
  const tilt = Math.atan2(SUN.y, -SUN.z);
  for (const dx of [-45, -24.5, 24.5, 45]) {
    const x = CX + dx;
    b.box(L.solar, 18.5, 11, 0.14, x, 28.4 + UP, 22, { rx: tilt });
    b.box(L.steel, 18.9, 0.3, 0.3, x, 28.4 + UP, 22, { rx: tilt })
      .box(L.steel, 0.3, 11.3, 0.26, x - 9.3, 28.4 + UP, 22, { rx: tilt })
      .box(L.steel, 0.3, 11.3, 0.26, x + 9.3, 28.4 + UP, 22, { rx: tilt });
  }
  // radiators over the promenade
  for (const x of [30, 40, 54, 64]) {
    b.cyl(L.steel, 0.18, 5, x, 8.4, 12, { seg: 8 });
    b.box(L.pWhite, 0.16, 5.5, 7.6, x, 11.6, 12);
  }
  // comms mast on the deck
  b.cyl(D, 0.5, 9, 92, 13.4, 20, { seg: 12, r2: 0.28 });
  const pr = [];
  for (let i = 0; i <= 16; i++) {
    const r = (i / 16) * 3;
    pr.push(new THREE.Vector2(r, r * r * 0.11));
  }
  const dishM = new THREE.MeshStandardMaterial({ color: 0xdfe2e6, roughness: 0.38, metalness: 0.35, side: THREE.DoubleSide });
  b.geo(dishM, new THREE.LatheGeometry(pr, 48), 92, 15.2, 18.6, { rx: -1.05, ry: 0.5 }).cyl(L.steel, 0.05, 2.6, 92.6, 16.2, 17.5, { rx: -1.05, ry: 0.5, seg: 6 });
  for (const dx of [-0.9, 0.9]) b.cyl(L.steel, 0.04, 4.2, 92 + dx, 19.6, 20, { seg: 6 });
  b.finish();
  // ---- lettering
  const b2 = createBuilder(G);
  const txt = (s, px, w, h, col) =>
    paintDecal(
      w,
      h,
      (c) => {
        c.fillStyle = col;
        c.font = `700 ${px}px ${FONT_D}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(s, w / 2, h / 2 + px * 0.05);
      },
      0.46,
      px + 3,
    );
  const dm = (t) =>
    new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.55, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  mesh(G, new THREE.PlaneGeometry(18, 3), dm(txt('TP-01', 230, 1536, 256, '#15171a')), CX, (DT + 2.2 + TOP) / 2, ZD - 1.82, { ry: Math.PI, cast: false });
  const rg = new THREE.PlaneGeometry(42, 7);
  rg.rotateX(-Math.PI / 2);
  const roofTx = canvasTex(2048, 341, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#ffe9c8';
    c.font = `700 250px ${FONT_D}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('TILAK PATEL', w / 2, h / 2 + 12);
  });
  b2.box(D, 44, 0.5, 9, CX, TOP + 0.25, 4).finish();
  const rm = mesh(G, rg, screenMat(roofTx, 1.5, { side: THREE.FrontSide }), CX, TOP + 0.52, 4, { ry: Math.PI, cast: false });
  rm.renderOrder = 3;
  ctx.noAO.push(rm);
  mesh(G, new THREE.PlaneGeometry(9, 1.5), dm(txt('MISSION LOG', 150, 1536, 256, '#15171a')), 87, 8.0, -2.92, { ry: Math.PI, cast: false });
  // ---- nav lights
  const red = new THREE.MeshBasicMaterial({ color: 0xff2010 }),
    grn = new THREE.MeshBasicMaterial({ color: 0x20ff50 }),
    wht = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const sp = new THREE.SphereGeometry(0.34, 12, 8);
  mesh(G, sp, red, CX - 56.2, 28.4 + UP, 22);
  mesh(G, sp, grn, CX + 56.2, 28.4 + UP, 22);
  mesh(G, sp, wht, 92, 22, 20);
  mesh(G, sp, wht, CX, 29.4 + UP, 22);
  mesh(G, sp, red, XW - 1.6, TOP + 0.55, ZD - 1.6);
  mesh(G, sp, grn, 100.7, 9.2, -2.7);
  Z.tick.push((t) => {
    const k = 1.5 + Math.pow(Math.max(0, Math.sin(t * 2.2)), 8) * 16,
      s = (t * 0.8) % 1 < 0.06 ? 22 : 0.6;
    red.color.setRGB(k, 0.12 * k, 0.06 * k);
    grn.color.setRGB(0.1 * k, k, 0.25 * k);
    wht.color.setScalar(s);
  });
}
