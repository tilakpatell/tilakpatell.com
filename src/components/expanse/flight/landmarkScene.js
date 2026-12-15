// One POI's buildings drawn: a group in the scene, relative to the floating
// origin, its placements (./landmarks.js's) put by a galaxy placer
// (galaxy/surface/placer.js: a catalog model, a kit model, or the kind's
// code-built prop), and a plain block where nothing comes, so the POI never
// stands empty for a file that won't load (said once a landmark, no retry:
// the placer's loaders keep their own caches, and a file that failed isn't
// asked for again till the page is).
//
// Freed whole: the placer's group out of the scene, its kits disposed of,
// and the geometry it drew handed back to the graphics chip, unless another
// landmark still draws it (the placer's model cache shares a file's
// geometry between every copy, so a count is kept across landmarks). A
// model that comes in after the landmark has gone is freed as it lands.
//
//   createLandmark(scene, { list, placer: (group) → placer, origin })
//     → { group, ready, solids (circles a walker goes round), bodies (each thing's box, for the ship),
//         stats() → { placed, standIns }, update(t, dt),
//         reanchor(at), dispose() }
//   galaxyPlacer({ kit, house, create }) → (group, solids) → a galaxy placer over it, its
//     things stood at their own heights (`abs`), what is solid handed to `solids` (circle, box)
//   createLandmarks(scene, { spec, heightAt, placer, prefetch, house }) → {
//     update(ship, at (the origin), dt), live() → ids, ready(), solidsAt(x, z, y, reach) → [{ x, z, r }]
//     (what a walker there goes round), hit(ship) → whether it is flown into one, dispose() }:
//     the POIs' landmarks streamed round the ship (./landmarkStream.js's
//     plan), each one's placements worked out once a flight; the galaxy's
//     prop kit made at the first one wanted (painted, no scans: the flight's
//     look), and the files of the ones ahead fetched into the placer's own
//     model cache (prefetchModels), so a landmark wanted is a landmark drawn

import * as THREE from 'three';
import { grain } from '../../../lib/three/grain';
import { SURFACE_MODELS, clusterSpecs, createKit, createPlacer, loadModel, usesModel } from '../../galaxy/shared/models';
import { planetField } from '../../../lib/land/flight/field';
import { placementsFor } from './landmarks';
import { landmarkPlan } from './landmarkStream';

const users = new Map(); // geometry → how many live landmarks draw it

function own(object) {
  const got = [];
  object.traverse((o) => o.geometry && got.push(o.geometry));
  for (const g of got) users.set(g, (users.get(g) ?? 0) + 1);
  return got;
}

function letGo(geometries) {
  for (const g of geometries) {
    const n = (users.get(g) ?? 1) - 1;
    if (n > 0) users.set(g, n);
    else {
      users.delete(g);
      g.dispose();
    }
  }
}

// the stand-in: a grey block about a hut's size, its foot on the ground
const BLOCK = { w: 8, h: 6 };

// what a walker goes round, as circles { x, z, r, top } in the ground's metres: the placer's own
// solids (a circle, or a box laid as a row of circles its narrow side across), `top` the height a
// low thing is stepped over at (null: none)
function solidsCollector() {
  const circles = [];
  return {
    circles,
    circle(x, z, r, o = {}) {
      if (r > 0) circles.push({ x, z, r, top: o?.top ?? null });
    },
    box(x, z, w, d, yaw = 0, o = {}) {
      const long = Math.max(w, d), r = Math.min(w, d) / 2;
      if (!(r > 0)) return;
      // (along the long side, in the box's own frame turned by yaw)
      const [ax, az] = w >= d ? [Math.cos(yaw), -Math.sin(yaw)] : [Math.sin(yaw), Math.cos(yaw)];
      const n = Math.max(1, Math.ceil(long / (2 * r)));
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n - 0.5;
        circles.push({ x: x + ax * u * long, z: z + az * u * long, r, top: o?.top ?? null });
      }
    },
  };
}

export function createLandmark(scene, { list, placer: makePlacer, origin = [0, 0, 0], name = 'landmark' }) {
  const group = new THREE.Group();
  group.name = name;
  scene.add(group);
  const solids = solidsCollector();
  // (and each thing's whole box, for the ship: { x, z, r, y0, y1 } in the ground's metres)
  const bodies = [];
  const box = new THREE.Box3();
  const bodyOf = (o) => {
    group.updateMatrixWorld(true);
    box.setFromObject(o);
    if (box.isEmpty()) return;
    // (under the group the box is moved by its origin: taken back off, the ground's own metres)
    let under = false;
    for (let q = o.parent; q; q = q.parent) if (q === group) under = true;
    const [gx, gy, gz] = under ? [group.position.x, group.position.y, group.position.z] : [0, 0, 0];
    bodies.push({ x: (box.min.x + box.max.x) / 2 - gx, z: (box.min.z + box.max.z) / 2 - gz, r: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2, y0: box.min.y - gy, y1: box.max.y - gy });
  };
  const placer = makePlacer(group, solids);
  const geometries = []; // one entry a mesh drawn: the count is by draws, not files
  const stats = { placed: 0, standIns: 0 };
  const missing = new Set(); // the kinds blocks stand in for, to name in the warning
  let block = null; // { geometry, material }, made at the first stand-in
  let gone = false;

  const standIn = (p) => {
    if (gone) return;
    block ??= { geometry: new THREE.BoxGeometry(BLOCK.w, BLOCK.h, BLOCK.w).translate(0, BLOCK.h / 2, 0), material: grain(new THREE.MeshLambertMaterial({ color: '#8a8f96' }), 'plaster') };
    const m = new THREE.Mesh(block.geometry, block.material);
    m.name = 'landmark-stand-in';
    m.position.set(p.at[0], p.y, p.at[1]);
    m.rotation.y = p.yaw ?? 0;
    group.add(m);
    // (a block is as solid as what it stands in for)
    solids.box(p.at[0], p.at[1], BLOCK.w, BLOCK.w, p.yaw ?? 0);
    bodies.push({ x: p.at[0], z: p.at[1], r: BLOCK.w * 0.71, y0: p.y, y1: p.y + BLOCK.h });
    stats.standIns++;
    missing.add(p.model ?? p.kind);
  };

  const reanchor = (at) => group.position.set(0 - at[0] || 0, 0 - at[1] || 0, 0 - at[2] || 0);
  reanchor(origin);

  const ready = Promise.all(
    list.map((p) =>
      Promise.resolve()
        .then(() => placer.put(p))
        .then(
          (o) => {
            if (!o) return standIn(p);
            const got = own(o);
            if (gone) return letGo(got);
            geometries.push(...got);
            if (o.isObject3D) bodyOf(o);
            else o.traverse?.((c) => c.parent === group && bodyOf(c)); // (a cluster: each of its members, as it was put)
            stats.placed++;
          },
          () => standIn(p),
        ),
    ),
  ).then(() => {
    if (stats.standIns && !gone) console.warn(`${name}: ${stats.standIns} of ${list.length} things won't load (${[...missing].join(', ')}); blocks stand in`);
  });

  return {
    group,
    ready,
    solids: solids.circles,
    bodies,
    stats: () => ({ ...stats }),
    update(t, dt) {
      if (!gone) placer.update?.(t, dt);
    },
    reanchor,
    dispose() {
      if (gone) return;
      gone = true;
      placer.dispose?.();
      group.removeFromParent();
      letGo(geometries);
      geometries.length = 0;
      block?.geometry.dispose();
      block?.material.dispose();
    },
  };
}

// (a placer's world: the heights are the placements' own; what is solid is kept by the landmark,
// its collector handed in, for the walker to go round)
const WORLD = { heightAt: () => 0, normalAt: () => [0, 1, 0], solids: { circle() {}, box() {} }, floors: [] };

// (a cluster of models, a pile of crates, the placer puts member by member
// and answers null for; put here one by one, it answers with what came, so
// it's counted as drawn and its geometry freed with the landmark)
export const galaxyPlacer =
  ({ kit, house = null, create = createPlacer }) =>
  (group, solids = WORLD.solids) => {
    const placer = create({ parent: group, kit, world: { ...WORLD, floors: [], solids }, house });
    const put = placer.put.bind(placer);
    placer.put = (spec) => {
      const members = !spec.model && SURFACE_MODELS[spec.kind]?.cluster;
      if (!members) return put(spec);
      return Promise.all(clusterSpecs(spec, members).map(put)).then((got) => {
        const came = got.filter(Boolean);
        return came.length ? { traverse: (fn) => came.forEach((o) => o.traverse(fn)) } : null;
      });
    };
    return placer;
  };

// a placement list's catalog models fetched and parsed into the placer's
// cache ahead of their landmark (a kit model's file is small, and fetched
// with its landmark)
const fetchedKinds = new Set();
function prefetchModels(list) {
  for (const p of list) {
    if (p.model || fetchedKinds.has(p.kind) || !usesModel(p)) continue;
    fetchedKinds.add(p.kind);
    Promise.resolve(loadModel(p.kind)).catch(() => {});
  }
}

export function createLandmarks(scene, { spec, heightAt = null, placer = null, prefetch = prefetchModels, house = null }) {
  // (a POI the planet's own `landmarks` build, the flight module draws: one set of buildings a place)
  const built = new Set((spec?.landmarks ?? []).map((l) => l.at));
  const pois = (spec?.pois ?? []).filter((p) => !built.has(p.id));
  const height = heightAt ?? planetField(spec).heightAt;
  const lists = new Map(); // POI id → its placements, worked out once
  const listOf = (poi) => {
    if (!lists.has(poi.id)) lists.set(poi.id, placementsFor(spec, poi, { heightAt: height }).list);
    return lists.get(poi.id);
  };
  const byId = new Map(pois.map((p) => [p.id, p]));
  const live = new Map(); // POI id → its landmark
  const fetched = new Set();
  let kit = null;
  let makePlacer = placer;
  // (the prop kit paints its maps on a canvas: with no page, in Node, nothing is drawn)
  const drawable = Boolean(placer) || typeof document !== 'undefined';
  const placerOf = () => (makePlacer ??= galaxyPlacer({ kit: (kit = createKit({ seed: 31, scans: false })), house }));
  let t = 0;

  return {
    live: () => [...live.keys()],
    // what a walker at (x, z), its feet at y, goes round: [{ x, z, r }] in the ground's metres
    solidsAt(x, z, y, reach = 40) {
      const out = [];
      for (const lm of live.values())
        for (const c of lm.solids) if ((c.top == null || c.top > y + 0.4) && Math.hypot(x - c.x, z - c.z) < reach + c.r) out.push({ x: c.x, z: c.z, r: c.r });
      return out;
    },
    // a ship at s flown into a landmark's thing: whether it is in one's body
    hit(s) {
      for (const lm of live.values()) for (const b of lm.bodies) if (s.y >= b.y0 && s.y <= b.y1 && Math.hypot(s.x - b.x, s.z - b.z) < b.r) return true;
      return false;
    },
    ready: () => Promise.all([...live.values()].map((l) => l.ready)),
    update(ship, at, dt = 0) {
      t += dt;
      const { want, prefetch: ahead } = landmarkPlan(pois, ship, new Set(live.keys()));
      for (const [id, lm] of live)
        if (!want.includes(id)) {
          lm.dispose();
          live.delete(id);
        }
      for (const id of want) {
        if (live.has(id) || !drawable) continue;
        fetched.add(id);
        live.set(id, createLandmark(scene, { list: listOf(byId.get(id)), placer: placerOf(), origin: at, name: `landmark:${id}` }));
      }
      for (const id of ahead) {
        if (fetched.has(id)) continue;
        fetched.add(id);
        prefetch(listOf(byId.get(id)));
      }
      for (const lm of live.values()) {
        lm.reanchor(at);
        lm.update(t, dt);
      }
      kit?.tick?.(dt);
    },
    dispose() {
      for (const lm of live.values()) lm.dispose();
      live.clear();
      kit?.dispose();
    },
  };
}
