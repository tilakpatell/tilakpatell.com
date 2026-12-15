// The outside of the station: hull cladding wrapped around the exact interior volumes,
// so the bay door and every window you see from space open onto the real rooms.
import * as THREE from 'three';
import { Builder, mesh, glow, screenMat, TAU } from './kit.js';
import { paintDecal, canvasTex, FONT_D, rng } from './tex.js';
import { BAYS, SUN } from './world.js';

export function buildExterior(ctx) {
  const { L, zones } = ctx, Z = zones.ext, G = Z.group, b = new Builder(G), P = L.plating, D = L.platingDark, Y0 = -1.2;
  // ---- hangar shell (interior x +-22, z +-30, h 16; door x +-16, y 0..12 on the -z face)
  b.bb(P, -23.8, 23.8, 17, 17.35, -31.8, 31.8);
  b.bb(P, -23.8, -23, Y0, 17.35, -31.8, 31.8).bb(P, -23.8, 23.8, Y0, 17.35, 31, 31.8);
  b.bb(P, -23.8, -16, Y0, 17.35, -31.8, -31).bb(P, 16, 23.8, Y0, 17.35, -31.8, -31).bb(P, -16, 16, 12.05, 17.35, -31.8, -31);
  b.bb(P, 23, 23.8, Y0, 17.35, -31.8, 7.1).bb(P, 23, 23.8, Y0, 17.35, 16.9, 31.8).bb(P, 23, 23.8, 5.9, 17.35, 7.1, 16.9);
  b.bb(D, -23.8, 23.8, -1.6, Y0, -37.4, 31.8);
  // door surround: heavy collar with guide lights
  for (const s of [-1, 1]) { b.bb(D, s * 17.6 - .9, s * 17.6 + .9, Y0, 13.6, -32.6, -31.8); for (let y = 1; y < 12; y += 2.2) b.box(glow(0xbfe8ff, 5), .16, .7, .08, s * 17.6, y, -32.64); }
  b.bb(D, -18.5, 18.5, 12.6, 14.2, -32.6, -31.8);
  for (let x = -15; x <= 15; x += 3) b.box(glow(0xffb454, 5), .7, .16, .08, x, 13.4, -32.64);
  // ---- promenade
  b.bb(P, 23.8, 73.1, 5.6, 5.9, 7.1, 16.9);
  for (const [x0, x1] of [[23.8, 27.1], [44.9, 49.1], [66.9, 73.1]]) { b.bb(P, x0, x1, Y0, 5.9, 7.1, 7.4).bb(P, x0, x1, Y0, 5.9, 16.6, 16.9); }
  b.bb(D, 23.8, 73.1, -1.6, Y0, 7.1, 16.9);
  // ---- bays
  for (const k of Object.keys(BAYS)) {
    const B = BAYS[k], cx = B.cx;
    if (B.front) {
      b.bb(P, cx - 8.9, cx + 8.9, 7.1, 7.4, -6.9, 8).bb(P, cx - 8.9, cx - 8.6, Y0, 7.4, -6.9, 7.1).bb(P, cx + 8.6, cx + 8.9, Y0, 7.4, -6.9, 7.1);
      b.bb(P, cx - 8.9, cx - 6, Y0, 7.4, -6.9, -6.6).bb(P, cx + 6, cx + 8.9, Y0, 7.4, -6.9, -6.6).bb(P, cx - 6, cx + 6, Y0, .7, -6.9, -6.6).bb(P, cx - 6, cx + 6, 5.5, 7.4, -6.9, -6.6);
      b.bb(P, cx - 8.9, cx + 8.9, 5.9, 7.4, 8, 8.25).bb(D, cx - 8.9, cx + 8.9, -1.6, Y0, -6.9, 7.1);
      b.bb(D, cx - 6.5, cx + 6.5, .2, .6, -7.25, -6.9).bb(D, cx - 6.5, cx + 6.5, 5.6, 6, -7.25, -6.9);
      for (const s of [-1, 1]) b.bb(D, cx + s * 6.3 - .2, cx + s * 6.3 + .2, .2, 6, -7.25, -6.9);
    } else {
      b.bb(P, cx - 8.9, cx + 8.9, 7.1, 7.4, 16, 30.9).bb(P, cx - 8.9, cx - 8.6, Y0, 7.4, 16.9, 30.9).bb(P, cx + 8.6, cx + 8.9, Y0, 7.4, 16.9, 30.9);
      b.bb(P, cx - 8.9, cx + 8.9, Y0, 7.4, 30.6, 30.9).bb(P, cx - 8.9, cx + 8.9, 5.9, 7.4, 15.75, 16).bb(D, cx - 8.9, cx + 8.9, -1.6, Y0, 16.9, 30.9);
    }
  }
  // ---- observation deck (interior x 74..100, z -2..26, h 8; windows on -z and +x)
  b.bb(P, 73.1, 100.9, 8.6, 8.9, -2.9, 26.9).bb(P, 73.1, 100.9, Y0, 8.9, 26.6, 26.9);
  b.bb(P, 73.1, 73.4, Y0, 8.9, -2.9, 7.1).bb(P, 73.1, 73.4, Y0, 8.9, 16.9, 26.9).bb(P, 73.1, 73.4, 5.9, 8.9, 7.1, 16.9);
  b.bb(P, 73.1, 77, Y0, 8.9, -2.9, -2.6).bb(P, 97, 100.9, Y0, 8.9, -2.9, -2.6).bb(P, 77, 97, Y0, .8, -2.9, -2.6).bb(P, 77, 97, 7, 8.9, -2.9, -2.6);
  b.bb(P, 100.6, 100.9, Y0, 8.9, -2.9, 1).bb(P, 100.6, 100.9, Y0, 8.9, 23, 26.9).bb(P, 100.6, 100.9, Y0, .8, 1, 23).bb(P, 100.6, 100.9, 7, 8.9, 1, 23);
  b.bb(D, 73.1, 100.9, -1.6, Y0, -2.9, 26.9);
  b.bb(D, 76.6, 97.4, .3, .7, -3.25, -2.9).bb(D, 76.6, 97.4, 7.1, 7.5, -3.25, -2.9).bb(D, 100.9, 101.25, .3, .7, .6, 23.4).bb(D, 100.9, 101.25, 7.1, 7.5, .6, 23.4);
  // ---- keel: lower service hull with thrusters
  b.bb(D, -14, 92, -6.2, -1.6, 2, 22).bb(P, -10, 88, -7, -6.2, 5, 19);
  for (const x of [-8, 14, 36, 58, 80]) { b.bb(L.hull, x - .5, x + .5, -6.2, -1.6, .8, 23.2); }
  for (const [x, z] of [[-14.6, 6], [-14.6, 18], [92.6, 6], [92.6, 18]]) { b.cyl(L.hull, 1.5, 2.4, x, -3.9, z, { rz: Math.PI / 2, seg: 24, r2: 1.0 }); b.cyl(glow(0x7fb8ff, 1.6), .8, .1, x + (x < 0 ? -1.2 : 1.2), -3.9, z, { rz: Math.PI / 2, seg: 24 }); }
  for (const z of [8, 12, 16]) b.cyl(L.foil, .45, 100, 39, -4, z + .0, { rz: Math.PI / 2, seg: 14 });
  // ---- roof greebles
  const R = rng(91);
  const scatter = (x0, x1, z0, z1, y, n) => {
    for (let i = 0; i < n; i++) {
      const w = 1 + R() * 3.4, d = 1 + R() * 3.4, h = .18 + R() * .7, x = x0 + w / 2 + R() * (x1 - x0 - w), z = z0 + d / 2 + R() * (z1 - z0 - d), t = R();
      if (t < .14) { b.cyl(L.foil, .5 + R() * .5, 1.6 + R() * 2.4, x, y + .65, z, { rz: Math.PI / 2, ry: R() < .5 ? 0 : Math.PI / 2, seg: 16 }); }
      else if (t < .22) { b.cyl(D, .35, 1.2 + R() * 1.2, x, y + .6, z, { seg: 12 }); b.geo(L.steel, new THREE.SphereGeometry(.38, 14, 8), x, y + 1.3, z); }
      else b.box(t < .6 ? P : D, w, h, d, x, y + h / 2, z);
    }
  };
  scatter(-22, 22, -30, -1.5, 17.35, 34); scatter(-22, 22, 9.5, 30, 17.35, 22);
  scatter(25, 72, 8, 16, 5.9, 18);
  for (const k of Object.keys(BAYS)) { const B = BAYS[k]; scatter(B.cx - 8, B.cx + 8, B.front ? -6 : 17, B.front ? 7 : 30, 7.4, 12); }
  scatter(75, 99, -1, 25, 8.9, 26);
  // edge rails along the hangar roof
  for (const s of [-1, 1]) { b.box(D, .5, .5, 63, s * 23.4, 17.6, 0); b.box(D, 47, .5, .5, 0, 17.6, s * 31.4); }
  // lit ports along the hull sides
  const port = glow(0xffe1b0, 2.6);
  for (const y of [5.5, 9.5, 13.5]) for (let z = -27; z <= 27; z += 3) { if (R() < .68) b.box(port, .06, .55, 1.1, -23.83, y, z); if (R() < .6 && (z < 5 || z > 19 || y > 7)) b.box(port, .06, .55, 1.1, 23.83, y, z); }
  for (const y of [5.5, 9.5, 13.5]) for (let x = -20; x <= 20; x += 3) if (R() < .65) b.box(port, 1.1, .55, .06, x, y, 31.83);
  for (let x = 2; x <= 86; x += 3.5) if (R() < .7) b.box(port, 1.3, .5, .06, x, -3.6, 1.97);
  // ---- mid-scale structure: ribs, a service trench, tanks, engines, the hoop
  for (let z = -27; z <= 27.1; z += 9) { b.bb(D, -24.2, -23.8, Y0, 17.6, z - .35, z + .35); if (z < 5 || z > 19) b.bb(D, 23.8, 24.2, z > 19 ? Y0 : 7.6, 17.6, z - .35, z + .35); }
  for (let x = -18; x <= 18.1; x += 9) b.bb(D, x - .35, x + .35, Y0, 17.6, 31.8, 32.2);
  b.bb(D, -24.05, -23.8, 7.4, 8.6, -31.8, 31.8).bb(D, -23.8, 23.8, 7.4, 8.6, 31.8, 32.05);
  for (const y of [4.2, 11.6]) {
    b.cyl(P, 2.7, 38, -27.6, y, -1, { rx: Math.PI / 2, seg: 32 });
    for (const s2 of [-1, 1]) b.geo(P, new THREE.SphereGeometry(2.7, 32, 12, 0, TAU, 0, Math.PI / 2), -27.6, y, -1 + s2 * 19, { rx: s2 * Math.PI / 2, sy: .7 });
    for (const z of [-15, -6, 4, 13]) { b.cyl(L.foil, 2.76, 1.1, -27.6, y, z, { rx: Math.PI / 2, seg: 32 }); b.box(D, 2.4, .5, .5, -25.2, y, z + 1.6); }
  }
  for (const x of [-12, 0, 12]) {
    b.cyl(D, 3.4, 2.2, x, 8, 32.9, { rx: Math.PI / 2, seg: 32 }).cyl(L.hull, 4.3, 4.6, x, 8, 36.2, { rx: -Math.PI / 2, seg: 40, r2: 2.4, open: true });
    b.cyl(glow(0x7fb8ff, 2.2), 2.3, .1, x, 8, 34.6, { rx: Math.PI / 2, seg: 32 });
  }
  const ring = new THREE.TorusGeometry(33, 1.25, 14, 160), ruv = ring.attributes.uv; for (let i = 0; i < ruv.count; i++) ruv.setXY(i, ruv.getX(i) * 23, ruv.getY(i) * .87);
  b.geo(P, ring, 48, 4, 12, { ry: Math.PI / 2 });
  b.geo(glow(0xffe1b0, 2.2), new THREE.TorusGeometry(33, .09, 6, 160), 46.72, 4, 12, { ry: Math.PI / 2 });
  for (const a of [.62, 2.2, 3.76, 5.34]) { const cy = Math.sin(a), cz = Math.cos(a); const r0 = cy > 0 ? 4 : 11, len = 33 - r0, rm = r0 + len / 2; b.cyl(D, .55, len, 48, 4 + cy * rm, 12 + cz * rm, { rx: Math.PI / 2 - a, seg: 12 }); b.box(D, 2.6, 2.6, 2.6, 48, 4 + cy * 33, 12 + cz * 33, { rx: -a }); }
  // ---- solar wing on a mast above the hangar
  b.cyl(L.steel, .7, 12, 0, 23, 22, { seg: 16 }).cyl(L.hull, 1.1, 1.2, 0, 17.9, 22, { seg: 16 }).cyl(L.steel, .42, 112, 0, 28.4, 22, { rz: Math.PI / 2, seg: 14 });
  const tilt = Math.atan2(SUN.y, -SUN.z);
  for (const x of [-45, -24.5, 24.5, 45]) {
    b.box(L.solar, 18.5, 11, .14, x, 28.4, 22, { rx: tilt });
    b.box(L.steel, 18.9, .3, .3, x, 28.4, 22, { rx: tilt }).box(L.steel, .3, 11.3, .26, x - 9.3, 28.4, 22, { rx: tilt }).box(L.steel, .3, 11.3, .26, x + 9.3, 28.4, 22, { rx: tilt });
  }
  // radiators over the promenade
  for (const x of [30, 40, 54, 64]) { b.cyl(L.steel, .18, 5, x, 8.4, 12, { seg: 8 }); b.box(L.pWhite, .16, 5.5, 7.6, x, 11.6, 12); }
  // comms mast on the deck
  b.cyl(D, .5, 9, 92, 13.4, 20, { seg: 12, r2: .28 });
  const pr = []; for (let i = 0; i <= 16; i++) { const r = i / 16 * 3; pr.push(new THREE.Vector2(r, r * r * .11)); }
  const dishM = new THREE.MeshStandardMaterial({ color: 0xdfe2e6, roughness: .38, metalness: .35, side: THREE.DoubleSide });
  b.geo(dishM, new THREE.LatheGeometry(pr, 48), 92, 15.2, 18.6, { rx: -1.05, ry: .5 }).cyl(L.steel, .05, 2.6, 92.6, 16.2, 17.5, { rx: -1.05, ry: .5, seg: 6 });
  for (const dx of [-.9, .9]) b.cyl(L.steel, .04, 4.2, 92 + dx, 19.6, 20, { seg: 6 });
  b.finish();
  // ---- lettering
  const b2 = new Builder(G);
  const txt = (s, px, w, h, col) => paintDecal(w, h, c => { c.fillStyle = col; c.font = `700 ${px}px ${FONT_D}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, w / 2, h / 2 + px * .05); }, .46, px + 3);
  const dm = t => new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .55, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  mesh(G, new THREE.PlaneGeometry(18, 3), dm(txt('TP-01', 230, 1536, 256, '#15171a')), 0, 15.55, -31.82, { ry: Math.PI, cast: false });
  const rg = new THREE.PlaneGeometry(42, 7); rg.rotateX(-Math.PI / 2);
  const roofTx = canvasTex(2048, 341, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#ffe9c8'; c.font = `700 250px ${FONT_D}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('TILAK PATEL', w / 2, h / 2 + 12); });
  b2.box(D, 44, .5, 9, 0, 17.6, 4).finish();
  const rm = mesh(G, rg, screenMat(roofTx, 1.5, { side: THREE.FrontSide }), 0, 17.87, 4, { ry: Math.PI, cast: false }); rm.renderOrder = 3; ctx.noAO.push(rm);
  mesh(G, new THREE.PlaneGeometry(9, 1.5), dm(txt('MISSION LOG', 150, 1536, 256, '#15171a')), 87, 8.0, -2.92, { ry: Math.PI, cast: false });
  // ---- nav lights
  const red = new THREE.MeshBasicMaterial({ color: 0xff2010 }), grn = new THREE.MeshBasicMaterial({ color: 0x20ff50 }), wht = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const sp = new THREE.SphereGeometry(.34, 12, 8);
  mesh(G, sp, red, -56.2, 28.4, 22); mesh(G, sp, grn, 56.2, 28.4, 22); mesh(G, sp, wht, 92, 22, 20); mesh(G, sp, wht, 0, 29.4, 22); mesh(G, sp, red, -23.6, 17.9, -31.6); mesh(G, sp, grn, 100.7, 9.2, -2.7);
  Z.tick.push(t => { const k = 1.5 + Math.pow(Math.max(0, Math.sin(t * 2.2)), 8) * 16, s = (t * .8) % 1 < .06 ? 22 : .6; red.color.setRGB(k, .12 * k, .06 * k); grn.color.setRGB(.1 * k, k, .25 * k); wht.color.setScalar(s); });
}
