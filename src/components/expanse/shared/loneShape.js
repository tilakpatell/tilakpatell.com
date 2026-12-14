// A lone rock's and an ice shard's drawn shape, and how far its face is from its middle in a given way, at a given
// moment: one place for what nearThings.js draws, what a ship bumps into (its solid's face(), ship.js's step) and
// where a ship parks off it (places/park.js). The shape is stone()'s lumps brought inside the unit sphere (withinSolid:
// no lump past the solid), turned its own way from its place and turning slowly by the shared clock (loneTurn), so
// the face a ship meets and parks off is the face it sees.
//
// LONE_SHAPES: the kinds drawn so ('rock', 'ice')
// withinSolid(geo) → geo, scaled into the unit sphere if any corner stands past it
// loneShape(kind) → the kind's unit shape (one, cached; clone it to draw it)
// loneTurn(at, t) → THREE.Quaternion: how it's turned at place `at` at time `t` (spaceTime's seconds)
// faceRadius(kind, at, t, dir) → how far its face is from its middle along `dir` (a unit vector in the map's frame),
//   in its solid's radii (0..1]
// faceSoon(kind, at, t, dir, ahead = FACE_AHEAD) → the most faceRadius is along `dir` from t over the next `ahead`
//   seconds (FACE_STEPS looks, one a second): a park that keeps clear of a lump turning round to it

import * as THREE from 'three';
import { stone } from '../../../lib/three/stone';

export const LONE_SHAPES = new Set(['rock', 'ice']);
export const FACE_AHEAD = 60;
export const FACE_STEPS = 61; // (a lump turns at most a hundredth of a radian a second: between looks a park stays 0.95 of its gap off)

export function withinSolid(geo) {
  const pos = geo.attributes.position;
  let most = 0;
  for (let i = 0; i < pos.count; i++) most = Math.max(most, Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i)));
  if (most > 1) geo.scale(1 / most, 1 / most, 1 / most);
  geo.computeBoundingSphere();
  return geo;
}

const shapes = new Map();
export function loneShape(kind) {
  let g = shapes.get(kind);
  if (!g) shapes.set(kind, (g = withinSolid(kind === 'ice' ? stone(19, { detail: 7, ice: true }) : stone(7, { detail: 7 }))));
  return g;
}

const e = new THREE.Euler();
export function loneTurn(at, t, into = new THREE.Quaternion()) {
  // (each turned its own way, from its place, and turning slowly)
  const h = Math.sin(at[0] * 12.9898 + at[2] * 78.233) * 43758.5453;
  const f = h - Math.floor(h);
  return into.setFromEuler(e.set(f * 6.283, f * 17.3 + t * 0.02 * (f - 0.5), f * 3.1));
}

// (the face is met by a ray in from outside along the way, against the triangles the way passes through alone: each
// kind's triangles are filed once by the directions they span, a grid of latitude and longitude, a cell's padding
// round each, so a look tests a handful, not all 1,280; the same sums as the raycaster's, both sides)
const ROWS = 32;
const COLS = 64;
const grids = new Map();
const cellOf = (x, y, z) => {
  const row = Math.min(ROWS - 1, Math.floor((Math.acos(Math.max(-1, Math.min(1, y))) / Math.PI) * ROWS));
  const col = Math.floor(((Math.atan2(z, x) + Math.PI) / (2 * Math.PI)) * COLS) % COLS;
  return [row, col];
};
function gridOf(kind) {
  let g = grids.get(kind);
  if (g) return g;
  const geo = loneShape(kind);
  const pos = geo.attributes.position;
  const index = geo.index;
  const count = index ? index.count / 3 : pos.count / 3;
  const tri = new Float64Array(count * 9);
  const cells = Array.from({ length: ROWS * COLS }, () => []);
  for (let i = 0; i < count; i++) {
    let r0 = ROWS;
    let r1 = -1;
    const cols = [];
    for (let k = 0; k < 3; k++) {
      const v = index ? index.getX(i * 3 + k) : i * 3 + k;
      const x = pos.getX(v);
      const y = pos.getY(v);
      const z = pos.getZ(v);
      tri.set([x, y, z], i * 9 + k * 3);
      const l = Math.hypot(x, y, z) || 1;
      const [row, col] = cellOf(x / l, y / l, z / l);
      r0 = Math.min(r0, row);
      r1 = Math.max(r1, row);
      cols.push(col);
    }
    r0 = Math.max(0, r0 - 1);
    r1 = Math.min(ROWS - 1, r1 + 1);
    // (the columns it spans, the short way round, and one either side; at a pole, every one)
    cols.sort((m, n) => m - n);
    let c0 = cols[0];
    let span = cols[2] - cols[0];
    for (let k = 1; k < 3; k++) {
      const wrap = cols[k - 1] + COLS - cols[k];
      if (wrap < span) [c0, span] = [cols[k], wrap];
    }
    const all = r0 === 0 || r1 === ROWS - 1 || span + 3 >= COLS;
    for (let row = r0; row <= r1; row++) {
      if (all) for (let col = 0; col < COLS; col++) cells[row * COLS + col].push(i);
      else for (let c = -1; c <= span + 1; c++) cells[row * COLS + ((c0 + c + COLS) % COLS)].push(i);
    }
  }
  grids.set(kind, (g = { tri, cells }));
  return g;
}

const q = new THREE.Quaternion();
const d = new THREE.Vector3();
export function faceRadius(kind, at, t, dir) {
  const { tri, cells } = gridOf(kind);
  // (into the shape's own frame, and in from outside its unit sphere along the way: the first face met)
  loneTurn(at, t, q).invert();
  d.set(dir[0], dir[1], dir[2]).normalize().applyQuaternion(q);
  const [row, col] = cellOf(d.x, d.y, d.z);
  const ox = d.x * 2;
  const oy = d.y * 2;
  const oz = d.z * 2;
  const [rx, ry, rz] = [-d.x, -d.y, -d.z];
  let near = Infinity;
  for (const i of cells[row * COLS + col]) {
    // (Möller–Trumbore, either side)
    const o = i * 9;
    const e1x = tri[o + 3] - tri[o];
    const e1y = tri[o + 4] - tri[o + 1];
    const e1z = tri[o + 5] - tri[o + 2];
    const e2x = tri[o + 6] - tri[o];
    const e2y = tri[o + 7] - tri[o + 1];
    const e2z = tri[o + 8] - tri[o + 2];
    const px = ry * e2z - rz * e2y;
    const py = rz * e2x - rx * e2z;
    const pz = rx * e2y - ry * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue;
    const inv = 1 / det;
    const sx = ox - tri[o];
    const sy = oy - tri[o + 1];
    const sz = oz - tri[o + 2];
    const u = (sx * px + sy * py + sz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y;
    const qy = sz * e1x - sx * e1z;
    const qz = sx * e1y - sy * e1x;
    const v = (rx * qx + ry * qy + rz * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    const dist = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (dist >= 0 && dist <= 2 && dist < near) near = dist;
  }
  return near < Infinity ? 2 - near : 1;
}

export function faceSoon(kind, at, t, dir, ahead = FACE_AHEAD) {
  let most = 0;
  for (let i = 0; i < FACE_STEPS; i++) most = Math.max(most, faceRadius(kind, at, t + (ahead * i) / (FACE_STEPS - 1), dir));
  return most;
}
