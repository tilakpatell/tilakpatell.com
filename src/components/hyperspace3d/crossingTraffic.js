// The traffic through a great portal (crossing.js’s TRAFFIC): Star
// Destroyers, a corvette and fighters coming out through the gates, Rick’s
// saucers through the Rift, each flying out of the portal’s eye toward the
// camera and past it while the ship rides in (the owner, 2026-12-10).
//
// The models are the map’s own files (universe/glbFleet.js’s Star Destroyer,
// corvette and Council saucer, through the page’s one parse of each,
// lib/three/gltfCache.js: already here when the map has flown them) and its
// crowd’s X-wing and the galaxy’s TIE interceptor.
// A page warms its crossing’s ahead (warmCrossing, through load.js), and a
// crossing flies only what had come by its start: one that comes later is
// left out, never popped in.
//
// Each ship is a copy of its model as the ride’s ship is (rideShip.js’s
// copyShip: its materials, geometries and pictures this renderer’s own,
// shared data under them), one a ship of the plan (a ship is past the
// camera before it comes round again, crossing.test.js), lit by the
// crossing’s map lights, faded out of the eye’s light as it comes.
//
// warmCrossing(look, load) → Promise: its models loaded (and kept: `loaded`)
// crossingTraffic(look, models) → { holder, pictures(), update(s, out), dispose() } | null
//   (`s` seconds inside, `out` 0 … 1 the way out; null for no ship to fly)

import * as THREE from 'three';
import { imperialHull } from '../../lib/three/imperial';
import { loadGLTF } from '../../lib/three/gltfCache';
import { copyShip } from './rideShip';
import { warmFoes } from './crossingBolts';
import { TRAFFIC, kindsOf, trafficAt } from './crossing';
import { clamp, ease } from './timeline';

// each kind’s file, and the turn that brings its nose to +z (glbFleet.js’s)
export const TRAFFIC_MODELS = Object.freeze({
  destroyer: imperialHull('destroyer', 'ultra'),
  corvette: { url: '/models/universe/cr90.glb', nose: 0 },
  xwing: { url: '/models/universe/xwing-traffic.glb', nose: 0 },
  interceptor: imperialHull('interceptor', 'ultra'),
  saucer: { url: '/games/meshy/saucer.glb', nose: 0 },
});
// their metal, at most: less than the ride ship’s (rideShip.js’s
// CROSS_METAL), since a Star Destroyer passing over shows its underside,
// which the map’s key light never reaches, and with no environment here to
// reflect, metal there reads black; this way it’s the map’s grey hull
// under its fill and ambient
export const TRAFFIC_METAL = 0.3;
// how soon they’re gone as the way out opens (a share of it)
const GONE_BY = 0.35;

// kind → its model’s scene, once here
const loaded = new Map();

export function warmCrossing(look, load = loadGLTF) {
  return Promise.all([
    warmFoes(look, undefined, load), // (the attacking TIEs or Gromflomites: crossingBolts.js)
    ...kindsOf(look).map((kind) => {
      const model = TRAFFIC_MODELS[kind];
      if (!model || loaded.has(kind)) return null;
      return Promise.resolve(load(model.url))
        .then((gltf) => {
          if (gltf?.scene) loaded.set(kind, gltf.scene);
        })
        .catch(() => {}); // (a ship short: the crossing flies without it)
    }),
  ]);
}

function shipOf(scene, ship) {
  const copy = copyShip(scene, { metal: TRAFFIC_METAL, kind: ship.kind });
  if (!copy) return null;
  const { root, length, centre } = copy;
  // its length the plan’s, its middle where its holder is
  const k = ship.len / Math.max(length, 1e-6);
  root.scale.setScalar(k);
  root.position.copy(centre).multiplyScalar(-k);
  root.traverse((o) => {
    o.renderOrder = o.isGroup ? 0 : 1.4 + o.renderOrder; // (behind the ride’s ship, 1.5; its glass after the rest: shipCopy.js’s GLASS)
  });
  const turn = new THREE.Object3D();
  turn.rotation.y = TRAFFIC_MODELS[ship.kind]?.nose ?? 0;
  turn.add(root);
  const holder = new THREE.Object3D();
  // banked, and a saucer turning about its own up as it comes
  holder.rotation.order = 'ZYX';
  holder.rotation.z = ship.roll;
  holder.add(turn);
  return { holder, copy, shown: -1 };
}

export function crossingTraffic(look, models = loaded) {
  const plan = TRAFFIC[look];
  if (!plan) return null;
  const ships = plan.ships.map((ship) => {
    const scene = models.get(ship.kind);
    if (!scene) return null;
    try {
      return shipOf(scene, ship);
    } catch (err) {
      if (import.meta.env.DEV) console.warn('[hyperspace] a ship of the traffic would not copy', ship.kind, err);
      return null;
    }
  });
  if (!ships.some(Boolean)) return null;
  const holder = new THREE.Object3D();
  // unseen till its first update, faded (not hidden: its shaders link with the rest)
  for (const s of ships) {
    if (!s) continue;
    holder.add(s.holder);
    if (s.copy.exhaust) s.copy.exhaust.material.userData.rideFade = 0;
    for (const [m] of s.copy.materials) m.opacity = 0;
  }
  const fade = (s, a) => {
    if (Math.abs(a - s.shown) <= 1e-3) return;
    s.shown = a;
    if (s.copy.exhaust) s.copy.exhaust.material.userData.rideFade = a;
    for (const [m, base] of s.copy.materials) m.opacity = base * a;
    s.holder.visible = a > 1e-3;
  };

  return {
    holder,
    pictures: () => ships.flatMap((s) => (s ? s.copy.pictures : [])),
    update(s, out) {
      const going = 1 - ease(clamp(out / GONE_BY));
      const on = new Set();
      for (const e of trafficAt(look, s)) {
        const ship = ships[e.i];
        if (!ship) continue;
        on.add(e.i);
        ship.holder.position.set(e.x, e.y, e.z);
        ship.holder.rotation.y = e.ship.spin * s;
        fade(ship, e.fade * going);
      }
      ships.forEach((ship, i) => {
        if (ship && !on.has(i)) fade(ship, 0);
      });
    },
    dispose() {
      holder.removeFromParent();
      for (const s of ships) s?.copy.dispose();
    },
  };
}
