// The canonical ground of a world: one lattice of points a level, a function
// of the world alone (docs/superpowers/specs/2026-12-16-astra-planet-engine-
// design.md, sections 2 and 6). Level L of a face has M = N·2^L cells a side;
// its point (X, Y), 0 ≤ X, Y ≤ M, is at s = (2X − M)/M, t = (2Y − M)/M
// (./cubeface.js), and stands heightFn(direction, footprint of L) metres
// over the datum. The finest level, maxLevel(R), has points at most FINEST
// metres apart. Its triangles (each cell cut from (X, Y) to (X+1, Y+1)) are
// the ground collision stands on, and the very triangles the engine draws
// next to the eye: the picture is the collision ground on every machine and
// at every level, not a twin held to it by a test.
//
// The same point is on several levels (X at L is 2X at L + 1) with a height
// for each level's footprint, so a coarse level never aliases detail finer
// than its cells.
//
// A world: { R (metres), heightFn(dir, footprint) → metres over the datum,
// hmin, hmax (metres: every height lies inside) }. heightFn takes a unit
// direction as [x, y, z] (today Astra's terrainHeight, through
// lib/land/flight/hosted.js's heightOn; the geology bake's bakedHeight plus
// the runtime detail when `baked` is on).
//
// Pure: runs in Node and in a worker.
//
//   N → cells a chunk side (32); FINEST → the finest spacing at most, metres
//   spacing(R, L) → metres between a level's points (the arc of a face over M)
//   maxLevel(R) → the finest level
//   latticeDir(face, L, X, Y, out) → the unit direction of a lattice point
//   pointAt(world, face, L, X, Y, out) → out [x, y, z] metres from the centre; returns its height
//   groundAt(world, dir) → metres over the datum of the finest triangles under a direction
//   groundHit(world, dir, out) → out { h, normal: [x, y, z] } the same, with the triangle's outward normal

import { dirOf, faceOf } from './cubeface.js';

export const N = 32;
export const FINEST = 0.25;

const ARC = Math.PI / 2;
export const spacing = (R, L) => (R * ARC) / (N * 2 ** L);

export function maxLevel(R) {
  let L = 0;
  while (spacing(R, L) > FINEST) L++;
  return L;
}

export function latticeDir(face, L, X, Y, out = [0, 0, 0]) {
  const M = N * 2 ** L;
  return dirOf(face, (2 * X - M) / M, (2 * Y - M) / M, out);
}

export function pointAt(world, face, L, X, Y, out = [0, 0, 0]) {
  latticeDir(face, L, X, Y, out);
  const h = world.heightFn(out, spacing(world.R, L));
  const r = world.R + h;
  out[0] *= r; out[1] *= r; out[2] *= r;
  return h;
}

const fo = { face: 0, s: 0, t: 0 };
const p0 = [0, 0, 0], p1 = [0, 0, 0], p2 = [0, 0, 0];

export function groundHit(world, dir, out = { h: 0, normal: [0, 0, 0] }) {
  const L = maxLevel(world.R);
  const M = N * 2 ** L;
  faceOf(dir, fo);
  const x = ((fo.s + 1) / 2) * M, y = ((fo.t + 1) / 2) * M;
  const X = Math.min(M - 1, Math.max(0, Math.floor(x))), Y = Math.min(M - 1, Math.max(0, Math.floor(y)));
  // the cell's cut runs (X, Y) to (X+1, Y+1): below it (fx ≥ fy) the triangle
  // (X, Y), (X+1, Y), (X+1, Y+1), above it (X, Y), (X+1, Y+1), (X, Y+1),
  // both wound counter-clockwise seen from outside, as the chunks draw them
  pointAt(world, fo.face, L, X, Y, p0);
  if (x - X >= y - Y) { pointAt(world, fo.face, L, X + 1, Y, p1); pointAt(world, fo.face, L, X + 1, Y + 1, p2); }
  else { pointAt(world, fo.face, L, X + 1, Y + 1, p1); pointAt(world, fo.face, L, X, Y + 1, p2); }
  const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
  const bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2];
  const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
  // the ray from the centre along dir meets the triangle's plane at r
  const r = (nx * p0[0] + ny * p0[1] + nz * p0[2]) / (nx * dir[0] + ny * dir[1] + nz * dir[2]);
  const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
  out.h = r - world.R;
  out.normal[0] = nx / l; out.normal[1] = ny / l; out.normal[2] = nz / l;
  return out;
}

const hit = { h: 0, normal: [0, 0, 0] };
export const groundAt = (world, dir) => groundHit(world, dir, hit).h;
