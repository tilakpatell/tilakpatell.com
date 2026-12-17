// An owner’s station staged in the dock, for its scene (home/<id>Scene.js,
// which homeDress.js finds by its name): ./stage.js builds its rooms, takes
// each room’s cube, hands the pool of lights to the room the eye is in and
// draws the floor’s mirror; this stands it where the dock’s bay is (its
// plan’s turn and move), gives what it blocks to the walker, and makes each
// thing it lets you use a spot of the dock’s, so E, the prompt and a touch
// are the dock’s own. A panel of the site’s words (it names its `slot`) and a
// thing the station’s things to do stand a spot at (its `use`) are the plan’s
// own spots (pure, homePlan.js’s things), and left to them.
//
//   createStationScene({ module: () => import(its station.js), stand: { id, TURN, AT, solidsOf }, roomOf(zone), tier, detail?, things, add, stage, keep, load?,
//     models?, stations?, act?, answer?, staging? }) → { ready, update(dt, me), view(camera, more), cube(), noAO(), offers(spot), use(spot),
//     dispose() }
//   own({ ctx, root }) → { update(dt, me) } | null: what the station’s scene keeps moving of its own once the station is
//     built (its ctx, the stage’s: the stamps it lit, the rooms), stepped by update(dt, me); Experience’s docent
//   detail: the quality level in force (lib/device’s `detail`: low, mid, high or ultra), whose row of
//     lib/three/built/roomRules.js the station is built at; `tier` (the renderer’s, where Ultra is high) only where
//     no level is given.  staging: () => import('./stage'), for a test to hand a stage that builds nothing
//   The floor’s mirror is sized to what the renderer draws, before the first frame and whenever that changes
//   (his runner’s resize). A build that fails is said (console.error), what it made is freed and taken out of
//   the dock, and `ready` still resolves: the dock stands, the station dark. Disposed of, everything under its
//   root is freed (geometry, materials, their maps, the lamps’ shadow maps), beyond what the stage frees itself.
//   roomOf: a zone’s name → the plan’s room it is; answer(spot) → what E at one of the plan’s own use spots
//   says ({ say } | undefined), the station’s; act: what a use asks of the camera and the page, beyond the
//   reference’s flights (the dock’s camera is yours)
//   noAO(): what the contact shade leaves out (dockScene.js’s occlusion()); cube(): the hub’s cube, for the ship and
//   who walks to reflect (dockScene.js wears it on them)

import * as THREE from 'three';
import { levelOf } from '../../../../../lib/three/built/roomRules';
import { walkable } from './walk';

// how near a thing you stand to use it: the reference aimed at it from up to `range` metres; on foot in the
// dock you walk up to it
const reachOf = (range) => Math.max(2.6, Math.min(5, range * 0.45));

// everything a station made under its root, freed: geometry, materials and the maps they hold, the lamps’ shadow maps
const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap'];
function freeTree(root) {
  const done = new Set();
  const free = (x) => {
    if (!x || done.has(x)) return;
    done.add(x);
    x.dispose?.();
  };
  root.traverse((o) => {
    free(o.geometry);
    for (const m of [o.material].flat()) {
      if (!m) continue;
      for (const k of MAPS) free(m[k]);
      for (const u of Object.values(m.uniforms ?? {})) if (u?.value?.isTexture) free(u.value);
      free(m);
    }
    if (o.isLight) free(o.shadow?.map), o.dispose?.();
  });
}

// The stage’s walkable and floorY (its own frame) read from the dock’s: the plan’s turn and move undone
// (dock = R(TURN) · own + AT, three’s turn about y). The walk area is the rooms’ floors in the dock’s layout,
// so walkable here is his mask and his blocks alone (./walk.js, everywhere else open); floorY only where the
// module has its own.
const EVERYWHERE = Object.freeze([Object.freeze([-Infinity, Infinity, -Infinity, Infinity])]);
export function groundOf(station, module, { TURN, AT }) {
  const c = Math.cos(TURN);
  const s = Math.sin(TURN);
  const own = (x, z) => {
    const dx = x - AT[0];
    const dz = z - AT[2];
    return [c * dx - s * dz, s * dx + c * dz];
  };
  const lift = AT[1] ?? 0;
  return {
    walkable: (x, z, feet = 0) => {
      const [ox, oz] = own(x, z);
      return walkable(ox, oz, feet - lift, { walk: EVERYWHERE, blocks: station.ctx.blocks, walkMask: module.walkMask });
    },
    floorY: module.floorY
      ? (x, z, feet = 0) => {
          const [ox, oz] = own(x, z);
          return module.floorY(ox, oz, feet - lift) + lift;
        }
      : undefined,
  };
}

export function createStationScene({ module: moduleIn, stand, roomOf, tier, detail = tier, things, add, stage: host, keep, load = null, models = {}, stations = [], act = {}, answer = () => undefined, own = null, staging = () => import('./stage') }) {
  if (!host?.renderer || !host?.scene) return null;
  const root = new THREE.Group();
  root.name = `${stand.id}-station`;
  root.rotation.y = stand.TURN;
  root.position.set(...stand.AT);
  add(root);
  let station = null;
  let gone = false;
  let failed = false;
  let time = 0;
  let since = 0;
  const hots = new Map(); // spot id → the thing it uses
  let mine = null; // (the station’s own extras: own())
  const v = new THREE.Vector3();
  let module = null;
  // (the stage and the station’s rooms fetched once there is a renderer to stage them with: the dock’s rules, which
  // read this file, need neither)
  const ready = Promise.all([staging(), moduleIn()]).then(([{ createStation }, m]) => {
    module = m.default;
    if (gone) return null;
    return createStation({
    renderer: host.renderer,
    scene: host.scene,
    root,
    level: levelOf(detail),
    module,
    load,
    models,
    stations,
    act: { role() {}, stop() {}, fly() {}, card() {}, stations() {}, toast() {}, ...act },
    step: () => new Promise((r) => setTimeout(r, 0)),
    });
  }).then((s) => {
    if (!s) return;
    if (gone) return void s.dispose();
    station = s;
    mine = own?.({ ctx: s.ctx, root }) ?? null;
    // what stands in the way, and what can be used: the walker’s and the dock’s
    things.solids.push(...stand.solidsOf(s.ctx.blocks));
    s.ctx.hots.forEach((h, i) => {
      const hot = h.userData.hot;
      // (a thing to do, or a panel of the site’s words, stands its own spot there: the plan’s, pure)
      if (hot.use || hot.slot) return;
      h.updateWorldMatrix(true, false);
      v.setFromMatrixPosition(h.matrixWorld);
      const room = roomOf(hot.zone);
      const reach = reachOf(hot.range);
      const id = `station-use-${i}`;
      hots.set(id, hot);
      things.spots.push({ id, kind: 'use', room, x: v.x, z: v.z, px: v.x, pz: v.z, reach, slot: null, use: id, verb: 'Use', sign: '', sheet: null });
    });
  }).catch((e) => {
    // (a build that threw: said, and what it left half-made is out of the dock and freed)
    console.error(`[home station] ${stand.id} did not build:`, e);
    failed = true;
    freeTree(root);
    root.clear();
    root.removeFromParent();
  });
  keep({
    dispose: () => {
      station?.dispose();
      freeTree(root);
    },
  });
  // the picture’s size as the renderer draws it, handed to the stage when it changes (the mirror’s is a share of it)
  const drawn = new THREE.Vector2();
  const sized = new THREE.Vector2(-1, -1);
  const fit = () => {
    host.renderer.getDrawingBufferSize(drawn);
    if (drawn.equals(sized)) return;
    sized.copy(drawn);
    station.resize(drawn.x, drawn.y);
  };
  const signOf = (hot) => (typeof hot.label === 'function' ? hot.label() : hot.label);
  return {
    ready,
    update(dt, me) {
      since += dt;
      mine?.update(dt, me);
    },
    // (the frame’s camera once it has its place: the rooms’ clocks, the pool, the lamps’ shadows, the mirror)
    view(camera, more) {
      if (!station || failed) return;
      time += since;
      fit();
      station.frame(Math.min(since, 0.1), time, camera, more);
      since = 0;
    },
    cube: () => (station ? (station.zones[module.hub].env ?? null) : null),
    // the station’s own say on its floor, in the dock’s frame (the walker’s ground): where a walker may stand
    // (his walkMask, his blocks on their own floors) and, for a station with decks or stairs, the floor there;
    // null until it is built
    ground: () => (station && !failed ? groundOf(station, module, stand) : null),
    // what the reference keeps out of its GTAO (its glass, its dust, its sky): the dock's occlusion()
    noAO: () => station?.ctx.noAO ?? null,
    offers(spot) {
      const hot = hots.get(spot.id);
      return hot ? { verb: 'Use', sign: signOf(hot) } : true;
    },
    use(spot) {
      const hot = hots.get(spot.id);
      if (!hot) return answer(spot);
      hot.usedAt = time;
      const said = hot.fn(time);
      return typeof said === 'string' ? { say: said } : { did: true };
    },
    dispose() {
      gone = true;
      root.removeFromParent();
    },
  };
}
