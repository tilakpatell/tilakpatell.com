// The Curve's people and ships, drawn (piece 2 of its design): the traffic's
// trips (traffic.js), each ship or wing coming in and going out its own way
// (traffic.js's wayOf: one of Rick's green portals for the Council's saucers
// alone, a fold of its own drive, ./foldDraw.js, for everyone else); the
// Council's saucers on their rings round the Citadel; and the Gazorpians'
// hunting pack, which folds in and out too (hunt.js). The ships are
// the universe map's own, built in code (universe/trafficModels.js:
// fleetRickmorty*.js's saucers, haulers, Gear People, Gromflomites,
// Federation patrols and the Council's saucers), but the Gazorpians' ship, a
// Meshy model (scripts/meshy/rm.mjs's phase 17), which the built Federation
// gunship stands in for till it's come. The portals share one of Rick's
// portal faces (lib/three/rickPortalMaterial.js), as the gun's does.
//
// One of each kind is made as it starts (its shaders made with the rest
// before the Curve is first drawn: scene.js's prepare), then copies are kept
// in a pool, so a trip's ships are never built mid-flight.
//
// createCurveFleet(parent, { renderer }) → { ready: Promise, update(t, { trips, ring, hunt, ship }), dispose() }
//   trips: traffic.js's live trips; ring: whether the Citadel's rings are near
//   enough to draw; hunt: hunt.js's state; ship: where you are, { x, y, z }

import * as THREE from 'three';
import { buildTraffic } from '../universe/shared/foes';
import { loadGltf } from '../../lib/three/gltf';
import { RICK_PORTAL_REACH } from '../../lib/three/rickPortal';
import { createRickPortalMaterial } from '../../lib/three/rickPortalMaterial';
import { createPortalFunnelGeometry } from '../../lib/three/portal/geometry';
import { KINDS, RING, crewAt, foldColour, frameOf, ringAt, tripAt, wayOf } from './traffic';
import { createFolds } from './foldDraw';
import { shownBy } from './hunt';

export const GAZORP = Object.freeze({ url: '/models/c137/rm/gazorp-ship.glb', yaw: 0, standIn: 'gunship' });
const FACE = new THREE.Vector3(0, 0, 1);
const AIM = new THREE.Vector3();
const LOOK = new THREE.Vector3();
const HUNTER = KINDS['gazorp-ship'];

// The Gazorpians' ship from its model: turned nose to +z, centred on its box and 1 long, as a built one is.
export function fitModel(scene, yaw = 0) {
  const body = new THREE.Group();
  body.add(scene);
  scene.rotation.y = yaw;
  body.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(body, true);
  const size = box.getSize(new THREE.Vector3());
  const s = 1 / Math.max(size.z, 1e-6);
  body.scale.setScalar(s);
  body.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-s);
  const group = new THREE.Group();
  group.name = 'traffic-gazorp-ship';
  group.add(body);
  return { group, update() {}, dispose() {} };
}

export function createCurveFleet(parent, { renderer } = {}) {
  const root = new THREE.Group();
  root.name = 'curve-fleet';
  parent.add(root);
  let gone = false;
  let gazorp = null; // (the loaded model's template, once in)

  // the pools: a kind's free ships, and every ship made (to free at the end)
  const free = new Map();
  const made = [];
  const build = (kind) => {
    const m = kind === 'gazorp-ship' ? (gazorp ? fitModel(gazorp.clone(true), GAZORP.yaw) : buildTraffic(GAZORP.standIn)) : buildTraffic(kind);
    m.kind = kind;
    m.real = kind !== 'gazorp-ship' || Boolean(gazorp);
    m.group.visible = false;
    root.add(m.group);
    made.push(m);
    return m;
  };
  const take = (kind) => {
    const list = free.get(kind);
    let m = list?.pop();
    // (a stand-in Gazorpian put by once the model's in: the next made is the model)
    while (m && !m.real && gazorp) {
      drop(m);
      m = list.pop();
    }
    return m ?? build(kind);
  };
  const give = (m) => {
    m.group.visible = false;
    if (!free.has(m.kind)) free.set(m.kind, []);
    free.get(m.kind).push(m);
  };
  const drop = (m) => {
    root.remove(m.group);
    m.dispose?.();
    made.splice(made.indexOf(m), 1);
  };
  // one of each kind made ahead
  for (const kind of Object.keys(KINDS)) give(build(kind));

  // the portals: 3D sculpted funnels, sized for a radius of 1 and scaled to each
  const mat = createRickPortalMaterial({ light: true });
  const geo = createPortalFunnelGeometry({ radius: 1.08 * RICK_PORTAL_REACH, rings: 24, segs: 48, depth: 0.22 });
  const portals = [];
  let portalsUsed = 0;
  const portal = (at, normal, r, k) => {
    if (k <= 0.001) return;
    let p = portals[portalsUsed];
    if (!p) {
      p = new THREE.Mesh(geo, mat);
      p.name = 'curve-traffic-portal';
      root.add(p);
      portals.push(p);
    }
    portalsUsed++;
    p.visible = true;
    p.position.set(at[0], at[1], at[2]);
    p.quaternion.setFromUnitVectors(FACE, AIM.set(normal[0], normal[1], normal[2]));
    p.scale.setScalar(Math.max(r * k, 0.001));
  };
  portal([0, 0, 0], [0, 0, 1], 1, 1); // (one ahead, for its shader)
  portals[0].visible = false;
  // everyone who is not Rick's comes and goes by a fold of their own drive (./foldDraw.js)
  const folds = createFolds(root);

  const pose = (m, at, dir, size, shown, t) => {
    m.group.visible = shown > 0.02;
    if (!m.group.visible) return;
    m.group.position.set(at[0], at[1], at[2]);
    m.group.lookAt(LOOK.set(at[0] + dir[0], at[1] + dir[1], at[2] + dir[2]));
    m.group.scale.setScalar(size * (0.4 + 0.6 * shown));
    m.update?.(t);
  };

  const flying = new Map(); // trip id → its ships
  const ring = Array.from({ length: RING.count }, () => take('councilship'));
  let hunters = [];

  const ready = renderer
    ? loadGltf(GAZORP.url, { renderer })
        .then((g) => {
          if (gone || !g?.scene) return;
          gazorp = g.scene;
          give(build('gazorp-ship')); // (one of the model ahead, for its shaders)
        })
        .catch(() => {})
    : Promise.resolve();

  return {
    root,
    ready,
    update(t, { trips = [], ringNear = false, hunt = null } = {}) {
      portalsUsed = 0;
      folds.begin(t);
      mat.uniforms.uTime.value = t;
      // the trips: ships for the new, back to the pool for the done
      const live = new Set();
      for (const trip of trips) {
        live.add(trip.id);
        let ships = flying.get(trip.id);
        if (!ships) {
          ships = Array.from({ length: trip.crew }, () => take(trip.kind));
          flying.set(trip.id, ships);
        }
        const s = tripAt(trip, t);
        const [right, up] = frameOf(trip.dir);
        ships.forEach((m, i) => {
          const [x, y] = crewAt(trip, i);
          const at = [0, 1, 2].map((j) => s.at[j] + (right[j] * x + up[j] * y) * trip.size);
          pose(m, at, trip.dir, trip.size, s.shown, t);
        });
        if (wayOf(trip.kind) === 'portal') {
          portal(s.inAt, trip.dir, s.r, s.inK);
          portal(s.outAt, trip.dir, s.r, s.outK);
        } else {
          folds.at(s.inAt, trip.dir, s.r, s.inK, foldColour(trip.kind));
          folds.at(s.outAt, trip.dir, s.r, s.outK, foldColour(trip.kind));
        }
      }
      for (const [id, ships] of flying) {
        if (live.has(id)) continue;
        ships.forEach(give);
        flying.delete(id);
      }
      // the Council's rings round the Citadel (it stands at nought)
      ring.forEach((m, i) => {
        if (!ringNear) {
          m.group.visible = false;
          return;
        }
        const r = ringAt(i, t);
        pose(m, r.at, r.dir, RING.size, 1, t);
      });
      // the hunt
      const pack = hunt?.ships ?? [];
      while (hunters.length > pack.length) give(hunters.pop());
      while (hunters.length < pack.length) hunters.push(take('gazorp-ship'));
      hunters.forEach((m, i) => pose(m, pack[i].at, pack[i].dir, HUNTER, shownBy(pack[i], hunt.portal), t));
      if (hunt?.portal) folds.at(hunt.portal.at, hunt.portal.normal, 2.2, hunt.portal.k, foldColour('gazorp-ship')); // (the Gazorpians' own drive, never a portal)
      folds.end();
      for (let i = portalsUsed; i < portals.length; i++) portals[i].visible = false;
    },
    dispose() {
      gone = true;
      parent.remove(root);
      folds.dispose();
      for (const m of made) m.dispose?.();
      made.length = 0;
      free.clear();
      flying.clear();
      hunters = [];
      geo.dispose();
      mat.dispose();
    },
  };
}
