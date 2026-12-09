// Walled in: on foot in the Tiffin House with no door or window in view,
// nothing of the party outside can be seen, so it isn't drawn. Its crowd,
// elephants, folk and trees were half the hall's draws and two thirds of its
// triangles, drawn behind solid walls (docs/superpowers/evidence/dickansh/tiffin.md).
//
// The test is a portal's: the camera inside the building, and the front's
// openings (the glass doors and the windows either side, ./plan.js's
// TIFFIN.door and .windows on its front wall) outside the camera's frustum.
// Everything else round the hall and the kitchen is solid wall. What's put
// away is the party's own outdoor crowds and set pieces, by their names
// (`AWAY`: ../heroset.js names them), each only if its bounds lie wholly
// outside the lot and it holds no light (a light gone and back would have
// every material's shader built again, ../herostage.js keeps them for the
// same reason). Not everything by its bounds: some things are placed in their
// shaders, and their bounds don't say where they're drawn (the walker, the
// chairs and the house's people went with them). A name changed there only
// stops this putting it away; `keep(o)` keeps more (the house's own). It's put back as soon
// as an opening comes into view, the camera steps out, or `on` is false (a
// station's close-up has the scene's own putting-away, ../herostage.js).
//
// createWalled({ scene, keep }) → { update(camera, on) → bool (walled in now), get walled, dispose }
// seesOut(camera) → bool, inBuilding(p) → bool: the test alone

import * as THREE from 'three';
import { TIFFIN } from './plan';

const TOP = TIFFIN.ceiling + 0.4; // (the openings' height, over the doors' fanlight too)
// (each a metre and more wider and taller than it is, along the wall, never into the room or under
// the floor: the camera is placed after this is asked, so an opening coming into view is seen a
// frame early rather than a frame late, nothing popping in)
const EARLY = 1.2;
// each opening as the rectangle it is, in the front wall's plane
const openings = [TIFFIN.door, ...TIFFIN.windows].map(([z0, z1]) =>
  [
    [TIFFIN.floor, z0 - EARLY],
    [TIFFIN.floor, z1 + EARLY],
    [TIFFIN.floor + TOP + EARLY, z1 + EARLY],
    [TIFFIN.floor + TOP + EARLY, z0 - EARLY],
  ].map(([y, z]) => new THREE.Vector3(TIFFIN.front, y, z)),
);
const [X0, X1, Z0, Z1] = TIFFIN.box;
const [LX0, LX1, LZ0, LZ1] = TIFFIN.lot;
const lot = new THREE.Box3(new THREE.Vector3(LX0, -50, LZ0), new THREE.Vector3(LX1, 200, LZ1));
// the party's heavy outdoor things, by name: the crowd, the elephants, the folk, the hero, the strings
const AWAY = /^(crowd|elephants|strings|hero-figure|folk-)/;
const MARGIN = 0.2; // (the camera this far inside the walls, not in them)

export const inBuilding = (p) => p.x > X0 + MARGIN && p.x < X1 - MARGIN && p.z > Z0 + MARGIN && p.z < Z1 - MARGIN && p.y < TIFFIN.ceiling;

const frustum = new THREE.Frustum();
const m = new THREE.Matrix4();
// (a convex polygon clipped by a plane, Sutherland and Hodgman's way: what's left on its inner side)
const clip = (poly, plane) => {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = plane.distanceToPoint(a);
    const db = plane.distanceToPoint(b);
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) out.push(a.clone().lerp(b, da / (da - db)));
  }
  return out;
};
// any of an opening inside the frustum: each rectangle clipped by its six planes, exactly (three's
// box test is a conservative one, and a camera pitched down by the wall had it seeing out behind it)
export function seesOut(camera) {
  camera.updateMatrixWorld();
  m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(m);
  return openings.some((rect) => frustum.planes.reduce((poly, plane) => (poly.length ? clip(poly, plane) : poly), rect).length > 0);
}

const lit = (o) => {
  let has = false;
  o.traverse((c) => (has ||= c.isLight));
  return has;
};

export function createWalled({ scene, keep = () => false }) {
  let away = null; // what's put away: [Object3D]
  const bounds = new THREE.Box3();
  const putAway = () => {
    away = [];
    for (const o of scene.children) {
      if (!o.visible || !AWAY.test(o.name) || keep(o) || lit(o)) continue;
      bounds.setFromObject(o);
      if (bounds.isEmpty() || bounds.intersectsBox(lot)) continue;
      o.visible = false;
      away.push(o);
    }
  };
  const putBack = () => {
    for (const o of away ?? []) o.visible = true;
    away = null;
  };
  return {
    get walled() {
      return Boolean(away);
    },
    update(camera, on = true) {
      const now = on && inBuilding(camera.position) && !seesOut(camera);
      if (now && !away) putAway();
      else if (!now && away) putBack();
      return now;
    },
    dispose: putBack,
  };
}
