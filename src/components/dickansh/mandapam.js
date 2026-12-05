// The gate's mandapam: a granite porch of eight carved pillars on a moulded
// plinth, the portal in its doorway (./gateway.js draws that). Each pillar
// is the Dravidian stack (a square foot, octagonal shafts between carved
// blocks, a pot and a lotus for its capital, a plate, and a bracket with a
// bud dropping off each arm); beams with a frieze of geese ride on them, a
// curved cornice with horseshoe kudus overhangs, and a parapet of little
// shrines runs along the top. The door has carved jambs, yali brackets
// stepping in over it, and a raised threshold to step over; two steps come
// down to the courtyard. A brass bell hangs in the right-hand bay and swings.
// Every part is added to a bench (./craft.js) by its surface, so the whole
// porch is a few draws, not a draw a part.
//
// mandapam(b) → { bell: { geometry, pivot: [x, y, z] }, lamps: [[x, y, z, size]] }
//   adds to the bench's 'granite', 'carved', 'frieze' and 'brass' surfaces;
//   the bell is its own geometry (it swings), hung from `pivot`
// lamp(b, x, y, z, size) → [[x, y, z]] the five wicks of a kuthuvilakku stood there
// PLINTH: the porch floor's height

import * as THREE from 'three';
import { box, cyl, lathe, rbox, weld } from './craft';
import { FRIEZE_M, panelUV } from './carving';
import { PILLARS } from './gateplan';

export const PLINTH = 0.32;
const BEAM = { y: 4.6, h: 0.4, d: 0.5 };
const ROW = 1.15; // the pillar rows' z, either side of the door
const GREY = 0xe2ddd6;
const DARK = 0xb5b0aa;

// a panel box: its faces each one sheet cell of ./carving.js's panels
const carvedBox = (w, h, d, x, y, z, cell) => panelUV(new THREE.BoxGeometry(w, h, d), cell).translate(x, y, z);

// a strip of frieze facing +z (or -z with `back`), its picture repeating along it
function friezePlate(len, h, x, y, z, back = false) {
  const geo = new THREE.PlaneGeometry(len, h);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * len) / FRIEZE_M);
  if (back) geo.rotateY(Math.PI);
  return geo.translate(x, y, z);
}

function pillar(b, x, z, cell) {
  const parts = [
    ['foot', 0.6],
    ['oct', 0.7],
    ['panel', 0.62],
    ['oct', 0.7],
    ['panel', 0.5],
    ['neck', 0.16],
    ['pot', 0.36],
    ['lotus', 0.14],
    ['plate', 0.09],
    ['bracket', 0.18],
  ];
  const extra = (BEAM.y - PLINTH - parts.reduce((s, [, h]) => s + h, 0)) / 2;
  let y = PLINTH;
  for (const [kind, h0] of parts) {
    const h = kind === 'oct' ? h0 + extra : h0;
    if (kind === 'foot') b.add('granite', GREY, rbox(0.66, h, 0.66, x, y + h / 2, z, 0.03));
    else if (kind === 'oct') b.add('granite', GREY, cyl(0.26, 0.26, h, 0, y, 0, 8).rotateY(Math.PI / 8).translate(x, 0, z));
    else if (kind === 'panel') b.add('carved', 0xffffff, carvedBox(0.56, h, 0.56, x, y + h / 2, z, cell++ % 4));
    else if (kind === 'neck') b.add('granite', GREY, cyl(0.17, 0.17, h, x, y, z, 16));
    else if (kind === 'pot')
      b.add(
        'granite',
        GREY,
        lathe(
          [
            [0.17, 0],
            [0.27, 0.09],
            [0.31, 0.19],
            [0.27, 0.3],
            [0.18, 0.36],
          ],
          x,
          y,
          z,
          20,
        ),
      );
    else if (kind === 'lotus')
      b.add(
        'granite',
        GREY,
        lathe(
          [
            [0.17, 0],
            [0.3, 0.08],
            [0.36, 0.14],
          ],
          x,
          y,
          z,
          20,
        ),
      );
    else if (kind === 'plate') b.add('granite', GREY, box(0.74, h, 0.74, x, y + h / 2, z));
    else {
      // the bracket: an arm each way under the beams, a bud dropping off each end
      b.add('granite', GREY, rbox(1.1, h, 0.36, x, y + h / 2, z, 0.05), rbox(0.36, h, 1.1, x, y + h / 2, z, 0.05));
      for (const [dx, dz] of [
        [0.5, 0],
        [-0.5, 0],
        [0, 0.5],
        [0, -0.5],
      ])
        b.add('granite', GREY, new THREE.ConeGeometry(0.07, 0.2, 8).rotateX(Math.PI).translate(x + dx, y - 0.08, z + dz));
    }
    y += h;
  }
}

// a kalasa: the brass pot every finial ends in, its spike on top
function kalasa(b, x, y, z, k = 1) {
  b.add(
    'brass',
    0xffffff,
    lathe(
      [
        [0, 0],
        [0.07 * k, 0],
        [0.14 * k, 0.09 * k],
        [0.12 * k, 0.19 * k],
        [0.05 * k, 0.24 * k],
        [0.08 * k, 0.28 * k],
        [0.03 * k, 0.36 * k],
        [0.0, 0.5 * k],
      ],
      x,
      y,
      z,
      12,
    ),
  );
}

// a little shrine on the parapet: a kuta (square, domed) or a shala (oblong, its roof a barrel)
function kuta(b, x, y, z) {
  b.add('granite', GREY, box(0.7, 0.42, 0.7, x, y + 0.21, z));
  b.add('granite', GREY, new THREE.SphereGeometry(0.4, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.85, 1).translate(x, y + 0.42, z));
  kalasa(b, x, y + 0.76, z, 0.9);
}
function shala(b, x, y, z, w = 1.2, turn = 0) {
  const parts = [box(w, 0.38, 0.6, 0, 0.19, 0), new THREE.CylinderGeometry(0.3, 0.3, w, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 0.38, 0)];
  for (const g of parts) b.add('granite', GREY, g.rotateY(turn).translate(x, y, z));
  // (a kalasa at each end of its ridge and one in the middle)
  for (let k = -1; k <= 1; k++) {
    const along = (k * w) / 3;
    kalasa(b, x + Math.cos(turn) * along, y + 0.66, z - Math.sin(turn) * along, 0.7);
  }
}

// a kudu: the horseshoe arch the cornice is studded with
const kudu = (x, y, z, turn = 0) => new THREE.TorusGeometry(0.14, 0.035, 5, 12, Math.PI * 1.2).rotateZ(-Math.PI * 0.1).rotateY(turn).translate(x, y, z);

// the cornice's curve, along x, overhanging toward +z (or -z)
function kapota(len, y, z, side) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.12, 0.06);
  s.quadraticCurveTo(0.5, 0.02, 0.5, -0.28);
  s.lineTo(0.42, -0.3);
  s.quadraticCurveTo(0.38, -0.1, 0, -0.14);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false, curveSegments: 8 });
  geo.translate(0, 0, -len / 2).rotateY(side > 0 ? -Math.PI / 2 : Math.PI / 2);
  return geo.translate(0, y, z);
}

export function lamp(b, x, y, z, size = 1) {
  // a tall kuthuvilakku: a turned stem on a round foot, a dish of five wicks, a bird on top
  const prof = [
    [0.0, 0.0], [0.42, 0.0], [0.44, 0.05], [0.3, 0.12], [0.12, 0.2], [0.07, 0.35], [0.1, 0.42], [0.06, 0.5],
    [0.05, 1.3], [0.1, 1.36], [0.05, 1.42], [0.05, 1.7], [0.11, 1.76], [0.06, 1.82], [0.32, 1.9], [0.36, 1.96], [0.31, 1.99], [0.06, 2.0],
    [0.04, 2.15], [0.08, 2.2], [0.03, 2.38], [0.06, 2.45], [0.0, 2.5],
  ].map(([r, h]) => [r * size, h * size]);
  b.add('brass', 0xffffff, lathe(prof, x, y, z, 24));
  // (the annam on its crown: a body, a neck, a beak)
  b.add('brass', 0xffffff, new THREE.SphereGeometry(0.07 * size, 10, 6).scale(1.4, 0.8, 0.8).translate(x, y + 2.53 * size, z));
  b.add('brass', 0xffffff, new THREE.ConeGeometry(0.025 * size, 0.16 * size, 6).rotateZ(-0.5).translate(x + 0.08 * size, y + 2.62 * size, z));
  const wicks = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + Math.PI / 2;
    b.add('brass', 0xffffff, new THREE.ConeGeometry(0.04 * size, 0.12 * size, 6).rotateZ(Math.PI / 2.4).rotateY(-a).translate(x + Math.cos(a) * 0.33 * size, y + 2.0 * size, z + Math.sin(a) * 0.33 * size));
    wicks.push([x + Math.cos(a) * 0.36 * size, y + 2.07 * size, z + Math.sin(a) * 0.36 * size]);
  }
  return wicks;
}

export function mandapam(b) {
  // the plinth, moulded: a footing, a band, the rounded kumuda, a fillet; the floor on top
  b.add('granite', DARK, box(9.9, 0.08, 3.9, 0, 0.04, 0), box(9.7, 0.08, 3.7, 0, 0.12, 0));
  b.add('granite', GREY, rbox(9.6, 0.12, 3.6, 0, 0.22, 0, 0.06), box(9.65, 0.05, 3.65, 0, PLINTH - 0.025, 0));
  // the steps down to the courtyard, and a scroll of stone either side of them
  b.add('granite', GREY, box(4.6, 0.21, 0.42, 0, 0.105, 2.16), box(4.6, 0.105, 0.42, 0, 0.0525, 2.58));
  for (const s of [-1, 1]) b.add('granite', DARK, rbox(0.34, 0.5, 1.1, s * 2.47, 0.25, 2.3, 0.15), new THREE.TorusGeometry(0.16, 0.06, 6, 12).rotateY(Math.PI / 2).translate(s * 2.47, 0.5, 2.75));
  // the threshold: a sill across the door, to step over and not on
  b.add('granite', DARK, rbox(4.5, 0.14, 0.42, 0, PLINTH + 0.07, 0, 0.03));

  PILLARS.forEach((p, i) => pillar(b, p.x, p.z, i));

  // the door: carved jambs, yali brackets stepping in over it, the lintel
  for (const s of [-1, 1]) {
    b.add('carved', 0xffffff, carvedBox(0.24, BEAM.y - PLINTH, 0.62, s * 2.22, (BEAM.y + PLINTH) / 2, 0, 3));
    b.add('carved', 0xffffff, carvedBox(0.8, 1.1, 0.56, s * 1.7, 4.05, 0, 2));
  }

  // the beams: the two rows', a cross beam at each pillar, the door's
  const span = 8.1 + 0.6;
  for (const z of [ROW, -ROW]) {
    b.add('granite', GREY, box(span, BEAM.h, BEAM.d, 0, BEAM.y + BEAM.h / 2, z));
    b.add('frieze', 0xffffff, friezePlate(span, BEAM.h * 0.85, 0, BEAM.y + BEAM.h / 2, z + Math.sign(z) * (BEAM.d / 2 + 0.004), z < 0));
  }
  for (const x of [-4.05, -2.55, 2.55, 4.05]) b.add('granite', GREY, box(0.44, BEAM.h, ROW * 2 + 0.5, x, BEAM.y + BEAM.h / 2, 0));
  b.add('granite', GREY, box(4.8, BEAM.h, 0.62, 0, BEAM.y + BEAM.h / 2, 0));

  // the roof slab, the cornice front and back, its kudus
  const roof = BEAM.y + BEAM.h;
  b.add('granite', GREY, box(9.4, 0.18, 3.3, 0, roof + 0.09, 0));
  for (const side of [1, -1]) {
    b.add('granite', GREY, kapota(9.8, roof + 0.32, side * 1.6, side));
    for (let k = -4; k <= 4; k++) b.add('granite', GREY, kudu(k * 1.05, roof + 0.2, side * 2.08, side > 0 ? 0 : Math.PI));
  }
  for (const s of [-1, 1]) b.add('granite', GREY, kapota(3.3, roof + 0.32, 0, 1).rotateY(s * Math.PI / 2).translate(s * 4.7, 0, 0));

  // the parapet: kutas on the corners, shalas between, a big shala over the door
  const top = roof + 0.36;
  for (const z of [1.3, -1.3]) {
    for (const s of [-1, 1]) {
      kuta(b, s * 4.3, top, z);
      shala(b, s * 2.9, top, z, 1.4);
      b.add('granite', GREY, box(0.5, 0.32, 0.5, s * 1.65, top + 0.16, z), new THREE.ConeGeometry(0.2, 0.3, 4).rotateY(Math.PI / 4).translate(s * 1.65, top + 0.47, z));
    }
    shala(b, 0, top, z, 2.2);
  }
  // over the door, a small stepped tower: three storeys, a dome, the biggest kalasa
  for (const [w, d, h, y] of [
    [3.0, 2.0, 0.42, 0],
    [2.4, 1.6, 0.4, 0.42],
    [1.8, 1.2, 0.36, 0.82],
  ]) {
    b.add('granite', GREY, box(w, h, d, 0, top + y + h / 2, 0));
    b.add('granite', DARK, box(w + 0.16, 0.08, d + 0.16, 0, top + y + h - 0.04, 0));
  }
  b.add('granite', GREY, new THREE.SphereGeometry(0.85, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 0.75).translate(0, top + 1.18, 0));
  kalasa(b, 0, top + 1.82, 0, 1.6);
  for (const s of [-1, 1]) shala(b, s * 4.3, top, 0, 1.1, Math.PI / 2);
  // (its front gable: a big horseshoe with a face of glory at its crown)
  b.add('granite', GREY, new THREE.TorusGeometry(0.46, 0.08, 6, 16, Math.PI).translate(0, top + 0.38, 1.62), new THREE.SphereGeometry(0.13, 10, 8).scale(1, 1, 0.6).translate(0, top + 0.86, 1.62));

  // the bell, hung by a chain from the front beam in the right-hand bay
  const pivot = [3.3, BEAM.y, ROW];
  const chain = [];
  for (let k = 0; k < 9; k++) chain.push(new THREE.TorusGeometry(0.04, 0.012, 4, 8).rotateY((k % 2) * (Math.PI / 2)).translate(0, -0.05 - k * 0.075, 0));
  chain.push(
    lathe(
      [
        [0.0, 0],
        [0.2, 0],
        [0.21, 0.02],
        [0.17, 0.1],
        [0.13, 0.24],
        [0.1, 0.38],
        [0.07, 0.44],
        [0.02, 0.46],
      ],
      0,
      -1.14,
      0,
      24,
    ),
    new THREE.SphereGeometry(0.05, 8, 6).translate(0, -1.08, 0),
  );
  return { bell: { geometry: weld(chain), pivot } };
}
