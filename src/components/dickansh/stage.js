// The picture hall's stage and what hangs round its screen: boards on a
// skirted platform with a row of footlights, velvet curtains drawn back in
// deep pleats and held by gold ropes, and over them a pelmet with a valance
// of swags, a tail at each join and a gold fringe along every hem.
//
// buildStage({ b, screen, keep }) → { group, lights }: the cloth and
//   its fringe (a draw each) and the footlights' glass; the boards and brass
//   go on the bench `b` (./craft.js), with the rest of the hall's

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, cyl, lathe, sheet, tint, turned } from './craft';
import { scanned } from './scans';
import { fringe as fringeTexture } from './surfaces';

const VELVET = 0xa3101f;
const VALANCE = 0x7c0b17;
const PLEATS = 8;
const smooth = (u) => u * u * (3 - 2 * u);

// a strip of fringe hung from a run of points (u along it in metres)
function hem(points, drop = 0.17) {
  const pos = [];
  const uv = [];
  const idx = [];
  let along = 0;
  points.forEach((p, i) => {
    if (i) along += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1], p[2] - points[i - 1][2]);
    pos.push(p[0], p[1] + 0.02, p[2], p[0], p[1] - drop, p[2]);
    uv.push(along * 1.6, 1, along * 1.6, 0);
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function buildStage({ b, screen, keep }) {
  const group = new THREE.Group();
  const cloth = [];
  const hems = [];
  const Z = screen.z;
  const TOP = 7.82; // where the curtains hang from, under the pelmet
  const FOOT = 0.56; // a hand over the boards

  // the stage: boards along it, a dark skirt, a brass lip
  const boards = box(15.6, 0.1, 2.4, 0, 0.45, Z + 0.2);
  b.add('wood', 0x8a5a34, tint(boards, 0x8a5a34, (x) => 0.82 + 0.18 * Math.sin(Math.floor(x / 0.24) * 12.9898) ** 2));
  b.add('wood', 0x2a120c, box(15.5, 0.4, 2.3, 0, 0.2, Z + 0.2));
  b.add('brass', 0xffffff, box(15.64, 0.035, 0.05, 0, 0.47, Z + 1.41));
  // the footlights: a trough along the front, a shell over each lamp
  const LAMPS = 11;
  const lamps = [];
  b.add('paint', 0x15100e, box(13.4, 0.07, 0.2, 0, 0.535, Z + 1.22));
  for (let i = 0; i < LAMPS; i++) {
    const x = (i - (LAMPS - 1) / 2) * 1.2;
    const hood = new THREE.SphereGeometry(0.11, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1, 0.75);
    // (its open side to the screen, its back to the house)
    b.add('brass', 0xffffff, turned(hood, { rx: -1.05, at: [x, 0.56, Z + 1.24] }));
    lamps.push(new THREE.SphereGeometry(0.045, 8, 6).translate(x, 0.6, Z + 1.2));
  }
  const lights = new THREE.Mesh(keep(mergeGeometries(lamps)), keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.7, 0.8), toneMapped: false })));
  lamps.forEach((g) => g.dispose());
  group.add(lights);

  // the screen's masking: black, a step proud of the sheet, and its sill
  b.add('paint', 0x0d0706, box(screen.w + 0.56, 0.3, 0.26, 0, screen.y + screen.h / 2 + 0.15, Z - 0.02), box(screen.w + 0.56, 0.3, 0.26, 0, screen.y - screen.h / 2 - 0.15, Z - 0.02));
  for (const s of [-1, 1]) b.add('paint', 0x0d0706, box(0.3, screen.h + 0.6, 0.26, s * (screen.w / 2 + 0.15), screen.y, Z - 0.02));
  b.add('paint', 0x120806, box(screen.w + 0.6, screen.h + 0.6, 0.12, 0, screen.y, Z - 0.2));
  // (the wall the screen hangs on, down to the boards)
  b.add('paint', 0x1c0a0a, box(15.6, 1.2, 0.12, 0, 1.05, Z - 0.2));

  // the curtains: each gathered at two fifths of its height from the floor and
  // roped back to the wall, so its inner edge sweeps out from the top and
  // falls plumb below the rope; the same cloth in less width folds deeper
  const TIE = 0.6;
  for (const s of [-1, 1]) {
    const outer = 7.9;
    const inner = (v) => (v < TIE ? 5.42 + 1.62 * smooth(v / TIE) ** 1.5 : 7.04 - 0.4 * smooth((v - TIE) / (1 - TIE)));
    const at = (u, v) => {
      const pinch = Math.exp(-(((v - TIE) / 0.2) ** 2));
      const x0 = inner(v);
      const fold = Math.sin(u * PLEATS * 2 * Math.PI + s * 0.7);
      const deep = 0.1 + 0.11 * (1 - (outer - x0) / (outer - 5.42)) - 0.05 * pinch;
      const x = x0 + (outer - x0) * u;
      const z = Z + 0.34 + fold * deep + pinch * 0.1 * (1 - u);
      // (dark in the folds, and up under the pelmet)
      const shade = (0.5 + 0.5 * (0.5 + 0.5 * fold)) * (0.72 + 0.28 * smooth(Math.min(1, v * 5)));
      return [s * x, TOP - v * (TOP - FOOT), z, shade];
    };
    cloth.push(sheet(PLEATS * 6, 22, at, { hex: VELVET, uv: [14, 40] }));
    hems.push(hem(Array.from({ length: PLEATS * 6 + 1 }, (_, i) => at(i / (PLEATS * 6), 1).slice(0, 3)), 0.14));
    // the rope round it and its tassel, and the hook it's held by
    const tieY = TOP - TIE * (TOP - FOOT);
    const rope = new THREE.TorusGeometry(0.33, 0.035, 8, 22).scale(1, 0.55, 0.62);
    b.add('brass', 0xffffff, turned(rope, { rz: s * 0.5, at: [s * 7.4, tieY, Z + 0.38] }));
    b.add('brass', 0xffffff, lathe([[0.02, 0.36], [0.06, 0.3], [0.035, 0.26], [0.075, 0.22], [0.085, 0], [0.0, 0]], s * 7.14, tieY - 0.58, Z + 0.56, 10));
    b.add('brass', 0xffffff, cyl(0.02, 0.02, 0.3, s * 7.86, tieY - 0.1, Z + 0.3, 6));
  }

  // the pelmet: a boxed head covered in the same cloth, and the valance
  const PELMET = { w: 16.0, y: 8.3, h: 0.9 };
  b.add('paint', VALANCE, box(PELMET.w, PELMET.h, 0.6, 0, PELMET.y, Z + 0.14));
  b.add('brass', 0xffffff, box(PELMET.w + 0.04, 0.07, 0.64, 0, PELMET.y + PELMET.h / 2, Z + 0.14), box(PELMET.w + 0.04, 0.05, 0.64, 0, PELMET.y - PELMET.h / 2 + 0.06, Z + 0.14));
  const SWAGS = 7;
  const wide = PELMET.w / SWAGS;
  const head = PELMET.y - PELMET.h / 2 + 0.1;
  for (let k = 0; k < SWAGS; k++) {
    const x0 = -PELMET.w / 2 + k * wide;
    // a swag: pinned at both ends, its folds hung between them, deepest in the middle
    const at = (u, v) => {
      const belly = Math.sin(Math.PI * u);
      const y = head - v * (0.2 + 0.72 * belly);
      const z = Z + 0.46 + 0.16 * belly * Math.sin(v * Math.PI * 0.9) + 0.035 * Math.sin(v * 5 * Math.PI) * belly;
      return [x0 + u * wide, y, z, 0.62 + 0.38 * (0.5 + 0.5 * Math.cos(v * 5 * Math.PI)) * (0.7 + 0.3 * belly)];
    };
    cloth.push(sheet(14, 8, at, { hex: VALANCE, uv: [5, 3] }));
    hems.push(hem(Array.from({ length: 15 }, (_, i) => at(i / 14, 1).slice(0, 3))));
  }
  // a tail over each join: a pleated length, cut to a point
  for (let k = 0; k <= SWAGS; k++) {
    const x0 = -PELMET.w / 2 + k * wide;
    const at = (u, v) => {
      const x = x0 + (u - 0.5) * 0.62;
      const long = 1.28 - Math.abs(u - 0.5) * 1.3;
      return [x, head + 0.04 - v * long, Z + 0.56 + 0.06 * Math.sin(u * 6 * Math.PI), 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(u * 6 * Math.PI))];
    };
    cloth.push(sheet(12, 4, at, { hex: VELVET, uv: [1.5, 2] }));
    hems.push(hem(Array.from({ length: 13 }, (_, i) => at(i / 12, 1).slice(0, 3)), 0.12));
    b.add('brass', 0xffffff, new THREE.SphereGeometry(0.075, 10, 8).translate(x0, head + 0.04, Z + 0.6));
  }

  // (the cloth's nap is the museum's velvet scan, ./scans.js: its sheets'
  // UVs run a repeat every 0.2 to 0.3 m, the scan's own size, where the
  // shared weave drew a thread there a hand wide)
  const velvet = new THREE.Mesh(keep(mergeGeometries(cloth)), scanned('velvet', { keep, roughness: 1, normalScale: 0.6, side: THREE.DoubleSide }));
  cloth.forEach((g) => g.dispose());
  const threads = keep(fringeTexture());
  const fringe = new THREE.Mesh(keep(mergeGeometries(hems)), keep(new THREE.MeshStandardMaterial({ map: threads, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.45, metalness: 0.4, emissive: 0x3a2606 })));
  hems.forEach((g) => g.dispose());
  group.add(velvet, fringe);
  return { group, lights };
}
