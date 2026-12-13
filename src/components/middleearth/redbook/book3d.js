// The Red Book in 3D, bound as a real book is (the binding’s numbers are
// ./binding.js, tested and proved). Two halves hinged at the spine: the
// right lies still, the left swings over it to shut the book. Each half is
// a board of red goatskin, bevelled and worn at its edges and corners,
// under its share of the text block, whose page curves down into the
// gutter; the share follows how far through the book you are, so a book
// open at its start is thin on the left and thick on the right. Both pages
// meet at one height in the gutter, so a pop-up standing across it never
// steps there; the thick half’s page rises a little to its fore edge, the
// thin half’s falls, and the boards stay flat on the desk under them. The fore
// edge and the head and tail show the leaves’ lines, the paper’s cream and
// its age. The spine is round-backed, with five raised bands and gilt
// between them, and it bends from the round back of the shut book to lie
// flat under the gutter as the cover opens. Silk headbands at its head and
// tail; a green silk ribbon in the gutter, hanging out at the tail. The
// cover is tooled in relief and laid with gold that is metal under the
// candles and the fire (./bookArt.js, ./mats.js’s `tooled`). The leaf in the
// air while a page turns curls as paper does, its corner nearer the reader
// leading. A spread (./spread.js) is carried by the halves: its left group
// on the left, its right on the right.
//
//   createBook({ mats, size, env }) → { group, halves: { left, right, face }, show(which, spread),
//     shown, setCover(open), setLeaf(t, from, to), setThrough(f), dispose() }

import * as THREE from 'three';
import { PD, PW } from './spread';
import { canvasMap } from './mats';
import { BLOCK, gutter, rise, split } from './binding';
import { bandArt, coverArt, edgeArt, leatherArt, paperArt, spineArt } from './bookArt';

const BOARD = 0.0042; // the boards, m
const OVER = 0.007; // the squares: the board past the pages at the fore edge, head and tail
const JOINT = 0.006; // from the spine to the board’s edge, where the leather hinges
const BEVEL = 0.0011; // the board’s edges, rounded with wear
const CORNER = 0.0055; // its corners, rubbed round
const DEPTH = PD + OVER * 2; // the boards and the spine, head to tail
const BANDS = [0.19, 0.34, 0.5, 0.66, 0.81]; // the raised bands, head to tail
const BAND_H = 0.0016; // how far a band stands
const BAND_W = 0.0045; // and how wide it is, m
const SHUT_BACK = 0.011; // how far the spine’s round stands from the boards’ edges, shut
const LEAF_X = 24; // the leaf’s columns
const LEAF_Z = 6; // and rows: its corner leads
const SPINE_S = 14; // the spine’s cross-section
const SPINE_Z = 120; // and along it (the bands want it fine)
const HC = BOARD + BLOCK / 2; // where both pages meet in the gutter, over the desk

// the board’s outline in its own plane (x out from the spine, y toward the
// reader), its corners a little irregular, as a century of handling leaves them
function boardShape(side) {
  const x0 = JOINT;
  const x1 = PW + OVER;
  const z = DEPTH / 2;
  const s = new THREE.Shape();
  const r = (k) => CORNER * (0.8 + 0.4 * k);
  const pts = [
    [x0, -z, 0],
    [x1, -z, r(0.9)],
    [x1, z, r(0.3)],
    [x0, z, 0],
  ];
  const at = (x, y) => [side * x, y];
  s.moveTo(...at(x0, -z));
  s.lineTo(...at(x1 - pts[1][2], -z));
  s.quadraticCurveTo(...at(x1, -z), ...at(x1, -z + pts[1][2]));
  s.lineTo(...at(x1, z - pts[2][2]));
  s.quadraticCurveTo(...at(x1, z), ...at(x1 - pts[2][2], z));
  s.lineTo(...at(x0, z));
  s.lineTo(...at(x0, -z));
  return s;
}

// a board: the outline extruded and bevelled, lying with its inner face at
// y 0 and its outer at −BOARD; three groups, the inner face (0), the outer
// (1, the cover) and the edges (2), the faces' UVs 0…1 across the board
function boardGeometry(side) {
  const depth = BOARD - BEVEL * 2;
  const g = new THREE.ExtrudeGeometry(boardShape(side), { depth, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL * 0.9, bevelSegments: 2, curveSegments: 5 });
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  const tris = { inner: [], outer: [], edges: [] };
  const caps = g.groups.find((x) => x.materialIndex === 0);
  for (let t = 0; t < pos.count / 3; t++) {
    const i = t * 3;
    const inCaps = i >= caps.start && i < caps.start + caps.count;
    const zMid = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    tris[!inCaps ? 'edges' : zMid < depth / 2 ? 'inner' : 'outer'].push(i);
  }
  const out = new THREE.BufferGeometry();
  const order = [...tris.inner, ...tris.outer, ...tris.edges];
  const p = new Float32Array(order.length * 9);
  const q = new Float32Array(order.length * 6);
  const x0 = JOINT;
  const w = PW + OVER - JOINT;
  order.forEach((i, n) => {
    const face = n < tris.inner.length + tris.outer.length;
    for (let k = 0; k < 3; k++) {
      const x = pos.getX(i + k);
      const y = pos.getY(i + k);
      p.set([x, y, pos.getZ(i + k)], n * 9 + k * 3);
      // (a face: across from the spine, and from the head; an edge keeps its own)
      if (face) q.set([(Math.abs(x) - x0) / w, (DEPTH / 2 - y) / DEPTH], n * 6 + k * 2);
      else q.set([uv.getX(i + k) * 40, uv.getY(i + k) * 40], n * 6 + k * 2);
    }
  });
  out.setAttribute('position', new THREE.BufferAttribute(p, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(q, 2));
  out.addGroup(0, tris.inner.length * 3, 0);
  out.addGroup(tris.inner.length * 3, tris.outer.length * 3, 1);
  out.addGroup((tris.inner.length + tris.outer.length) * 3, tris.edges.length * 3, 2);
  // the shape's plane to the book's: its y toward the reader, the extrusion down
  out.rotateX(Math.PI / 2);
  out.translate(0, -BEVEL, 0);
  out.computeVertexNormals();
  g.dispose();
  return out;
}

// a half's text block, built for a thickness it is then set to (`set(t)`):
// its page curving into the gutter at the top, the fore edge, the head and
// the tail; the edges' UVs measured in blocks, so the leaves' lines keep
// their size however thick the half is
function blockGeometry(side) {
  const xs = [];
  for (let i = 0; i <= 14; i++) xs.push(0.0004 + (PW - 0.0004) * (i / 14) ** 1.6);
  const z = PD / 2;
  const pos = [];
  const uv = [];
  const bottom = []; // the vertices on the board, whose y is the thickness
  const quad = (a, b, c, d) => [a, b, c, a, c, d];
  const idx = [];
  const vert = (x, y, zz, u, v, low) => {
    if (low) bottom.push(pos.length / 3);
    pos.push(side * x, y, zz);
    uv.push(u, v);
    return pos.length / 3 - 1;
  };
  // the top, under the page's ground
  const top = xs.map((x) => [vert(x, -gutter(x), -z, 0.5, 0.002, false), vert(x, -gutter(x), z, 0.5, 0.002, false)]);
  for (let i = 0; i < xs.length - 1; i++) idx.push(...quad(top[i][0], top[i][1], top[i + 1][1], top[i + 1][0]));
  // the head (−z) and the tail (+z)
  for (const zz of [-z, z]) {
    const row = xs.map((x) => [vert(x, -gutter(x), zz, x / PW, 0, false), vert(x, -BLOCK / 2, zz, x / PW, 0.5, true)]);
    for (let i = 0; i < xs.length - 1; i++) idx.push(...(zz < 0 ? quad(row[i][0], row[i + 1][0], row[i + 1][1], row[i][1]) : quad(row[i][0], row[i][1], row[i + 1][1], row[i + 1][0])));
  }
  // the fore edge, in rows down its depth
  const n = 10;
  const fore = [];
  for (let k = 0; k <= n; k++) {
    const zz = -z + (PD * k) / n;
    fore.push([vert(PW, 0, zz, k / n, 0, false), vert(PW, -BLOCK / 2, zz, k / n, 0.5, true)]);
  }
  for (let k = 0; k < n; k++) idx.push(...quad(fore[k][0], fore[k + 1][0], fore[k + 1][1], fore[k][1]));
  if (side < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  let was = NaN;
  // (tilted by `a`, the half's page rises from the gutter; its block's foot
  // stays on the board, flat on the desk, so it is as deep as the half's share at the fore edge)
  g.userData.set = (a) => {
    if (Math.abs(a - was) < 1e-7) return;
    was = a;
    const p = g.attributes.position;
    const q = g.attributes.uv;
    const sin = Math.sin(a);
    const cos = Math.cos(a);
    for (const i of bottom) {
      const y = -(BLOCK / 2 + p.getX(i) * sin) / cos;
      p.setY(i, y);
      q.setY(i, -y / BLOCK);
    }
    p.needsUpdate = true;
    q.needsUpdate = true;
    g.computeBoundingSphere();
  };
  return g;
}

// a grid of vertices, rows × columns, wound as quads; the vertices then
// placed by whoever owns it (the spine, the leaf, the ribbon)
function grid(cols, rows, uvOf) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array((cols + 1) * (rows + 1) * 3);
  const uv = new Float32Array((cols + 1) * (rows + 1) * 2);
  const idx = [];
  for (let r = 0; r <= rows; r++)
    for (let c = 0; c <= cols; c++) {
      const i = r * (cols + 1) + c;
      uv.set(uvOf(c / cols, r / rows), i * 2);
      if (r < rows && c < cols) idx.push(i, i + cols + 1, i + 1, i + 1, i + cols + 1, i + cols + 2);
    }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// how far a raised band stands at a point along the spine (0 head … 1 tail)
function bandAt(v) {
  let k = 0;
  for (const b of BANDS) {
    const d = Math.abs(v - b) * DEPTH;
    if (d < BAND_W) k = Math.max(k, 0.5 + 0.5 * Math.cos((Math.PI * d) / BAND_W));
  }
  return k * BAND_H;
}

export function createBook({ mats, size = 1, env = null }) {
  const group = new THREE.Group();
  const made = [];
  const keep = (x) => (made.push(x), x);
  const big = Math.max(0.5, size);

  // the surfaces
  const cw = Math.round(1024 * big);
  const cover = coverArt(cw, Math.round((cw * DEPTH) / (PW + OVER - JOINT)));
  const spineW = Math.round(1024 * big);
  const spine = spineArt(spineW, Math.round(spineW / 7.5), { bands: BANDS });
  const plain = leatherArt(256);
  const tex = (c, opts) => keep(canvasMap(c, opts));
  const plainNormal = tex(plain.normal, { repeat: true });
  plainNormal.colorSpace = THREE.NoColorSpace;
  const linear = (t) => ((t.colorSpace = THREE.NoColorSpace), t);
  const coverMat = mats.tooled({ map: tex(cover.colour, { aniso: 8 }), normal: linear(tex(cover.normal, { aniso: 8 })), gilt: linear(tex(cover.gilt, { aniso: 8 })), env });
  const spineMat = mats.tooled({ map: tex(spine.colour, { aniso: 8 }), normal: linear(tex(spine.normal, { aniso: 8 })), gilt: linear(tex(spine.gilt, { aniso: 8 })), env });
  const leather = mats.tooled({ map: tex(plain.colour, { repeat: true }), normal: plainNormal, roughness: 0.66 });
  const edges = mats.lit({ map: tex(edgeArt(), { aniso: 8 }), roughness: 0.92 });
  const paper = mats.lit({ map: tex(paperArt(), { repeat: true }), roughness: 0.9, side: THREE.DoubleSide });
  const band = mats.lit({ map: tex(bandArt(), { repeat: true }), roughness: 0.5, side: THREE.DoubleSide });
  const ribbonMat = mats.lit({ color: 0x2f5a3a, roughness: 0.45, side: THREE.DoubleSide });

  // the halves: a board and a block each, the left's board the cover
  const halves = {};
  const blocks = {};
  const boards = {};
  for (const side of [-1, 1]) {
    const name = side < 0 ? 'left' : 'right';
    const half = new THREE.Group();
    const board = new THREE.Mesh(keep(boardGeometry(side)), [leather, side < 0 ? coverMat : leather, leather]);
    const blockGeo = keep(blockGeometry(side));
    const block = new THREE.Mesh(blockGeo, edges);
    half.add(board, block);
    group.add(half);
    halves[name] = half;
    blocks[name] = blockGeo;
    boards[name] = board;
  }
  boards.left.userData.cover = true;
  halves.face = boards.left;

  // the spine: an outer skin with its bands, an inner one on the block's
  // back, and its ends; and the headbands at the head and the tail
  const spineGeo = keep(grid(SPINE_S, SPINE_Z, (s, v) => [v, s]));
  const spineIn = keep(grid(SPINE_S, SPINE_Z, (s, v) => [v * 30, s * 2]));
  const endGeo = keep(grid(SPINE_S, 1, (s, k) => [s * 4, k]));
  const endGeo2 = keep(grid(SPINE_S, 1, (s, k) => [s * 4, k]));
  const capGeo = keep(grid(10, 6, (s, a) => [s * 6, a]));
  const capGeo2 = keep(grid(10, 6, (s, a) => [s * 6, a]));
  const spineMesh = new THREE.Mesh(spineGeo, spineMat);
  const spineInner = new THREE.Mesh(spineIn, leather);
  group.add(spineMesh, spineInner, new THREE.Mesh(endGeo, leather), new THREE.Mesh(endGeo2, leather), new THREE.Mesh(capGeo, band), new THREE.Mesh(capGeo2, band));
  // (the inner skin and the head's end face the other way)
  for (const g of [spineIn, endGeo]) {
    const idx = g.index.array;
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  }

  // the ribbon, in the gutter from the head and out at the tail
  const RIB = 28;
  const ribbonGeo = keep(grid(2, RIB, (c, r) => [c, r]));
  group.add(new THREE.Mesh(ribbonGeo, ribbonMat));

  // the leaf: a sheet across, its front and back two meshes of one shape
  const leafUv = (c, r) => [0.5 + c * 0.5, 1 - r];
  const front = keep(grid(LEAF_X, LEAF_Z, leafUv));
  const backGeo = keep(grid(LEAF_X, LEAF_Z, (c, r) => [0.5 - c * 0.5, 1 - r]));
  // (the back faces down until it lands: its triangles wound the other way)
  const bidx = backGeo.index.array;
  for (let i = 0; i < bidx.length; i += 3) [bidx[i + 1], bidx[i + 2]] = [bidx[i + 2], bidx[i + 1]];
  const leafFront = new THREE.Mesh(front, paper);
  const leafBack = new THREE.Mesh(backGeo, paper);
  const leaf = new THREE.Group();
  leaf.add(leafFront, leafBack);
  leaf.visible = false;
  group.add(leaf);

  // the state: how open, how far through
  const state = { open: 1, f: 0, left: 0, right: 0, tiltL: 0, tiltR: 0, dirty: true };
  const p0 = new THREE.Vector2();
  const p1 = new THREE.Vector2();
  const tmp = new THREE.Vector2();

  // a point on a half's board (its own x, y) in the book's group, as the half and the board are turned now
  const v3 = new THREE.Vector3();
  const corner = (name, x, y, out) => {
    boards[name].updateMatrix();
    halves[name].updateMatrix();
    v3.set(x, y, 0).applyMatrix4(boards[name].matrix).applyMatrix4(halves[name].matrix);
    return out.set(v3.x, v3.y);
  };

  // the spine's curve: from the right board's edge to the left's, standing
  // out as a round back by how shut the book is
  const curve = (s, v, out, inward = 0) => {
    out.lerpVectors(p0, p1, s);
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const back = Math.sin(Math.PI * s);
    const stand = (SHUT_BACK * (1 - state.open) + 0.0004) * back + bandAt(v) * Math.sqrt(back) * (1 - state.open * 0.6);
    out.x += nx * (stand - inward);
    out.y += ny * (stand - inward);
    return out;
  };

  const lay = () => {
    if (!state.dirty) return;
    state.dirty = false;
    const [l, r] = split(state.f);
    state.left = l;
    state.right = r;
    // each half tilted by its rise over a page (./binding.js), as far as the cover is open
    state.tiltR = Math.atan(rise(r) / PW) * state.open;
    state.tiltL = -Math.atan(rise(l) / PW) * state.open;
    halves.right.position.y = HC;
    halves.left.position.y = HC;
    halves.right.rotation.z = state.tiltR;
    halves.left.rotation.z = -(1 - state.open) * Math.PI + state.tiltL;
    for (const [name, a] of [['right', state.tiltR], ['left', state.tiltL]]) {
      // (the board turned back flat, its top where the block's foot is at the spine)
      boards[name].rotation.z = -a;
      boards[name].position.set(-(BLOCK / 2) * Math.sin(a), -(BLOCK / 2) * Math.cos(a), 0);
      blocks[name].userData.set(a);
    }
    // the spine's ends: the outer face of each board at its edge
    corner('right', JOINT, -BOARD, p0);
    corner('left', -JOINT, -BOARD, p1);
    const z0 = -DEPTH / 2;
    const sp = spineGeo.attributes.position;
    const si = spineIn.attributes.position;
    for (let k = 0; k <= SPINE_Z; k++) {
      const v = k / SPINE_Z;
      const z = z0 + DEPTH * v;
      for (let j = 0; j <= SPINE_S; j++) {
        const s = j / SPINE_S;
        const i = k * (SPINE_S + 1) + j;
        curve(s, v, tmp);
        sp.setXYZ(i, tmp.x, tmp.y, z);
        curve(s, 0, tmp, BOARD * 0.9);
        si.setXYZ(i, tmp.x, tmp.y, z * 0.995);
      }
    }
    for (const [g, z, out] of [[endGeo, z0, false], [endGeo2, -z0, true]]) {
      const e = g.attributes.position;
      for (let j = 0; j <= SPINE_S; j++) {
        const s = j / SPINE_S;
        curve(s, out ? 1 : 0, tmp);
        e.setXYZ(j, tmp.x, tmp.y, z);
        curve(s, 0, tmp, BOARD * 0.9);
        e.setXYZ(SPINE_S + 1 + j, tmp.x, tmp.y, z);
      }
      e.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingSphere();
    }
    // the headbands: a corded roll inside the spine's back at each end of the block
    const R = 0.0017;
    for (const [g, z] of [[capGeo, -PD / 2 - 0.0004], [capGeo2, PD / 2 + 0.0004]]) {
      const e = g.attributes.position;
      for (let a = 0; a <= 6; a++)
        for (let j = 0; j <= 10; j++) {
          const s = 0.1 + 0.8 * (j / 10);
          curve(s, 0, tmp, BOARD + R);
          const ang = (a / 6) * Math.PI * 2;
          e.setXYZ(a * 11 + j, tmp.x + Math.cos(ang) * R * 0.9, tmp.y + Math.sin(ang) * R, z + Math.sin(ang + 1) * R * 0.3);
        }
      e.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingSphere();
    }
    for (const g of [spineGeo, spineIn]) {
      g.attributes.position.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingSphere();
    }
    // the ribbon: along the gutter on the lower of the two pages, then over
    // the tail and down onto the desk
    const face = HC;
    const rp = ribbonGeo.attributes.position;
    const W = 0.0035;
    const inGutter = 0.62; // of the ribbon's points, those that lie in the gutter
    for (let k = 0; k <= RIB; k++) {
      const t = k / RIB;
      let x;
      let y;
      let z;
      if (t <= inGutter) {
        x = 0.0016;
        y = face - gutter(x) + 0.0012;
        z = -PD / 2 + 0.004 + (PD - 0.002) * (t / inGutter);
      } else {
        const u = (t - inGutter) / (1 - inGutter);
        const a = Math.min(1, u * 1.6);
        x = 0.0016 + u * 0.012;
        y = Math.max(0.0005, face * (1 - a * a) - gutter(0.0016) * (1 - a) + 0.0012);
        z = PD / 2 + 0.002 + u * 0.06 * (0.4 + a * 0.6);
      }
      for (let c = 0; c <= 2; c++) {
        // (the end cut in a V)
        const notch = k === RIB && c === 1 ? -0.004 : 0;
        rp.setXYZ(k * 3 + c, x + (c - 1) * W, y, z + notch);
      }
    }
    rp.needsUpdate = true;
    ribbonGeo.computeVertexNormals();
    ribbonGeo.computeBoundingSphere();
  };

  const shown = { left: null, right: null };
  const show = (which, spread) => {
    const was = shown[which];
    if (was === spread) return;
    if (was) halves[which].remove(which === 'left' ? was.left : was.right);
    shown[which] = spread;
    if (spread) halves[which].add(which === 'left' ? spread.left : spread.right);
  };

  const book = {
    group,
    halves,
    show,
    shown,
    // 0 shut, 1 flat open: the left half swings over on the spine
    setCover(open) {
      if (open !== state.open) {
        state.open = open;
        state.dirty = true;
      }
      lay();
    },
    // how far through the book the reader is (0 its start, 1 its end):
    // the halves share the block so (./binding.js)
    setThrough(f) {
      if (Math.abs(f - state.f) > 1e-4) {
        state.f = f;
        state.dirty = true;
      }
      lay();
    },
    // the leaf at t (0 lying right, 1 lying left), or put away (t null)
    setLeaf(t, from, to) {
      if (t == null) {
        leaf.visible = false;
        return;
      }
      leaf.visible = true;
      leafFront.material = from?.groundMat ?? paper;
      leafBack.material = to?.groundMat ?? paper;
      const e = t * t * (3 - 2 * t);
      // (from the right page, tilted as it is, over to the left page as it is)
      const a0 = state.tiltR;
      const a1 = Math.PI + state.tiltL;
      const theta = a0 + e * (a1 - a0);
      const up = Math.sin(e * Math.PI);
      // the curl: the outer edge lags the spine while the leaf is up, and the
      // corner nearer the reader leads, as a thumb turns a page
      const curl = up * 1.1;
      const lead = up * 0.45;
      leaf.position.y = HC + 0.0015;
      const n = 12;
      for (const geo of [front, backGeo]) {
        const pos = geo.attributes.position;
        for (let r = 0; r <= LEAF_Z; r++) {
          const zN = (r / LEAF_Z) * 2 - 1;
          const z = zN * (PD / 2);
          for (let c = 0; c <= LEAF_X; c++) {
            const u = c / LEAF_X;
            let x = 0;
            let y = 0;
            for (let k = 0; k < n; k++) {
              const s = ((k + 0.5) / n) * u;
              const phi = Math.min(a1, Math.max(a0, theta - curl * s + lead * s * zN));
              x += Math.cos(phi) * (u / n) * PW;
              y += Math.sin(phi) * (u / n) * PW;
            }
            pos.setXYZ(r * (LEAF_X + 1) + c, x, y, z);
          }
        }
        pos.needsUpdate = true;
        geo.computeVertexNormals();
        geo.computeBoundingSphere();
      }
    },
    dispose() {
      for (const x of made) x.dispose();
    },
  };
  lay();
  return book;
}
