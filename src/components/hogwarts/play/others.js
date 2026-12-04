// The other students online, drawn and told where you are: each a pale
// figure in robes and a pointed hat, lit from the edges, with their name
// over them and what they say (middleearth's ghostsOf.js draws them, its
// ghostNodes.js is their material in nodes: Hogwarts is on the node
// renderer, which runs no GLSL). A figure is one lathe, so a student is
// three draws with the card and the ring of light; rules/online.js keeps
// them to the nearest few. First person, so there is no figure of you.
//
// The grounds are one area and each room another (rules/online.js). On the
// grounds they stand on the ground where they are, a flyer as high over it
// as they said; in a room the group stands where the room's frame does
// (rooms/host.js: far below the grounds, or in the world) and each at the
// height they said, the floor's under them in the room's frame.
//
//   makeStudent() → { group, top, body, dispose() }
//   sway(student, t, p, dt): the walk's rise, a flyer leant into the wind
//   createOthers({ scene, floorAt, rooms, origin, walker, rider, away, keep })
//     → { group, online(get), step(dt), dispose() }
//     walker(), rider(), away(): the grounds' walker's state, the broom's
//     rider or null, whether the world has you on its own rails; origin: the
//     rooms' usual place (ROOM_ORIGIN); keep: the set of what the host leaves
//     up in a room (module.js's `carried`), which the group joins;
//     online(get): the page's room of the others, as a getter (it comes and
//     goes with going online); step(dt): once a frame, wherever you are;
//     where(id): where a student in your area stands, in the world, or null
//     (a duel's line runs to them: play/duelists.js)

import * as THREE from 'three';
import { createGhostsOf } from '../../middleearth/shared/ghostsOf';
import { ghostNodeMaterial } from '../../middleearth/shared/ghostNodes';
import { stepOf, studentsOf } from '../rules/online';

const TALL = 1.85; // (a first-year, and the hat)
// robes from the hem up, the shoulders, the head, the brim and the hat's point: [radius, height]
const ROBES = [
  [0.27, 0],
  [0.23, 0.45],
  [0.17, 1.0],
  [0.2, 1.22],
  [0.09, 1.3],
  [0.12, 1.4],
  [0.11, 1.5],
  [0.24, 1.53],
  [0.1, 1.57],
  [0.04, 1.74],
  [0, TALL],
];

export function makeStudent() {
  const group = new THREE.Group();
  const robes = new THREE.LatheGeometry(
    ROBES.map(([r, y]) => new THREE.Vector2(r, y)),
    10,
  );
  const mat = new THREE.MeshBasicMaterial(); // (ghostsOf.js puts its own on it)
  const body = new THREE.Mesh(robes, mat);
  group.add(body);
  // (under one who’s flying, the broom: a shaft along the way they face, shown only then)
  const shaft = new THREE.CylinderGeometry(0.03, 0.045, 1.9, 5).rotateX(Math.PI / 2).translate(0, 0.02, 0.25);
  const broom = new THREE.Mesh(shaft, mat);
  broom.visible = false;
  group.add(broom);
  return {
    group,
    top: TALL,
    body,
    broom,
    gait: 0,
    lean: 0,
    dispose() {
      robes.dispose();
      shaft.dispose();
      mat.dispose();
    },
  };
}

export function sway(f, t, p, dt = 1 / 60) {
  const k = Math.min(1, dt * 6);
  f.gait += ((p.moving && !p.ride ? 1 : 0) - f.gait) * k;
  f.lean += ((p.ride ? 0.5 : 0) - f.lean) * k;
  f.body.position.y = Math.abs(Math.sin(t * 5.4)) * 0.035 * f.gait;
  f.body.rotation.z = Math.sin(t * 5.4) * 0.03 * f.gait;
  f.body.rotation.x = f.lean;
  if (f.broom) f.broom.visible = Boolean(p.ride);
}

export function createOthers({ scene, floorAt, rooms, origin, walker, rider = () => null, away = () => false, keep = null }) {
  let get = null;
  let indoors = false;
  let clock = 0;
  let at = null; // (the area's frame as last stepped: its origin, the ground under it)
  const ghosts = createGhostsOf({ paint: ghostNodeMaterial, height: (x, z) => (indoors ? 0 : floorAt(x, z)), make: makeStudent, animate: sway, tag: 0.3, halo: 0.9 });
  scene.add(ghosts.group);
  keep?.add(ghosts.group);
  return {
    group: ghosts.group,
    online(fn) {
      get = typeof fn === 'function' ? fn : null;
    },
    step(dt) {
      const room = rooms.room ?? null;
      const walk = (room ? rooms.walker?.state : null) ?? walker();
      const o = room ? (Array.isArray(room.origin) ? room.origin : origin) : null;
      const [h, flags] = stepOf({ walk, rider: room ? null : rider(), floor: room ? 0 : floorAt(walk.x, walk.z), room: room ? rooms.id : null, origin: o, roomFloor: room ? (room.floorAt?.(walk.x - o[0], walk.z - o[2]) ?? 0) : 0, away: away() });
      const link = get?.() ?? null;
      link?.pose(h, flags);
      indoors = Boolean(room);
      at = o;
      ghosts.group.position.set(o?.[0] ?? 0, o?.[1] ?? 0, o?.[2] ?? 0);
      ghosts.update(studentsOf(link?.list() ?? [], h), (clock += dt), dt);
    },
    where(id) {
      const p = (get?.()?.list() ?? []).find((r) => r.id === id);
      if (!p) return null;
      if (at) return [p.x + at[0], (p.y ?? 0) + at[1], p.z + at[2]];
      return [p.x, floorAt(p.x, p.z) + (p.y ?? 0), p.z];
    },
    dispose() {
      scene.remove(ghosts.group);
      ghosts.dispose();
    },
  };
}
