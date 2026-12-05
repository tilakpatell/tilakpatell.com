// What stands in the mansion’s rooms (./mansioninside.js lays the rooms;
// ./granbyplan.js’s FURNITURE says where each piece stands, and what kind it
// is): the front doors stood open, the urli on the kolam, the brass lamps;
// the living hall’s sofas round their table, the television on its wall,
// the jhula, the puja corner; the dining table laid for the feast, the
// sideboard, the sweets; the kitchen’s counters, its island and its fridge.
//
// furnish({ kit, scene, m, low, box, rod, piece, put, swag, heap })
//   → the groups that swing (the jhula), for ./mansioninside.js to swing
//   (`m` its materials by name; the rest its helpers, as it says there)
// facing(box, face) → a piece’s own frame: { cx, cz, wide, deep, p(a, y, f),
//   s(sa, sy, sf), lying, yaw }

import * as THREE from 'three';
import { FURNITURE, LEVEL } from './granbyplan';
import { createKit, paint } from './herokit';
import { floorPlane, lamp } from './housekit';

const G = LEVEL.ground;
const C = LEVEL.ceiling;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const JASMINE = [0xfbf7ea];
const MARIGOLD = [0xff8a00, 0xffc21a, 0xff8a00, 0xf2ede2];

// a piece’s own frame, from the middle of its box: `a` across it, `f` toward where it faces
export function facing(box, face = '+z') {
  const [x0, x1, z0, z1] = box;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const onX = face[1] === 'x';
  const k = face[0] === '-' ? -1 : 1;
  return {
    cx,
    cz,
    wide: onX ? z1 - z0 : x1 - x0,
    deep: onX ? x1 - x0 : z1 - z0,
    p: (a, y, f) => (onX ? [cx + k * f, y, cz + a] : [cx + a, y, cz + k * f]),
    s: (sa, sy, sf) => (onX ? [sf, sy, sa] : [sa, sy, sf]),
    lying: onX ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2], // (a cylinder lying across it)
    yaw: onX ? (k * Math.PI) / 2 : k > 0 ? 0 : Math.PI,
  };
}

// the television’s picture: the cricket, the last overs of a chase
function screenTexture() {
  return paint(512, 288, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#07122c');
    sky.addColorStop(0.45, '#16305c');
    sky.addColorStop(1, '#0c2414');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = ['#d8d0c0', '#2a5fd8', '#f2c230', '#e04a3a', '#ffffff'][i % 5];
      g.fillRect((i * 97) % w, 70 + ((i * 53) % 60), 2, 2);
    }
    for (const x of [40, w - 40]) {
      const glow = g.createRadialGradient(x, 30, 2, x, 30, 60);
      glow.addColorStop(0, 'rgba(255,255,240,1)');
      glow.addColorStop(1, 'rgba(255,255,240,0)');
      g.fillStyle = glow;
      g.fillRect(x - 60, 0, 120, 100);
    }
    g.fillStyle = '#2f8a3a';
    g.beginPath();
    g.ellipse(w / 2, h * 0.86, w * 0.72, h * 0.4, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.06)';
    for (let x = -w; x < w * 2; x += 56) {
      g.beginPath();
      g.moveTo(x, h);
      g.lineTo(x + 28, h);
      g.lineTo(w / 2 + (x - w / 2) * 0.35 + 10, h * 0.5);
      g.lineTo(w / 2 + (x - w / 2) * 0.35, h * 0.5);
      g.fill();
    }
    g.fillStyle = '#d6c08a';
    g.beginPath();
    g.moveTo(w / 2 - 12, h * 0.52);
    g.lineTo(w / 2 + 12, h * 0.52);
    g.lineTo(w / 2 + 34, h - 34);
    g.lineTo(w / 2 - 34, h - 34);
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.78)';
    g.fillRect(0, h - 34, w, 34);
    g.fillStyle = '#1d5fd8';
    g.fillRect(0, h - 34, 84, 34);
    g.fillStyle = '#ffffff';
    g.font = 'bold 20px sans-serif';
    g.textBaseline = 'middle';
    g.fillText('IND', 18, h - 17);
    g.fillText('287/4', 100, h - 17);
    g.font = '16px sans-serif';
    g.fillText('48.2 ov', 172, h - 17);
    g.fillStyle = '#ffd24a';
    g.fillText('NEED 12 OFF 10', 300, h - 17);
    g.fillStyle = '#d81e2c';
    g.fillRect(14, 12, 52, 22);
    g.fillStyle = '#ffffff';
    g.font = 'bold 14px sans-serif';
    g.fillText('LIVE', 22, 24);
  });
}

// a banana leaf as it’s laid for a meal: long, its tip rounded, a metre a unit
function leafShape() {
  const s = new THREE.Shape();
  s.moveTo(-0.5, -0.5);
  s.lineTo(0.3, -0.5);
  s.quadraticCurveTo(0.5, -0.5, 0.5, 0);
  s.quadraticCurveTo(0.5, 0.5, 0.3, 0.5);
  s.lineTo(-0.5, 0.5);
  s.closePath();
  return new THREE.ShapeGeometry(s, 6).rotateX(-Math.PI / 2);
}

export function furnish({ kit, scene, m, low, box, rod, piece, put, swag, heap }) {
  const { brass, copper, dark, gilt, granite, kolam, leafMat, mango, maroon, marble, pink, silk, steel, stone, teak, velvet, water, white } = m;
  const stud = kit.keep(new THREE.SphereGeometry(0.5, 8, 5));
  const diya = kit.glow('diya', 0xffa030, 1.5); // (a flame small enough not to swamp what it lights)
  const leafGeo = kit.keep(leafShape());
  const swings = [];

  // the doors, open: teak, panelled both sides, studded in brass
  const doorLeaf = (f) => {
    const [x0, x1, z0, z1] = f.box;
    const x = (x0 + x1) / 2;
    box(teak, f.box, G + 0.02, f.y1);
    for (const side of [-1, 1]) {
      const fx = x + side * ((x1 - x0) / 2 + 0.012);
      for (let row = 0; row < 3; row++) {
        const y0 = G + 0.25 + row * 1.08;
        kit.add('box', dark, { p: [fx, y0 + 0.45, (z0 + z1) / 2], s: [0.025, 0.9, z1 - z0 - 0.4] });
        if (low) continue;
        for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) kit.addGeo(stud, brass, { p: [fx + side * 0.012, y0 + 0.12 + j * 0.33, z0 + 0.35 + i * ((z1 - z0 - 0.7) / 3)], s: 0.06 });
      }
      kit.add('ring', brass, { p: [fx + side * 0.03, G + 1.9, z0 + 0.25], r: [0, Math.PI / 2, 0], s: 0.22 });
    }
  };

  // the urli on the kolam: a stone foot, a brass bowl of water, petals and diyas floating
  const urli = ([x, z, r]) => {
    kit.add('cyl', stone, { p: [x, G + 0.16, z], s: [r * 1.2, 0.32, r * 1.2] });
    kit.add('half', brass, { p: [x, G + 0.58, z], r: [Math.PI, 0, 0], s: [r * 2, 0.55, r * 2] });
    kit.addGeo(kit.keep(new THREE.TorusGeometry(r, 0.035, 6, 40)), brass, { p: [x, G + 0.58, z], r: [Math.PI / 2, 0, 0] });
    kit.add('cyl', water, { p: [x, G + 0.55, z], s: [r * 1.9, 0.02, r * 1.9] });
    for (let i = 0; i < (low ? 24 : 70); i++) {
      const a = i * 2.399;
      const d = Math.sqrt((i + 0.5) / (low ? 24 : 70)) * r * 0.85;
      put('small', V(x + Math.cos(a) * d, G + 0.565, z + Math.sin(a) * d), [0xff8a00, 0xd81e3a, 0xffc21a, 0xf6f0e4, 0xe0457a][i % 5]);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const [dx, dz] = [x + Math.cos(a) * r * 0.55, z + Math.sin(a) * r * 0.55];
      kit.add('cyl', copper, { p: [dx, G + 0.58, dz], s: [0.12, 0.04, 0.12] });
      kit.add('cone', diya, { p: [dx, G + 0.64, dz], s: [0.035, 0.08, 0.035] });
    }
    for (let i = 0; i < 8; i++) put('big', V(x + Math.cos(i * 0.785) * 0.12, G + 0.6, z + Math.sin(i * 0.785) * 0.12), 0xf08ab0);
  };

  // the sofas: velvet, a gilt edge along the backs, silk cushions leant on them
  const sofa = (f) => {
    const fr = facing(f.box, f.face);
    const P = piece(fr);
    const { wide: W, deep: D } = fr;
    P('box', velvet, [0, G + 0.26, 0], [W, 0.32, D]);
    P('box', velvet, [0, G + 0.72, -D / 2 + 0.14], [W, 0.62, 0.28]);
    P('box', gilt, [0, G + 1.04, -D / 2 + 0.14], [W, 0.03, 0.3]);
    for (const s of [-1, 1]) P('box', velvet, [s * (W / 2 - 0.12), G + 0.58, 0], [0.24, 0.32, D]);
    const n = Math.max(2, Math.round((W - 0.5) / 1.1));
    const cw = (W - 0.5) / n;
    for (let i = 0; i < n; i++) P('box', velvet, [-W / 2 + 0.25 + cw * (i + 0.5), G + 0.5, 0.1], [cw - 0.03, 0.14, D - 0.36]);
    for (const s of [-1, 1]) for (const t of [-1, 1]) P('cyl', brass, [s * (W / 2 - 0.1), G + 0.05, t * (D / 2 - 0.1)], [0.07, 0.1, 0.07]);
    for (let i = 0; i <= n; i++) P('box', i % 2 ? pink : silk, [-W / 2 + 0.5 + ((W - 1) * i) / n, G + 0.8, -D / 2 + 0.34], [0.44, 0.42, 0.12]);
  };

  // a coffee table: teak, a marble top, brass legs, fruit on a brass plate
  const table = (f) => {
    const [x0, x1, z0, z1] = f.box;
    const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
    box(teak, f.box, f.y1 - 0.05, f.y1);
    box(marble, [x0 + 0.12, x1 - 0.12, z0 + 0.12, z1 - 0.12], f.y1, f.y1 + 0.006);
    box(teak, [x0 + 0.1, x1 - 0.1, z0 + 0.1, z1 - 0.1], G + 0.1, G + 0.13);
    for (const [px, pz] of [
      [x0 + 0.08, z0 + 0.08],
      [x1 - 0.08, z0 + 0.08],
      [x0 + 0.08, z1 - 0.08],
      [x1 - 0.08, z1 - 0.08],
    ])
      kit.add('cyl', brass, { p: [px, (G + f.y1 - 0.05) / 2, pz], s: [0.06, f.y1 - 0.05 - G, 0.06] });
    kit.add('cyl', brass, { p: [x, f.y1 + 0.02, z], s: [0.6, 0.02, 0.6] });
    heap('big', x, f.y1 + 0.1, z, 0.2, [0xff9a1a, 0xc41e2a, 0xf2d23a, 0x7fbf3a], 2);
  };

  // the television on its wall of teak and gilt, over a low cabinet
  const tv = (f) => {
    const [x0, x1, z0, z1] = f.box;
    const wall = x0;
    box(teak, [wall, wall + 0.04, -44.1, -37.9], G, G + 3.7);
    for (let z = -43.9; z < -37.9; z += 1.24) box(gilt, [wall + 0.04, wall + 0.06, z, z + 0.04], G, G + 3.7);
    box(teak, f.box, G, f.y1 - 0.03);
    box(gilt, f.box, f.y1 - 0.03, f.y1);
    for (let i = 0; i < 3; i++) box(brass, [x1, x1 + 0.02, z0 + 0.5 + i * 1.5, z0 + 0.8 + i * 1.5], G + 0.3, G + 0.34);
    box(dark, [wall + 0.07, wall + 0.13, -42.85, -39.15], G + 1.02, G + 3.08);
    const screen = kit.mat('tvScreen', new THREE.MeshBasicMaterial({ map: kit.keep(screenTexture()), toneMapped: false }));
    kit.addGeo(new THREE.PlaneGeometry(3.56, 1.96), screen, { p: [wall + 0.135, G + 2.05, (z0 + z1) / 2], r: [0, Math.PI / 2, 0] });
    // (the speakers either side, a brass vase on each)
    for (const z of [z0 - 0.5, z1 + 0.5]) {
      box(dark, [x0 + 0.05, x0 + 0.35, z - 0.15, z + 0.15], G, G + 1.1);
      kit.add('cyl', brass, { p: [x0 + 0.2, G + 1.22, z], s: [0.18, 0.24, 0.18] });
    }
  };

  // the jhula: a teak plank on four brass chains from the ceiling, a silk
  // mattress and bolsters on it, swinging (its own group, so it can)
  const jhula = (f) => {
    const fr = facing(f.box, f.face);
    const { wide: W, deep: D } = fr;
    const g = new THREE.Group();
    g.position.set(fr.cx, C, fr.cz);
    g.rotation.order = 'YXZ';
    g.rotation.y = fr.yaw;
    const sub = createKit();
    kit.keep({ dispose: () => sub.dispose() });
    const drop = C - (G + 0.55);
    sub.add('box', teak, { p: [0, -drop, 0], s: [W - 0.2, 0.09, D - 0.3] });
    for (const s of [-1, 1]) sub.add('box', brass, { p: [0, -drop + 0.05, s * (D / 2 - 0.15)], s: [W - 0.2, 0.025, 0.03] });
    sub.add('box', silk, { p: [0, -drop + 0.09, 0], s: [W - 0.6, 0.08, D - 0.45] });
    for (const s of [-1, 1]) sub.add('cyl', pink, { p: [s * (W / 2 - 0.4), -drop + 0.22, 0], r: [Math.PI / 2, 0, 0], s: [0.26, D - 0.5, 0.26] });
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const [cx, cz] = [sx * (W / 2 - 0.2), sz * (D / 2 - 0.22)];
        rod(brass, V(cx, -drop, cz), V(cx, 0, cz), 0.015, sub);
        kit.add('ring', brass, { p: [fr.cx + Math.cos(fr.yaw) * cx + Math.sin(fr.yaw) * cz, C - 0.06, fr.cz - Math.sin(fr.yaw) * cx + Math.cos(fr.yaw) * cz], s: 0.14 });
      }
    sub.build(g);
    scene.add(g);
    swings.push(g);
  };

  // the puja corner: a teak mandir with a gilt back, a kalash with mango leaves
  // and a coconut, little lamps lit, a bell, marigolds and jasmine across it
  const puja = (f) => {
    const fr = facing(f.box, f.face);
    const P = piece(fr);
    const { wide: W, deep: D } = fr;
    P('box', teak, [0, G + 0.45, 0], [W, 0.9, D]);
    // a red cloth over the top, a gilt band along its front (a whole gilt top mirrors the room’s lights)
    P('box', maroon, [0, G + 0.912, 0.02], [W + 0.02, 0.024, D + 0.04]);
    P('box', gilt, [0, G + 0.885, D / 2 + 0.045], [W + 0.04, 0.05, 0.012]);
    for (let i = -1; i <= 1; i++) P('box', brass, [(i * W) / 3, G + 0.62, D / 2 + 0.01], [0.2, 0.03, 0.02]);
    P('box', teak, [0, G + 1.62, -D / 2 + 0.03], [W, 1.44, 0.06]);
    P('box', gilt, [0, G + 1.6, -D / 2 + 0.07], [W - 0.3, 1.2, 0.02]);
    for (const s of [-1, 1]) {
      P('cyl', teak, [s * (W / 2 - 0.12), G + 1.62, D / 2 - 0.12], [0.13, 1.4, 0.13]);
      P('box', gilt, [s * (W / 2 - 0.12), G + 2.28, D / 2 - 0.12], [0.2, 0.08, 0.2]);
      P('box', teak, [s * (W / 2 - 0.03), G + 1.62, -0.1], [0.04, 1.4, D - 0.25]);
    }
    for (const [y, sw, sd, m] of [
      [2.38, W + 0.12, D + 0.1, teak],
      [2.48, W - 0.15, D - 0.1, gilt],
      [2.58, W - 0.6, D - 0.3, teak],
    ])
      P('box', m, [0, G + y, 0], [sw, 0.1, sd]);
    P('half', gilt, [0, G + 2.63, 0], [0.7, 0.55, 0.5]);
    P('sphere', brass, [0, G + 2.98, 0], [0.13, 0.13, 0.13]);
    P('cone', brass, [0, G + 3.12, 0], [0.08, 0.22, 0.08]);
    P('sphere', brass, [0, G + 1.1, -0.08], [0.32, 0.3, 0.32]);
    P('cyl', brass, [0, G + 1.27, -0.08], [0.14, 0.08, 0.14]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      kit.add('cone', mango, { p: fr.p(Math.cos(a) * 0.1, G + 1.36, -0.08 + Math.sin(a) * 0.1), r: [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9], s: [0.07, 0.24, 0.02] });
    }
    P('sphere', teak, [0, G + 1.42, -0.08], [0.17, 0.2, 0.17]);
    for (const s of [-1, 1]) {
      const [x, , z] = fr.p(s * 0.62, 0, -0.05);
      lamp(kit, x, z, 0.3, G + 0.93);
    }
    for (const a of [-0.4, 0, 0.4]) {
      P('cyl', copper, [a, G + 0.95, D / 2 - 0.14], [0.09, 0.035, 0.09]);
      P('cone', diya, [a, G + 1.0, D / 2 - 0.14], [0.03, 0.07, 0.03]);
    }
    P('cone', brass, [W / 2 - 0.4, G + 2.0, D / 2 - 0.22], [0.12, 0.16, 0.12]);
    rod(brass, V(...fr.p(W / 2 - 0.4, G + 2.08, D / 2 - 0.22)), V(...fr.p(W / 2 - 0.4, G + 2.33, D / 2 - 0.22)), 0.01);
    const top = (s) => V(...fr.p(s * (W / 2 - 0.12), G + 2.25, D / 2 - 0.05));
    swag(top(-1), top(1), 0.4, MARIGOLD, 'small', 0.06);
    swag(top(-1).add(V(0, -0.05, 0)), top(1).add(V(0, -0.05, 0)), 0.55, JASMINE, 'small', 0.06);
    for (const s of [-1, 1]) swag(top(s), top(s).add(V(0, -1.2, 0)), 0.02, MARIGOLD, 'small', 0.06);
    for (let i = 0; i < 14; i++) put('small', V(...fr.p(-0.9 + i * 0.14, G + 0.95, D / 2 - 0.3 - (i % 2) * 0.06)), [0xff8a00, 0xd81e3a, 0xf6f0e4][i % 3]);
    kit.addGeo(floorPlane(1.2, 1.2, 1.2), kolam, { p: fr.p(0, G + 0.013, D / 2 + 0.75) });
  };

  // the dining table, laid for twelve on banana leaves: rice, the curries in
  // a row along each leaf’s top, a vada, a papad, a laddoo, a steel tumbler
  const dining = (f) => {
    const [x0, x1, z0, z1] = f.box;
    const zc = (z0 + z1) / 2;
    const [tx0, tx1, tz0, tz1] = [x0 + 0.6, x1 - 0.6, zc - 0.55, zc + 0.55];
    box(teak, [tx0, tx1, tz0, tz1], G + 0.72, G + 0.78);
    box(gilt, [tx0, tx1, tz0 - 0.01, tz0 + 0.01], G + 0.72, G + 0.76);
    box(gilt, [tx0, tx1, tz1 - 0.01, tz1 + 0.01], G + 0.72, G + 0.76);
    box(silk, [tx0 + 0.2, tx1 - 0.2, zc - 0.14, zc + 0.14], G + 0.78, G + 0.785);
    for (let x = tx0 + 0.25; x < tx1; x += (tx1 - tx0 - 0.5) / 3) for (const z of [tz0 + 0.2, tz1 - 0.2]) kit.add('cyl', teak, { p: [x, G + 0.36, z], s: [0.1, 0.72, 0.1] });
    for (const x of [tx0 + 2.6, tx1 - 2.6]) lamp(kit, x, zc, 0.24, G + 0.785);
    for (let i = 0; i < 6; i++) {
      const x = tx0 + 0.7 + i * 1.2;
      for (const side of [-1, 1]) {
        const lz = zc + side * 0.3; // (the leaf’s middle; its tip to the diner’s left)
        kit.addGeo(leafGeo, leafMat, { p: [x, G + 0.79, lz], r: [0, side > 0 ? 0 : Math.PI, 0], s: [0.66, 1, 0.36] });
        kit.add('half', white, { p: [x + side * 0.05, G + 0.79, lz + side * 0.03], s: [0.16, 0.12, 0.14] });
        for (let k = 0; k < 7; k++) put('small', V(x - side * (0.24 - k * 0.07), G + 0.805, lz - side * 0.11), [0xe8b23a, 0xc2561c, 0x5a9a2a, 0xd81e1e, 0xf0dcb0, 0x8a4a1a, 0xf6efe0][k]);
        put('small', V(x - side * 0.2, G + 0.81, lz + side * 0.06), 0xf59a1e);
        kit.add('ring', copper, { p: [x + side * 0.2, G + 0.8, lz + side * 0.05], r: [Math.PI / 2, 0, 0], s: [0.09, 0.09, 0.2] });
        kit.add('cyl', white, { p: [x - side * 0.08, G + 0.795, lz + side * 0.09], s: [0.16, 0.006, 0.16] });
        kit.add('cyl', steel, { p: [x + side * 0.3, G + 0.84, lz - side * 0.12], s: [0.07, 0.11, 0.07] });
        // (and the chair: teak, a maroon seat, a carved back with a gilt crest)
        const cz = side > 0 ? z1 - 0.25 : z0 + 0.25;
        box(maroon, [x - 0.24, x + 0.24, cz - 0.23, cz + 0.23], G + 0.42, G + 0.48);
        for (const [dx, dz] of [
          [-0.2, -0.19],
          [0.2, -0.19],
          [-0.2, 0.19],
          [0.2, 0.19],
        ])
          kit.add('box', teak, { p: [x + dx, G + 0.21, cz + dz], s: [0.05, 0.42, 0.05] });
        box(teak, [x - 0.24, x + 0.24, cz + side * 0.21 - 0.025, cz + side * 0.21 + 0.025], G + 0.48, G + 1.12);
        if (!low) kit.add('half', gilt, { p: [x, G + 1.12, cz + side * 0.21], s: [0.24, 0.16, 0.05] });
      }
    }
    for (const [x, s] of [
      [x0 + 0.25, -1],
      [x1 - 0.25, 1],
    ]) {
      box(maroon, [x - 0.23, x + 0.23, zc - 0.24, zc + 0.24], G + 0.42, G + 0.48);
      box(teak, [x + s * 0.21 - 0.025, x + s * 0.21 + 0.025, zc - 0.24, zc + 0.24], G + 0.48, G + 1.2);
      for (const dz of [-0.19, 0.19]) for (const dx of [-0.19, 0.19]) kit.add('box', teak, { p: [x + dx, G + 0.21, zc + dz], s: [0.05, 0.42, 0.05] });
    }
    // three brass pendants over it
    for (let k = 0; k < 3; k++) {
      const x = tx0 + 1.4 + k * ((tx1 - tx0 - 2.8) / 2);
      rod(brass, V(x, C, zc), V(x, 3.68, zc), 0.012);
      kit.add('half', brass, { p: [x, 3.45, zc], s: [0.55, 0.5, 0.55] });
      put('bulbs', V(x, 3.47, zc), 0xffd9a0);
    }
  };

  // a sideboard: drawers with brass pulls, a marble top, an urli of flowers on it
  const sideboard = (f) => {
    const fr = facing(f.box, f.face);
    const P = piece(fr);
    const { wide: W, deep: D } = fr;
    P('box', teak, [0, G + 0.45, 0], [W, 0.9, D]);
    P('box', marble, [0, G + 0.92, 0], [W + 0.04, 0.04, D + 0.04]);
    for (let i = 0; i < 4; i++) {
      const a = -W / 2 + W / 8 + (i * W) / 4;
      P('box', dark, [a, G + 0.45, D / 2 + 0.005], [W / 4 - 0.12, 0.7, 0.01]);
      P('sphere', brass, [a, G + 0.62, D / 2 + 0.03], [0.05, 0.05, 0.05]);
    }
    P('half', brass, [0, G + 1.18, 0], [0.8, 0.45, 0.8], [Math.PI, 0, 0]);
    const [x, , z] = fr.p(0, 0, 0);
    heap('big', x, G + 1.2, z, 0.28, [0xff8a00, 0xffc21a, 0xd81e3a, 0xf6f0e4], 3);
    for (const s of [-1, 1]) {
      P('sphere', brass, [s * 1.6, G + 1.12, 0], [0.32, 0.36, 0.32]);
      P('cyl', brass, [s * 1.6, G + 1.36, 0], [0.12, 0.14, 0.12]);
    }
  };

  // the sweets: a table in silk, brass stands of laddoos and jalebis, katli in silver leaf
  const sweets = (f) => {
    const fr = facing(f.box, f.face);
    const P = piece(fr);
    const { wide: W, deep: D } = fr;
    P('box', maroon, [0, G + 0.42, 0], [W, 0.84, D]);
    P('box', silk, [0, G + 0.86, 0], [W + 0.04, 0.04, D + 0.04]);
    P('box', gilt, [0, G + 0.8, D / 2 + 0.025], [W, 0.06, 0.02]);
    for (const [a, hexes] of [
      [-0.62, [0xf59a1e, 0xf08a10]],
      [0.62, [0xff8c1a, 0xffa53a, 0xe8781a]],
    ]) {
      P('cyl', brass, [a, G + 0.9, 0], [0.5, 0.02, 0.5]);
      P('cyl', brass, [a, G + 1.06, 0], [0.04, 0.3, 0.04]);
      P('cyl', brass, [a, G + 1.21, 0], [0.32, 0.02, 0.32]);
      const [x, , z] = fr.p(a, 0, 0);
      heap('small', x, G + 0.95, z, 0.2, hexes, 3);
      heap('small', x, G + 1.25, z, 0.1, hexes, 3);
    }
    P('cyl', brass, [0, G + 0.9, 0.05], [0.52, 0.03, 0.52]);
    for (let i = 0; i < 12; i++) P('box', i % 3 ? steel : silk, [-0.15 + (i % 4) * 0.1, G + 0.93, -0.08 + Math.floor(i / 4) * 0.1], [0.07, 0.018, 0.07], [0, Math.PI / 4, 0]);
  };

  // the kitchen: cabinets, a granite top, a tiled splash, and on it what a
  // wedding’s kitchen has on: the biryani in a copper handi, the sambar, a
  // pressure cooker, a mixie, the tiffin carrier, the spice box
  const counter = (f, splash = true) => {
    const fr = facing(f.box, f.face);
    const P = piece(fr);
    const { wide: W, deep: D } = fr;
    P('box', white, [0, G + 0.44, 0], [W, 0.8, D]);
    P('box', teak, [0, G + 0.05, 0.02], [W, 0.1, D - 0.04]);
    for (let a = -W / 2 + 0.6; a < W / 2 - 0.1; a += 0.6) P('box', teak, [a, G + 0.46, D / 2 + 0.005], [0.02, 0.66, 0.01]);
    P('box', granite, [0, G + 0.87, 0.02], [W, 0.05, D + 0.04]);
    if (splash) P('box', stone, [0, G + 1.25, -D / 2 + 0.01], [W, 0.7, 0.02]);
    return { fr, P, W, D };
  };
  const kitchen = (f) => {
    const { fr, P, W } = counter(f);
    const top = G + 0.9;
    if (fr.wide > 5) {
      // the stove, the biryani on it, the cooker beside it, the sink under the window, the mixie
      P('box', dark, [-3.6, top + 0.02, 0], [0.86, 0.04, 0.5]);
      for (const [a, f2] of [
        [-3.82, -0.12],
        [-3.38, -0.12],
        [-3.82, 0.12],
        [-3.38, 0.12],
      ]) {
        P('ring', brass, [a, top + 0.045, f2], [0.16, 0.16, 0.16], [Math.PI / 2, 0, 0]);
        if (f2 > 0) P('cone', kit.glow('gasFlame', 0x3a7aff, 2.5), [a, top + 0.07, f2], [0.13, 0.04, 0.13]);
      }
      P('sphere', copper, [-3.6, top + 0.27, 0.05], [0.6, 0.46, 0.6]);
      P('half', copper, [-3.6, top + 0.44, 0.05], [0.5, 0.14, 0.5]);
      P('sphere', brass, [-3.6, top + 0.53, 0.05], [0.06, 0.06, 0.06]);
      P('cyl', steel, [-2.7, top + 0.15, 0], [0.26, 0.3, 0.26]);
      P('box', dark, [-2.7, top + 0.32, 0.18], [0.04, 0.04, 0.3]);
      P('box', steel, [1.5, top + 0.005, 0.02], [0.9, 0.01, 0.5]);
      P('box', dark, [1.5, top + 0.011, 0.02], [0.78, 0.005, 0.4]);
      rod(steel, V(...fr.p(1.5, top, -0.2)), V(...fr.p(1.5, top + 0.35, -0.2)), 0.018);
      rod(steel, V(...fr.p(1.5, top + 0.35, -0.2)), V(...fr.p(1.5, top + 0.33, 0.0)), 0.014);
      P('box', white, [4.4, top + 0.12, 0], [0.24, 0.24, 0.3]);
      P('cyl', steel, [4.4, top + 0.33, 0], [0.16, 0.2, 0.16]);
      P('cyl', steel, [5.5, top + 0.06, 0], [0.32, 0.12, 0.32]);
      for (let k = 0; k < 3; k++) P('cyl', steel, [-5.4, top + 0.07 + k * 0.13, 0], [0.18, 0.12, 0.18]);
      rod(steel, V(...fr.p(-5.49, top, 0)), V(...fr.p(-5.49, top + 0.5, 0)), 0.008);
      rod(steel, V(...fr.p(-5.31, top, 0)), V(...fr.p(-5.31, top + 0.5, 0)), 0.008);
      // (the wall cupboards, between the windows)
      for (const [a0, a1] of [
        [-W / 2 + 0.1, -3.9],
        [-1.1, 0.1],
        [2.9, 4.1],
      ]) {
        P('box', white, [(a0 + a1) / 2, G + 2.25, -fr.deep / 2 + 0.18], [a1 - a0, 0.9, 0.35]);
        P('box', teak, [(a0 + a1) / 2, G + 1.79, -fr.deep / 2 + 0.18], [a1 - a0, 0.03, 0.36]);
      }
    } else {
      // the spice box, its seven cups, the rice tins, coconuts
      P('cyl', steel, [-1.2, top + 0.05, 0], [0.36, 0.1, 0.36]);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        put('small', V(...fr.p(-1.2 + Math.cos(a) * 0.11, top + 0.1, Math.sin(a) * 0.11)), [0xd8a020, 0xb02a10, 0x3a2a1a, 0xe8d8a0, 0x6a8a2a, 0xc86a1a, 0xf2e8c8][i]);
      }
      for (let i = 0; i < 3; i++) P('cyl', steel, [0.2 + i * 0.32, top + 0.16 - i * 0.03, 0], [0.26, 0.32 - i * 0.06, 0.26]);
      for (let i = 0; i < 3; i++) P('sphere', teak, [1.4 + i * 0.2, top + 0.08, (i % 2) * 0.12], [0.16, 0.15, 0.16]);
    }
  };
  const island = (f) => {
    const { fr, P } = counter({ ...f, face: '+z' }, false);
    const top = G + 0.9;
    P('cyl', steel, [-1.6, top + 0.25, 0], [0.6, 0.5, 0.6]);
    P('cyl', steel, [-0.6, top + 0.2, 0], [0.7, 0.4, 0.7]);
    P('half', white, [-0.6, top + 0.38, 0], [0.62, 0.2, 0.62]);
    for (let i = 0; i < 6; i++) kit.addGeo(leafGeo, leafMat, { p: fr.p(0.6, top + 0.01 + i * 0.012, 0), r: [0, i * 0.1, 0], s: [0.7, 1, 0.4] });
    P('half', teak, [1.6, top + 0.12, 0], [0.5, 0.28, 0.5], [Math.PI, 0, 0]);
    const [x, , z] = fr.p(1.6, 0, 0);
    heap('big', x, top + 0.16, z, 0.16, [0xff9a1a, 0xc41e2a, 0xf2d23a, 0x7fbf3a], 2);
  };
  const fridge = (f) => {
    const fr = facing(f.box, f.face);
    const P = piece(fr);
    const { wide: W, deep: D } = fr;
    P('box', steel, [0, G + 0.95, 0], [W, 1.9, D]);
    P('box', dark, [0, G + 1.3, D / 2 + 0.004], [W, 0.015, 0.01]);
    for (const [y, h] of [
      [G + 1.6, 0.5],
      [G + 0.75, 0.8],
    ])
      P('box', steel, [W / 2 - 0.12, y, D / 2 + 0.04], [0.03, h, 0.03]);
    for (const [a, y, m] of [
      [-0.2, G + 1.55, pink],
      [0.05, G + 1.7, silk],
      [-0.3, G + 1.0, velvet],
    ])
      P('box', m, [a, y, D / 2 + 0.006], [0.08, 0.06, 0.01]);
  };

  for (const f of FURNITURE) {
    if (f.kind === 'urli') urli(f.round);
    else if (f.kind === 'lamp') lamp(kit, f.round[0], f.round[1], 0.95, G);
    else if (f.kind === 'leaf') doorLeaf(f);
    else if (f.kind === 'tv') tv(f);
    else if (f.kind === 'sofa') sofa(f);
    else if (f.kind === 'table') table(f);
    else if (f.kind === 'jhula') jhula(f);
    else if (f.kind === 'puja') puja(f);
    else if (f.kind === 'dining') dining(f);
    else if (f.kind === 'sideboard') sideboard(f);
    else if (f.kind === 'sweets') sweets(f);
    else if (f.kind === 'counter') kitchen(f);
    else if (f.kind === 'island') island(f);
    else if (f.kind === 'fridge') fridge(f);
  }
  return swings;
}
