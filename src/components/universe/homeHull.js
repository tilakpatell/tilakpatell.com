// A home station's own hull as its bay on the map: for a station that lands
// its ships in its own hangar (places/homeBays.js's ownBay), the hull the
// station's inside is built in (its home/station/<id>/exterior.js) hangs under it in
// the bay's place, its true size (METRE a metre), so the run in goes into
// the same door the landing then comes through (places/hangarRun.js). Its
// middle is under the station's on a mast where the old bay hung, its door where
// homeBays.js's ownDoorAt says, and it turns toward you as the old bay did,
// about the station's axis, held while a ship docks or launches.
//
// It is built the first time you come within NEAR_BUILD of it: the kit's
// painted surfaces at the level's size (lib/three/built/roomRules.js), made
// ahead as WebP and decoded off the main thread (hullSurfaces.js), its
// library and the exterior, imported then, so the map's bundle does not
// carry them, and built a step a frame (hullSteps.js: a surface a frame, the
// pieces, their programs compiled off the frame, then shown). Until then, and where the page has no canvas, a plain box its
// size stands in. Its materials are the kit's own, lit by the map's light
// and sky as anything else there is: no room's cube (that is the inside's).
//
//   buildHomeHull(p, u, own, { tier, renderer, prepare }) → homeBay.js's shape: { group, hold(on), face(yaw), yaw(),
//     mouth(), film(), tick(t, camera), dispose() }

import * as THREE from 'three';
import { METRE } from './foot';
import { mouthAt, ownDoorAt } from './places/homeBays';
import { createSteps } from './hullSteps';
import { bakedPaint, loadBaked } from './hullSurfaces';

// each owner’s station’s hull, fetched as you come near (its module’s `stand` says where it stands in the dock’s frame)
const EXTERIORS = Object.freeze({
  projects: () => import('./places/home/station/projects/exterior'),
  home: () => import('./places/home/station/home/exterior'),
});

const TURN_RATE = 1.2; // (the old bay's turn toward the camera, stations.js's faceCamera)
const NEAR = 1.7; // hull lengths: nearer than this it doesn't turn to face the camera
const NEAR_BUILD = 60; // hull lengths: nearer than this it is built (about seven kilometres)

export function buildHomeHull(p, u, own, { tier = 'high', renderer = null, prepare = null } = {}) {
  const s = u.size;
  const group = new THREE.Group();
  group.name = `home-hull-${u.id}`;
  p.group.add(group);
  const door = ownDoorAt(own, s);
  const d = own.berth.door;
  const all = own.hull.solid;
  const bound = (k, f) => f(...all.map((b) => b[k]));
  const box = { x0: bound('x0', Math.min), x1: bound('x1', Math.max), y0: bound('y0', Math.min), y1: bound('y1', Math.max), z0: bound('z0', Math.min), z1: bound('z1', Math.max) };
  const length = (box.z1 - box.z0) * METRE;

  // the hull's frame: metres, the dock's, its door's middle at `door` (the dock's +z out of the door is the face)
  const hull = new THREE.Group();
  hull.position.set(...door);
  hull.scale.setScalar(METRE);
  group.add(hull);
  const dock = new THREE.Group();
  dock.position.set(-d.x, -d.y, -d.z);
  hull.add(dock);

  // the mast, from the station's underside down to the hull's roof (over the hull's middle, the station's axis)
  const roof = door[1] + (box.y1 - d.y) * METRE;
  const top = -0.5 * s;
  const mastMat = new THREE.MeshStandardMaterial({ color: u.palette.dark, metalness: 0.6, roughness: 0.45 });
  const mastGeo = new THREE.CylinderGeometry(s * 0.007, s * 0.01, Math.max(0.01, top - roof), 16);
  const mast = new THREE.Mesh(mastGeo, mastMat);
  mast.position.y = (top + roof) / 2;
  group.add(mast);

  // a plain box the hull's size until it is built
  const standMat = new THREE.MeshStandardMaterial({ color: u.palette.base, metalness: 0.5, roughness: 0.55 });
  const standGeo = new THREE.BoxGeometry(box.x1 - box.x0, box.y1 - box.y0, box.z1 - box.z0);
  const stand = new THREE.Mesh(standGeo, standMat);
  stand.position.set((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2, (box.z0 + box.z1) / 2);
  dock.add(stand);

  let made = null; // { maps, L, ticks }
  let making = false;
  let gone = false;
  let steps = null; // (the build a step a frame: hullSteps.js)
  let bitmaps = null; // (its surfaces' decoded files, closed with it)
  const make = () => {
    if (making || typeof document === 'undefined') return;
    making = true;
    Promise.all([import('../../lib/three/built/maps'), import('../../lib/three/built/library'), import('../../lib/three/built/roomRules'), (EXTERIORS[u.id] ?? EXTERIORS.projects)()])
      // (its surfaces made ahead, fetched and decoded off the main thread: hullSurfaces.js; one not baked is painted)
      .then((mods) => {
        const level = mods[2].levelOf(tier);
        const sizes = (name) => mods[0].sizeOf(name, { tex: level.tex, deck: level.deck });
        return (typeof createImageBitmap === 'function' ? loadBaked(mods[3].SURFACES ?? [], sizes) : Promise.resolve(new Map())).then((baked) => [...mods, baked]);
      })
      .then(([{ createMaps, SURFACES: RECIPES }, { createLibrary }, { levelOf }, { buildExterior, SURFACES = [] }, baked]) => {
        if (gone) {
          for (const b of baked.values()) for (const x of [b.colour, b.normal, b.orm]) x.close?.();
          return;
        }
        const level = levelOf(tier);
        bitmaps = baked;
        const maps = createMaps({ tex: level.tex, deck: level.deck, grain: 512, renderer, paint: bakedPaint(baked, (name, size) => RECIPES[name].paint(size)) });
        const L = createLibrary(maps);
        const ref = new THREE.Group();
        ref.rotation.y = own.stand?.turn ?? Math.PI;
        ref.position.set(...(own.stand?.at ?? [0, 0, 0]));
        const ctx = { L, T: new Proxy({}, { get: (_, name) => maps.of(name) }), zones: { ext: { group: ref, tick: [] } }, noAO: [], noProbe: [] };
        // (each of its surfaces painted on a frame of its own, then built, its programs compiled off the frame, then
        // shown: all at once it held one frame 260 ms at Low and 410 at Ultra)
        // (a surface's textures sent to the chip on a frame of their own, the grain with the first: drawn first, all
        // sixteen went in the one frame)
        let grain = false;
        const send = (t) => t && renderer.initTexture(t);
        steps = createSteps(SURFACES, {
          paint: (name) => maps.of(name),
          upload: renderer?.initTexture
            ? (name) => {
                const s = maps.of(name);
                for (const t of [s.map, s.normalMap, s.orm, s.alphaMap]) send(t);
                if (grain) return;
                grain = true;
                send(maps.grain());
              }
            : null,
          build: () => buildExterior(ctx),
          // (the map's own warm, `prepare` (scene.js): the house look and the space light's finish put on, then its
          // programs made for the buffer the map draws into; three's compileAsync, with neither, made others, and the
          // hull's own were made on its first frame and again as the look came on)
          compile: prepare ? () => prepare(ref) : null,
          show: () => {
            if (gone) return;
            dock.remove(stand);
            dock.add(ref);
            made = { maps, L, ticks: ctx.zones.ext.tick, ref };
          },
        });
        made = { maps, L, ticks: [], ref }; // (freed with the hull even before it is shown)
      })
      .catch(() => {
        making = false; // (tried again as you come nearer)
      });
  };

  let held = false;
  let last = null;
  const at = new THREE.Vector3();
  return {
    group,
    hold(on) {
      held = Boolean(on);
    },
    face(yaw) {
      group.rotation.y = yaw;
      held = true;
    },
    yaw: () => group.rotation.y,
    // its door where the map draws it (homeBays.js's mouthAt, the same sums)
    mouth() {
      return mouthAt(p.group.position.toArray(), s, group.rotation.y, own);
    },
    // (its door is a field, always open: no blast doors, no lamps to turn)
    film() {},
    tick(t, camera) {
      if (steps && !steps.shown() && !gone) steps.step();
      const dt = last === null ? 0 : Math.min(0.1, Math.max(0, t - last));
      last = t;
      for (const f of made?.ticks ?? []) f(t, dt);
      if (!camera || !p.group.parent) return;
      camera.getWorldPosition(at);
      p.group.worldToLocal(at);
      const far = Math.hypot(at.x - door[0], at.y - door[1], at.z - door[2]) / length;
      if (far < NEAR_BUILD) make();
      if (held || far < NEAR) return;
      const want = Math.atan2(at.x, at.z);
      const k = Math.atan2(Math.sin(want - group.rotation.y), Math.cos(want - group.rotation.y));
      group.rotation.y += k * (dt > 0 ? 1 - Math.exp(-TURN_RATE * dt) : 0);
    },
    dispose() {
      gone = true;
      group.removeFromParent();
      for (const x of [mastMat, mastGeo, standMat, standGeo]) x.dispose();
      // (the exterior's own merged pieces; its materials are the library's)
      dock.traverse((o) => o.geometry?.dispose());
      if (made?.ref && !made.ref.parent) made.ref.traverse((o) => o.geometry?.dispose());
      made?.maps.dispose();
      made?.L.dispose();
      for (const b of bitmaps?.values() ?? []) for (const x of [b.colour, b.normal, b.orm]) x.close?.();
    },
  };
}

