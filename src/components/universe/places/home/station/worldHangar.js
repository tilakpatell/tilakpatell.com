// The Projects station’s hangar: its shell and bay door, the catwalk, the
// control room, the crane, what stands on the deck, the floor paint, the
// signage, the force field and its lamps. Part of the owner’s reference
// station’s world.js, converted one for one onto the site’s kit.

import * as THREE from 'three';
import { createBuilder, mesh, glow, screenMat, TAU, canvasTex, paintDecal, FONT_D, FONT_M, seeded } from '../../../../../lib/three/built/kit';
import { SUN, floor, decal, sign } from './worldKit';

export function buildHangar(ctx) {
  const { L, zones } = ctx,
    Z = zones.hangar,
    b = createBuilder(Z.group),
    G = Z.group;
  floor(ctx, Z, L.deck, -22.9, 22.9, -37, 30.9);
  // shell
  b.bb(L.wall, -23, 23, 0, 16, 30, 31);
  b.bb(L.wall, -23, -22, 0, 16, -31, 31);
  b.bb(L.wall, 22, 23, 0, 16, -31, 8.5).bb(L.wall, 22, 23, 0, 16, 15.5, 31).bb(L.wall, 22, 23, 4.4, 16, 8.5, 15.5);
  b.bb(L.wall, -23, -16, 0, 16, -31, -30).bb(L.wall, 16, 23, 0, 16, -31, -30).bb(L.wall, -16, 16, 12, 16, -31, -30);
  b.bb(L.panelDark, -23.5, 23.5, 16, 17, -31.5, 31.5);
  // apron outside the field
  b.bb(L.hull, -23, 23, -1, -0.02, -37.2, -31);
  for (const s of [-1, 1]) b.bb(L.hull, s * 16.2 - 0.3, s * 16.2 + 0.3, 0, 0.5, -37, -31);
  for (let x = -15; x <= 15; x += 3) b.box(glow(0x9fd8ff, 5), 0.22, 0.06, 0.22, x, 0.04, -36.6);
  // bay door frame
  for (const s of [-1, 1]) {
    b.box(L.hull, 0.7, 12, 2.4, s * 15.65, 6, -30.5);
    b.box(L.hazard, 0.06, 11.2, 1.3, s * 15.28, 5.6, -30.6);
    b.box(L.hull, 3.6, 0.9, 2.4, s * 13.9, 10.35, -30.5, { rz: -s * 0.785 });
    b.box(glow(0xbfe8ff, 6), 0.09, 10.6, 0.09, s * 15.26, 5.4, -29.25);
    b.box(L.hull, 0.5, 0.5, 0.5, s * 15.1, 11.2, -29.1);
  }
  b.box(L.hull, 31.4, 0.9, 2.4, 0, 11.6, -30.5);
  b.box(L.hazard, 24, 0.06, 1.3, 0, 11.13, -30.6);
  b.box(glow(0xbfe8ff, 6), 24, 0.09, 0.09, 0, 11.1, -29.25);
  // ribs + roof structure
  const RIBS = [-25, -14, -3, 8, 19];
  for (const z of RIBS) {
    for (const s of [-1, 1]) {
      b.box(L.hull, 1.0, 16, 0.8, s * 21.5, 8, z);
      b.box(L.hull, 1.5, 0.3, 1.0, s * 21.3, 1.2, z);
      b.box(L.hull, 4.2, 0.45, 0.5, s * 19.6, 13.9, z, { rz: s * 0.72 });
      b.box(glow(0xffb454, 3), 0.05, 3.2, 0.1, s * 20.98, 3.4, z);
    }
    b.box(L.hull, 44, 1.0, 0.7, 0, 15.5, z).box(L.hull, 44, 0.22, 1.3, 0, 14.95, z);
  }
  for (const x of [-15, -5, 5, 15]) b.box(L.hull, 0.5, 0.6, 61, x, 15.7, 0);
  // ceiling light fixtures
  for (const z of [-19.5, -8.5, 2.5, 13.5, 24.5])
    for (const x of [-9, 9]) {
      b.box(L.hull, 2.5, 0.34, 5.2, x, 14.45, z);
      b.box(glow(0xfff0dc, 4.5), 2.05, 0.04, 4.7, x, 14.26, z);
      for (const dz of [-2, 2]) b.cyl(L.steel, 0.04, 0.55, x, 14.88, z + dz, { seg: 8 });
    }
  // west catwalk
  b.bb(L.grate, -22, -19.2, 6, 6.05, -28.5, 28.5);
  b.bb(L.hull, -19.4, -19.2, 5.78, 6.1, -28.5, 28.5);
  for (let z = -28.4; z <= 28.5; z += 2.84) b.box(L.steel, 0.07, 1.1, 0.07, -19.28, 6.62, z);
  for (const y of [6.6, 7.14]) b.box(L.steel, 0.06, 0.06, 57, -19.28, y, 0);
  for (const z of RIBS) {
    b.box(L.hull, 2.6, 0.26, 0.3, -20.5, 5.84, z);
    b.box(L.hull, 2.9, 0.2, 0.26, -20.7, 4.95, z, { rz: -0.62 });
  }
  // control room on the east wall
  b.bb(L.hullLight, 18.4, 22, 6, 10, -13.5, -3.5);
  b.bb(L.hull, 18.2, 22, 5.7, 6, -13.7, -3.3).bb(L.hull, 18.2, 22, 10, 10.3, -13.7, -3.3);
  for (const z of [-13.4, -10.9, -8.5, -6.1, -3.6]) b.box(L.hull, 0.12, 2.2, 0.16, 18.36, 8.2, z);
  const win = canvasTex(1024, 256, (c, w, h) => {
    const g2 = c.createLinearGradient(0, 0, 0, h);
    g2.addColorStop(0, '#f6b25e');
    g2.addColorStop(1, '#5a2c12');
    c.fillStyle = g2;
    c.fillRect(0, 0, w, h);
    const R = seeded(4);
    for (let i = 0; i < 9; i++) {
      const x = 30 + i * 112,
        y = 90 + R() * 30;
      c.fillStyle = '#081018';
      c.fillRect(x, y, 84, 120);
      c.fillStyle = ['#6fd6ff', '#ffb454', '#8cffb0'][i % 3];
      for (let k = 0; k < 9; k++) c.fillRect(x + 8, y + 10 + k * 11, 20 + R() * 50, 4);
    }
    c.fillStyle = 'rgba(20,10,4,.75)';
    for (const x of [210, 520, 800]) {
      c.beginPath();
      c.ellipse(x, 120, 26, 34, 0, 0, 7);
      c.fill();
      c.fillRect(x - 46, 150, 92, 110);
    }
  });
  const wm = mesh(G, new THREE.PlaneGeometry(9.8, 2.1), screenMat(win, 2.2, { transparent: false, side: THREE.FrontSide }), 18.38, 8.2, -8.5, { ry: -Math.PI / 2 });
  wm.material.depthWrite = true;
  for (const z of [-12, -5]) b.box(L.hull, 0.3, 6, 0.3, 19, 3, z, {});
  // pipes
  for (const [y, r, m] of [
    [11, 0.14, L.copper],
    [11.5, 0.2, L.steel],
    [12.05, 0.13, L.pRed],
  ]) {
    b.cyl(m, r, 60, -21.72, y, 0, { rx: Math.PI / 2, seg: 14 });
    b.cyl(m, r, 44, 0, y + 1.2, 29.72, { rz: Math.PI / 2, seg: 14 });
  }
  for (const [y, r, m] of [
    [12.6, 0.18, L.steel],
    [13.15, 0.12, L.copper],
  ])
    b.cyl(m, r, 60, 21.72, y, 0, { rx: Math.PI / 2, seg: 14 });
  for (const z of [-19.5, -8.5, 2.5, 13.5, 24.5]) {
    b.box(L.hull, 0.5, 1.5, 0.12, -21.7, 11.5, z);
    b.box(L.hull, 0.5, 1.0, 0.12, 21.7, 12.85, z);
  }
  // overhead crane
  for (const s of [-1, 1]) b.box(L.hull, 0.45, 0.55, 58, s * 13.4, 13.5, 0);
  b.box(L.pYellow, 27.4, 0.9, 1.1, 0, 13.65, -17).box(L.hazard, 1.2, 0.92, 1.12, -12.6, 13.65, -17).box(L.hazard, 1.2, 0.92, 1.12, 12.6, 13.65, -17);
  b.box(L.hull, 1.7, 0.7, 1.7, 6, 12.95, -17).cyl(L.steel, 0.035, 3.4, 6, 10.9, -17, { seg: 8 }).box(L.pYellow, 0.55, 0.7, 0.4, 6, 8.9, -17);
  b.geo(L.steel, new THREE.TorusGeometry(0.2, 0.05, 8, 16, Math.PI * 1.4), 6, 8.38, -17, { rz: -2.2 });
  // crates
  const crate = (m, w, h, d, x, y, z, ry = 0) => b.box(m, w, h, d, x, y + h / 2, z, { ry });
  crate(L.crateBlue, 2.4, 2.4, 2.4, -18.6, 0, 25.6, 0.04);
  crate(L.crateSand, 2.4, 2.4, 2.4, -15.9, 0, 26, -0.06);
  crate(L.crateOlive, 2.4, 2.4, 2.4, -17.4, 2.4, 25.8, 0.12);
  crate(L.crateGrey, 1.3, 1.3, 1.3, -13.6, 0, 24.3, 0.5);
  crate(L.crateOrange, 1.3, 1.3, 1.3, -18.9, 0, 22.4, 0.1);
  crate(L.crateBlue, 1.3, 1.3, 1.3, -18.8, 1.3, 22.5, -0.2);
  crate(L.crateSand, 1.3, 1.3, 1.3, -17.2, 0, 21.7, 0.3);
  crate(L.crateOlive, 2.4, 2.4, 2.4, 18.4, 0, -24.5, 0.03);
  crate(L.crateGrey, 2.4, 2.4, 2.4, 18.3, 0, -21.6, -0.05);
  crate(L.crateOrange, 2.4, 2.4, 2.4, 18.5, 2.4, -23.1, 0.1);
  crate(L.crateBlue, 1.3, 1.3, 1.3, 15.6, 0, -24.9, 0.4);
  crate(L.crateSand, 1.3, 1.3, 1.3, 15.9, 0, -22.2, -0.3);
  crate(L.crateGrey, 1.3, 1.3, 1.3, 19.2, 0, 26.4, 0.1);
  crate(L.crateOlive, 1.3, 1.3, 1.3, 17.6, 0, 26.7, -0.15);
  crate(L.crateOrange, 1.3, 1.3, 1.3, 18.5, 1.3, 26.5, 0.3);
  // barrels
  const R = seeded(21);
  for (const [x, z] of [
    [-18.5, -22],
    [-17.7, -22.4],
    [-18.2, -21.2],
    [-17.2, -21.5],
    [-16.5, -22.3],
    [-18.9, -20.4],
  ]) {
    const m = [L.pRed, L.pBlue, L.pWhite][Math.floor(R() * 3)];
    b.cyl(m, 0.31, 0.92, x, 0.46, z, { seg: 20, tile: 1 });
    for (const y of [0.25, 0.68]) b.cyl(m, 0.325, 0.04, x, y, z, { seg: 20 });
    b.cyl(L.steel, 0.28, 0.02, x, 0.93, z, { seg: 20 });
  }
  // fuel bowser + hose
  b.cyl(L.whiteGloss, 0.85, 3.3, 7.5, 1.55, -13, { rz: Math.PI / 2, seg: 32 });
  for (const s of [-1, 1]) {
    b.geo(L.whiteGloss, new THREE.SphereGeometry(0.85, 24, 12, 0, TAU, 0, Math.PI / 2), 7.5 + s * 1.65, 1.55, -13, { rz: (-s * Math.PI) / 2, sy: 0.5 });
    b.cyl(L.pOrange, 0.87, 0.12, 7.5 + s * 1.0, 1.55, -13, { rz: Math.PI / 2, seg: 32 });
  }
  b.box(L.hull, 3.9, 0.22, 1.5, 7.5, 0.55, -13);
  for (const sx of [-1.4, 1.4]) for (const sz of [-0.8, 0.8]) b.cyl(L.rubber, 0.34, 0.22, 7.5 + sx, 0.34, -13 + sz, { rx: Math.PI / 2, seg: 20 });
  b.box(L.pOrange, 0.5, 0.7, 0.6, 5.3, 1.1, -13);
  // (the reference ran it up to its own ship's belly on the pad; no ship stands there till yours lands, so it
  // lies on the deck beside the bowser, off the line a ship comes in on)
  const hose = new THREE.CatmullRomCurve3([
    new THREE.Vector3(5.1, 1.0, -13),
    new THREE.Vector3(4.6, 0.12, -12.4),
    new THREE.Vector3(4.9, 0.07, -11.0),
    new THREE.Vector3(6.1, 0.07, -10.4),
    new THREE.Vector3(7.3, 0.07, -10.9),
    new THREE.Vector3(7.6, 0.07, -11.6),
  ]);
  b.geo(L.rubber, new THREE.TubeGeometry(hose, 60, 0.055, 8), 0, 0, 0);
  // tool chest, cones, work lights
  b.box(L.redGloss, 1.5, 0.95, 0.62, 9.5, 0.62, 3.5, { ry: 0.5 });
  b.box(L.blackMetal, 1.52, 0.04, 0.64, 9.5, 1.11, 3.5, { ry: 0.5 });
  for (const y of [0.36, 0.62, 0.88]) b.box(L.steel, 1.1, 0.03, 0.02, 9.5 - 0.149, y, 3.5 + 0.273, { ry: 0.5 });
  for (const [x, z] of [
    [4.5, -14.5],
    [-11, -12.5],
    [-12.5, 0],
    [5.2, 2.6],
    [-3.5, 5.5],
  ]) {
    b.cyl(L.pOrange, 0.2, 0.55, x, 0.3, z, { r2: 0.04, seg: 16 });
    b.box(L.pOrange, 0.46, 0.04, 0.46, x, 0.02, z);
    b.cyl(L.pWhite, 0.145, 0.1, x, 0.36, z, { r2: 0.12, seg: 16 });
  }
  ctx.workLights = [];
  for (const [x, z, ry] of [
    [10.5, -2.5, -1.9],
    [-13, 5, 1.2],
  ]) {
    b.cyl(L.blackMetal, 0.03, 2.1, x, 1.05, z, { seg: 8 });
    for (let k = 0; k < 3; k++)
      b.cyl(L.blackMetal, 0.02, 1.0, x + Math.cos(k * 2.09) * 0.32, 0.42, z + Math.sin(k * 2.09) * 0.32, { seg: 6, rz: Math.cos(k * 2.09) * 0.7, rx: -Math.sin(k * 2.09) * 0.7 });
    b.box(L.pYellow, 0.62, 0.42, 0.14, x, 2.2, z, { ry });
    b.box(glow(0xffe2b8, 9), 0.54, 0.34, 0.02, x + Math.sin(ry) * 0.08, 2.2, z + Math.cos(ry) * 0.08, { ry });
    ctx.workLights.push([x + Math.sin(ry) * 0.5, 2.2, z + Math.cos(ry) * 0.5]);
  }
  // door beacons (animated)
  const beacons = [];
  for (const s of [-1, 1]) {
    const m = new THREE.MeshBasicMaterial({ color: 0xffa020 });
    beacons.push(m);
    mesh(G, new THREE.SphereGeometry(0.2, 16, 8, 0, TAU, 0, Math.PI / 2), m, s * 15.1, 11.45, -29.1);
  }
  Z.tick.push((t) => {
    const k = Math.pow(Math.max(0, Math.sin(t * 2.6)), 6);
    beacons[0].color.setRGB(1 + k * 14, 0.6 + k * 6, 0.1);
    beacons[1].color.copy(beacons[0].color);
  });
  // floor paint
  const yel = new THREE.MeshStandardMaterial({ color: 0xc9941a, roughness: 0.62, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  yel.userData.shared = true;
  const wht = yel.clone();
  wht.color.set(0xc4c7cb);
  wht.userData.shared = true;
  b.box(L.hazard, 30.4, 0.012, 1.4, 0, 0.007, -28.6, { cast: false });
  for (let z = -26.5; z < -15; z += 3.4) b.box(yel, 0.28, 0.01, 2, -3, 0.006, z, { cast: false });
  for (const s of [-1, 1]) b.box(wht, 0.16, 0.01, 54, s * 17.6, 0.006, -0.5, { cast: false });
  b.box(wht, 35.2, 0.01, 0.16, 0, 0.006, 26.5, { cast: false });
  const pad = paintDecal(
    1024,
    1024,
    (c) => {
      c.strokeStyle = '#d9a520';
      c.lineWidth = 22;
      c.beginPath();
      c.arc(512, 512, 478, 0, 7);
      c.stroke();
      c.lineWidth = 9;
      c.setLineDash([50, 34]);
      c.beginPath();
      c.arc(512, 512, 385, 0, 7);
      c.stroke();
      c.setLineDash([]);
      c.strokeStyle = '#cfd2d6';
      c.lineWidth = 12;
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        c.beginPath();
        c.moveTo(512 + Math.cos(a) * 250, 512 + Math.sin(a) * 250);
        c.lineTo(512 + Math.cos(a) * 385, 512 + Math.sin(a) * 385);
        c.stroke();
      }
      c.fillStyle = '#cfd2d6';
      c.font = `700 150px ${FONT_D}`;
      c.textAlign = 'center';
      c.fillText('01', 512, 950 - 20);
      c.font = `600 44px ${FONT_D}`;
      c.fillText('PAD', 512, 118);
    },
    0.5,
    3,
  );
  decal(Z, pad, 24, 24, -2, -3, 0.5);
  const mk = (txt, px, w, h, col = '#cfd2d6') =>
    paintDecal(
      w,
      h,
      (c) => {
        c.fillStyle = col;
        c.font = `700 ${px}px ${FONT_D}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(txt, w / 2, h / 2 + px * 0.04);
      },
      0.52,
      px,
    );
  decal(Z, mk('HANGAR BAY 01', 150, 1536, 200), 15, 1.95, -3, 12.2, Math.PI);
  decal(Z, mk('TP-01  ·  KEEP CLEAR OF FIELD', 96, 2048, 128, '#d9a520'), 22, 1.38, 0, -26.6);
  decal(Z, mk('PROJECT BAYS  ▶', 120, 1024, 160, '#d9a520'), 7.6, 1.2, 15.6, 12);
  // signage
  const board = canvasTex(2048, 820, (c, w, h) => {
    c.fillStyle = '#05090e';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(111,214,255,.25)';
    c.lineWidth = 2;
    for (let x = 0; x < w; x += 64) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, h);
      c.stroke();
    }
    for (let y = 0; y < h; y += 64) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }
    c.fillStyle = '#ffb454';
    c.fillRect(70, 70, 12, 200);
    c.fillStyle = '#ffb454';
    c.font = `500 38px ${FONT_M}`;
    c.fillText('ORBITAL STATION TP-01  /  HANGAR BAY 01', 110, 104);
    c.fillStyle = '#eef4fa';
    c.font = `700 170px ${FONT_D}`;
    c.fillText('TILAK PATEL', 104, 262);
    c.fillStyle = '#9fb3c6';
    c.font = `500 44px ${FONT_D}`;
    c.fillText('B.S. Computer Science  ·  Northeastern University  ·  May 2027', 110, 340);
    const rows = [
      ['BAY A', 'Game Boy emulator', 'C++ · SDL3 · CMake'],
      ['BAY B', 'Open source: github/awesome-copilot', 'Python · Copilot SDK'],
      ['BAY C', 'GPU checkpoint-restart research', 'C · MPI · NCCL · Linux'],
      ['BAY D', 'Devspace, HackBeanpot 1st place', 'Java · React · Spring Boot · CUDA'],
      ['DECK', 'Mission log: AWS · RTX · Bose · Pendar · SRC', '2025 to present'],
    ];
    rows.forEach((r, i) => {
      const y = 440 + i * 72;
      c.fillStyle = 'rgba(111,214,255,.1)';
      c.fillRect(104, y - 44, w - 208, 60);
      c.fillStyle = '#6fd6ff';
      c.font = `600 40px ${FONT_M}`;
      c.fillText(r[0], 124, y);
      c.fillStyle = '#eef4fa';
      c.font = `600 42px ${FONT_D}`;
      c.fillText(r[1], 300, y);
      c.fillStyle = '#9fb3c6';
      c.font = `400 34px ${FONT_M}`;
      c.textAlign = 'right';
      c.fillText(r[2], w - 124, y);
      c.textAlign = 'left';
    });
  });
  sign(ctx, Z, 15, 6, -4, 8.6, 29.9, Math.PI, board, 1.25);
  const pdoor = canvasTex(1024, 128, (c, w, h) => {
    c.fillStyle = '#06090d';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffb454';
    c.font = `600 70px ${FONT_D}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('PROMENADE  ·  PROJECT BAYS', w / 2, h / 2 + 4);
  });
  sign(ctx, Z, 6.4, 0.8, 21.94, 5.1, 12, -Math.PI / 2, pdoor, 2);
  const wallNo = paintDecal(
    512,
    512,
    (c) => {
      c.fillStyle = '#d7dadd';
      c.font = `700 400px ${FONT_D}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('01', 256, 276);
    },
    0.5,
    9,
  );
  for (const [x, ry, z] of [
    [-21.96, Math.PI / 2, -8.5],
    [21.96, -Math.PI / 2, 24],
  ]) {
    const m = new THREE.MeshStandardMaterial({ map: wallNo, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    mesh(G, new THREE.PlaneGeometry(4.6, 4.6), m, x, 3.4, z, { ry, cast: false });
  }
  b.finish();

  // force field
  const ff = new THREE.Mesh(
    new THREE.PlaneGeometry(30.6, 11.2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: /* glsl */ `
      uniform float uTime; varying vec2 vUv;
      float hexd( vec2 p ) { p = abs( p ); return max( dot( p, vec2( 0.5, 0.866 ) ), p.x ); }
      void main() {
        vec2 p = vUv * vec2( 30.6, 11.2 ) * 1.1, r = vec2( 1.0, 1.732 ), h = r * 0.5;
        vec2 a = mod( p, r ) - h, bb = mod( p - h, r ) - h; vec2 g = dot( a, a ) < dot( bb, bb ) ? a : bb;
        float edge = smoothstep( 0.44, 0.5, hexd( g ) );
        vec2 e = min( vUv, 1.0 - vUv ); float border = smoothstep( 0.04, 0.0, min( e.x * 2.7, e.y ) );
        float wave = 0.5 + 0.5 * sin( vUv.y * 26.0 - uTime * 1.3 + sin( vUv.x * 9.0 ) );
        float aa = edge * ( 0.004 + 0.012 * wave * wave ) + border * 0.35 + 0.004;
        gl_FragColor = vec4( vec3( 0.35, 0.75, 1.0 ) * aa * 1.6, 1.0 );
      }`,
    }),
  );
  ff.position.set(0, 5.55, -30.55);
  G.add(ff);
  ctx.noAO.push(ff);
  // dust in the sun shaft
  const N = 2600,
    pos = new Float32Array(N * 3),
    ph = new Float32Array(N),
    Rd = seeded(8);
  for (let i = 0; i < N; i++) {
    const t = Rd() * 46,
      x = (Rd() * 2 - 1) * 15 - SUN.x * t,
      y = Rd() * 11 - SUN.y * t,
      z = -30 - SUN.z * t;
    if (y < 0.1 || x > 21 || z > 29) {
      i--;
      continue;
    }
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
    ph[i] = Rd() * 6.28;
  }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  dg.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
  const dust = new THREE.Points(
    dg,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPx: { value: 1 } },
      vertexShader: /* glsl */ `attribute float ph; uniform float uTime; uniform float uPx; varying float vA;
      void main(){ vec3 p = position + vec3( sin( uTime * 0.11 + ph ), sin( uTime * 0.07 + ph * 1.7 ) * 0.6, cos( uTime * 0.09 + ph * 1.3 ) ) * 0.5;
        vec4 mv = modelViewMatrix * vec4( p, 1.0 ); gl_Position = projectionMatrix * mv; float d = -mv.z;
        gl_PointSize = uPx * ( 0.6 + fract( ph * 3.7 ) ) * 16.0 / d; vA = smoothstep( 2.0, 7.0, d ) * ( 0.25 + 0.75 * fract( ph * 5.3 ) ); }`,
      fragmentShader: 'varying float vA; void main(){ float d = length( gl_PointCoord - 0.5 ); gl_FragColor = vec4( vec3( 1.0, 0.92, 0.8 ) * smoothstep( 0.5, 0.0, d ) * vA * 0.16, 1.0 ); }',
    }),
  );
  dust.frustumCulled = false;
  G.add(dust);
  ctx.noAO.push(dust);
  ctx.dust = dust;
  ctx.noProbe.push(dust);
  Z.tick.push((t) => {
    ff.material.uniforms.uTime.value = t;
    dust.material.uniforms.uTime.value = t;
  });

  Z.rig = {
    spots: [
      { p: [9, 14.6, 9], t: [-2.5, 1.4, -4.5], c: 0xfff1de, i: 3400, a: 0.62, pen: 0.65, d: 46 },
      { p: [-13, 14.6, 4], t: [-4, 1, -5], c: 0xcfe2ff, i: 1700, a: 0.6, pen: 0.8, d: 46 },
      { p: [5, 14.6, 23], t: [2, 0, 19], c: 0xfff1de, i: 1500, a: 1.0, pen: 0.7, d: 40 },
      { p: [0, 14.6, -19], t: [0, 0, -21], c: 0xe6f0ff, i: 1300, a: 1.0, pen: 0.7, d: 40 },
    ],
    points: [
      { p: ctx.workLights[0], c: 0xffd9a8, i: 70, d: 16 },
      { p: ctx.workLights[1], c: 0xffd9a8, i: 70, d: 16 },
      { p: [17, 8.2, -8.5], c: 0xffb878, i: 60, d: 18 },
      { p: [0, 10.4, -28.4], c: 0x9fd8ff, i: 160, d: 30 },
    ],
  };
}
