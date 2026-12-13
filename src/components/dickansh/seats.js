// The picture hall's seats: tip-up cinema chairs, a row bolted together.
// Each is a sprung cushion on a hinged pan, a padded back in a wooden shell,
// an iron standard either side with a wooden armrest on it, and on the back
// of the shell a brass plate with its number, as a ticket says it (Row B,
// seat 4: ./hall.js's SEATS, where a walker sits in what's drawn here). All
// of one hall's seats are two draws: the chairs (some 1,400 triangles
// each), and their plates.
//
// From across the void a chair is five boxes: the same colours, a twentieth
// of the corners (the rows are seen from the island and the other stations).
//
// buildSeats({ seats, weave, keep }) → Group
// seatLabel(seat) → 'B4'

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { anisoFor } from './filtering';
import { box, cyl, rbox, tint, turned, weld } from './craft';

const LETTERS = 'ABCDEFGH';
export const seatLabel = (seat) => `${LETTERS[seat.row]}${seat.col + 1}`;

const VELVET = 0xa5122a;
const SHELL = 0x4a2412; // the back's wooden shell and the armrests
const IRON = 0x17110f;
const FAR = 42; // metres from the hall's middle: past this the chairs are their stand-ins
const LEAN = 0.16; // the back, tipped away from whoever's in it

// one chair, about its own middle: its cushion's top at 0.6, its back
// behind it at +z (what ./hall.js's plan stands a walker against)
function chair() {
  const parts = [];
  // the cushion: plump, a seam round it, on its pan
  const pad = rbox(0.98, 0.2, 0.84, 0, 0.5, -0.02, 0.09, 2);
  parts.push(tint(pad, VELVET, (x, y, z) => 0.82 + 0.18 * Math.cos(x * 2.6) * Math.cos((z + 0.02) * 2.9) + (y > 0.58 ? 0.06 : 0)));
  parts.push(tint(box(1.0, 0.07, 0.86, 0, 0.385, -0.02), IRON));
  // the back: the pad buttoned in two rows, in its shell
  const back = rbox(0.96, 0.84, 0.14, 0, 0.42, 0, 0.07, 2);
  tint(back, VELVET, (x, y) => 0.8 + 0.2 * Math.cos(x * 2.4) - (y < 0.1 ? 0.2 : 0));
  const shell = rbox(1.02, 0.9, 0.07, 0, 0.42, 0.085, 0.035, 1);
  tint(shell, SHELL);
  const buttons = [];
  for (const by of [0.3, 0.58]) for (const bx of [-0.26, 0, 0.26]) buttons.push(tint(new THREE.SphereGeometry(0.028, 8, 6).translate(bx, by, -0.072), 0x5e0a16));
  for (const g of [back, shell, ...buttons]) parts.push(turned(g, { rx: LEAN, at: [0, 0.5, 0.45] }));
  // the standards: an iron leg each side, a foot bolted down, the armrest on top
  for (const s of [-1, 1]) {
    const x = s * 0.6;
    parts.push(tint(box(0.055, 0.56, 0.5, x, 0.33, 0.06), IRON), tint(box(0.11, 0.035, 0.66, x, 0.018, 0.06), IRON), tint(box(0.04, 0.3, 0.07, x, 0.74, 0.42), IRON));
    parts.push(tint(rbox(0.1, 0.055, 0.78, x, 0.875, 0.02, 0.025, 1), SHELL));
    // (a ring at the front of the arm: a cup's place)
    parts.push(tint(new THREE.TorusGeometry(0.05, 0.012, 5, 10).rotateX(Math.PI / 2).translate(x, 0.905, -0.3), 0x8a6a2a));
  }
  // the hinge under the pan
  parts.push(tint(cyl(0.028, 0.028, 1.16, 0, 0, 0, 8).rotateZ(Math.PI / 2).translate(0.58, 0.36, 0.3), IRON));
  return weld(parts);
}

// the same chair from far off: its cushion, its back and its two standards
function farChair() {
  return weld([
    tint(box(0.98, 0.2, 0.84, 0, 0.5, -0.02), VELVET),
    tint(turned(box(1.0, 0.9, 0.16, 0, 0.42, 0.03), { rx: LEAN, at: [0, 0.5, 0.45] }), SHELL, (x, y, z) => (z < 0.47 + (y - 0.5) * LEAN ? 2.4 : 1)),
    ...[-1, 1].map((s) => tint(box(0.1, 0.9, 0.7, s * 0.6, 0.45, 0.04), IRON, (x, y) => (y > 0.85 ? 3.2 : 1))),
  ]);
}

// every seat's number on one sheet, a brass plate each
function plateSheet(seats, cols) {
  const rows = Math.ceil(seats.length / cols);
  const c = document.createElement('canvas');
  c.width = cols * 96;
  c.height = rows * 64;
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  seats.forEach((seat, i) => {
    const [x, y] = [(i % cols) * 96, Math.floor(i / cols) * 64];
    const grd = g.createLinearGradient(x, y, x, y + 64);
    grd.addColorStop(0, '#f0cd7a');
    grd.addColorStop(0.5, '#b88a34');
    grd.addColorStop(1, '#e2b85c');
    g.fillStyle = grd;
    g.fillRect(x, y, 96, 64);
    g.strokeStyle = '#3a2408';
    g.lineWidth = 3;
    g.strokeRect(x + 5, y + 5, 86, 54);
    g.fillStyle = '#2a1806';
    g.font = '700 38px Georgia, serif';
    g.fillText(seatLabel(seat), x + 48, y + 34);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisoFor('text');
  return { texture: t, cols, rows };
}

export function buildSeats({ seats, weave = null, keep }) {
  const group = new THREE.Group();
  // (the weave's tile is eight threads, and a seat's UVs are metres: drawn
  // once a metre, each thread was a hand wide; a seat's cloth is a mat of
  // threads a millimetre or two across, so here it repeats eight times)
  const cloth = weave ? keep(weave.clone()) : null;
  cloth?.repeat.setScalar(8);
  const mat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, normalMap: cloth, normalScale: new THREE.Vector2(0.35, 0.35) }));
  const m4 = new THREE.Matrix4();
  const row = (geo) => {
    const mesh = new THREE.InstancedMesh(keep(geo), mat, seats.length);
    seats.forEach((s, i) => mesh.setMatrixAt(i, m4.makeTranslation(s.x, 0, s.z)));
    return mesh;
  };
  const near = new THREE.Group();
  near.add(row(chair()));
  const chairs = new THREE.LOD();
  chairs.addLevel(near, 0);
  chairs.addLevel(row(farChair()), FAR);
  group.add(chairs);

  // the plates: one quad a seat, on the back of its shell, each its own corner of the sheet
  const sheet = plateSheet(seats, 7);
  keep(sheet.texture);
  const quads = seats.map((s, i) => {
    const quad = new THREE.PlaneGeometry(0.2, 0.13);
    const uv = quad.attributes.uv;
    const [cx, cy] = [i % sheet.cols, Math.floor(i / sheet.cols)];
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (cx + uv.getX(k)) / sheet.cols, 1 - (cy + 1 - uv.getY(k)) / sheet.rows);
    return turned(quad.translate(0, 0.66, 0.123), { rx: LEAN, at: [s.x, 0.5, s.z + 0.45] });
  });
  const plates = new THREE.Mesh(keep(mergeGeometries(quads)), keep(new THREE.MeshStandardMaterial({ map: sheet.texture, roughness: 0.4, metalness: 0.5 })));
  quads.forEach((q) => q.dispose());
  near.add(plates);
  return group;
}
