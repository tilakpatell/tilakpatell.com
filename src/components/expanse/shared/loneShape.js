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

const probes = new Map();
const ray = new THREE.Raycaster();
const q = new THREE.Quaternion();
const d = new THREE.Vector3();
const from = new THREE.Vector3();
export function faceRadius(kind, at, t, dir) {
  let probe = probes.get(kind);
  if (!probe) probes.set(kind, (probe = new THREE.Mesh(loneShape(kind), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))));
  // (into the shape's own frame, and in from outside its unit sphere along the way: the first face met)
  loneTurn(at, t, q).invert();
  d.set(dir[0], dir[1], dir[2]).normalize().applyQuaternion(q);
  from.copy(d).multiplyScalar(2);
  ray.set(from, d.clone().negate());
  ray.far = 2;
  const hit = ray.intersectObject(probe, false)[0];
  return hit ? 2 - hit.distance : 1;
}

export function faceSoon(kind, at, t, dir, ahead = FACE_AHEAD) {
  let most = 0;
  for (let i = 0; i < FACE_STEPS; i++) most = Math.max(most, faceRadius(kind, at, t + (ahead * i) / (FACE_STEPS - 1), dir));
  return most;
}
