// The others riding the Road, drawn: each a cloaked traveller with a staff on
// the verge beside the company, pale and lit from the edges as the ghosts of
// every other world (towns/ghostsOf.js draws them, with their name, their
// ring of light and what they say; towns/ghostNodes.js is their material in
// nodes: the Road is on the node renderer and reaches no GLSL, so not the
// towns' own figures, whose closures carry it). A figure is two meshes, a
// lathe and a staff, so a rider is four draws with the card and the ring:
// ./riders.rules.js keeps them to MOST.
//
//   makeRider() → { group, top, body, staff, dispose() }
//   stride(rider, t, p, dt): the walk's rise and sway, eased out to standing
//   createRiders({ height(x, z) }) → { group, update(list, local, t, dt), dispose() }

import * as THREE from 'three';
import { createGhostsOf } from '../towns/ghostsOf';
import { ghostNodeMaterial } from '../towns/ghostNodes';
import { ridersOf } from './riders.rules';

const TALL = 1.5; // (the Road's man: the chapters' Big Folk at 0.8)
// the cloak from hem to the hood's tip, as a lathe's profile: [radius, height]
const CLOAK = [
  [0.3, 0],
  [0.27, 0.35],
  [0.2, 0.8],
  [0.19, 1.08],
  [0.13, 1.16],
  [0.155, 1.26],
  [0.15, 1.38],
  [0.07, 1.47],
  [0, TALL],
];

export function makeRider() {
  const group = new THREE.Group();
  const body = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial(); // (ghostsOf.js puts its own on every mesh)
  const cloak = new THREE.LatheGeometry(
    CLOAK.map(([r, y]) => new THREE.Vector2(r, y)),
    10,
  );
  const stick = new THREE.CylinderGeometry(0.018, 0.022, 1.55, 5).translate(0, 0.775, 0);
  const staff = new THREE.Mesh(stick, mat);
  staff.position.set(0.3, 0, 0.12);
  body.add(new THREE.Mesh(cloak, mat), staff);
  group.add(body);
  return {
    group,
    top: TALL,
    body,
    staff,
    gait: 0,
    dispose() {
      cloak.dispose();
      stick.dispose();
      mat.dispose();
    },
  };
}

// the walk: a rise on each step and a lean from foot to foot, the staff
// swung with it; eased in and out, so a rider at a hold comes to rest
export function stride(f, t, p, dt = 1 / 60) {
  f.gait += ((p.moving ? 1 : 0) - f.gait) * Math.min(1, dt * 6);
  const step = t * 5.2;
  f.body.position.y = Math.abs(Math.sin(step)) * 0.035 * f.gait;
  f.body.rotation.z = Math.sin(step) * 0.035 * f.gait;
  f.staff.rotation.x = Math.sin(step) * 0.22 * f.gait;
}

export function createRiders({ height }) {
  const ghosts = createGhostsOf({ paint: ghostNodeMaterial, height, make: makeRider, animate: stride, tag: 0.3, halo: 0.9 });
  return {
    group: ghosts.group,
    update(list, local, t, dt) {
      ghosts.update(ridersOf(list, local), t, dt);
    },
    dispose: () => ghosts.dispose(),
  };
}
