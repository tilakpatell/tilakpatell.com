// The others riding the Road, drawn: each a cloaked traveller with a staff on
// the verge beside the company, pale and lit from the edges as the ghosts of
// every other world (towns/ghostsOf.js draws them, with their name, their
// ring of light and what they say; towns/ghostNodes.js is their material in
// nodes: the Road is on the node renderer and reaches no GLSL, so not the
// towns' own figures, whose closures carry it). A figure is two meshes, a
// lathe and a staff, so a rider is four draws with the card and the ring:
// ./riders.rules.js keeps them to MOST.
//
// A rider who hails (riders.rules.js's HAIL, the wire's wave) holds the staff
// up for its seconds; one whose deed is done (CHEER) shakes it overhead and
// rises on their toes. Both are the row's `emote` as ghostsOf.js reads it
// ({ id, t }: t seconds into it), eased as the walk is.
//
//   makeRider() → { group, top, body, staff, dispose() }
//   stride(rider, t, p, dt): the walk's rise and sway, eased out to standing; the staff raised for a hail or a cheer
//   createRiders({ height(x, z) }) → { group, update(list, local, t, dt), dispose() }

import * as THREE from 'three';
import { createGhostsOf } from '../towns/ghostsOf';
import { ghostNodeMaterial } from '../towns/ghostNodes';
import { CHEER, HAIL, ridersOf } from './riders.rules';

const TALL = 1.5; // (the Road's man: the chapters' Big Folk at 0.8)
const RAISE = 0.42; // m the staff goes up for a hail: its head over the hood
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
    lift: 0,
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
  // (held up while the hail lasts, or the cheer: the wire carries a wave on for longer than a staff is held)
  const e = p.emote ?? null;
  const cheer = e?.id === CHEER.id;
  const up = cheer || (e?.id === HAIL.id && e.t < HAIL.seconds) ? 1 : 0;
  f.lift += (up - f.lift) * Math.min(1, dt * 6);
  const shake = cheer ? Math.sin(t * 16) * 0.16 : Math.sin(t * 3.1) * 0.05;
  f.staff.position.y = RAISE * f.lift;
  f.staff.rotation.x = Math.sin(step) * 0.22 * f.gait * (1 - f.lift) + (shake - 0.12) * f.lift;
  if (cheer) f.body.position.y += Math.abs(Math.sin(t * 8)) * 0.05 * f.lift;
}

export function createRiders({ height }) {
  const ghosts = createGhostsOf({ paint: ghostNodeMaterial, height, make: makeRider, animate: stride, tag: 0.3, halo: 0.9 });
  // (who was drawn last time: kept at the cut, riders.rules.js's KEEP)
  let drawn = new Set();
  return {
    group: ghosts.group,
    update(list, local, t, dt) {
      const rows = ridersOf(list, local, undefined, drawn);
      drawn = new Set(rows.map((p) => p.id));
      ghosts.update(rows, t, dt);
    },
    dispose: () => ghosts.dispose(),
  };
}
