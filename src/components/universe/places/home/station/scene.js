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
//   createStationScene({ module: () => import(its station.js), stand: { id, TURN, AT, solidsOf }, roomOf(zone), tier, things, add, stage, keep, load?,
//     models?, stations?, act?, answer? }) → { ready, update(dt, me), view(camera, more), cube(), noAO(), offers(spot), use(spot),
//     dispose() }
//   roomOf: a zone’s name → the plan’s room it is; answer(spot) → what E at one of the plan’s own use spots
//   says ({ say } | undefined), the station’s; act: what a use asks of the camera and the page, beyond the
//   reference’s flights (the dock’s camera is yours)
//   noAO(): what the contact shade leaves out (dockScene.js’s occlusion()); cube(): the hub’s cube, for the ship and
//   who walks to reflect (dockScene.js wears it on them)

import * as THREE from 'three';
import { levelOf } from '../../../../../lib/three/built/roomRules';

// how near a thing you stand to use it: the reference aimed at it from up to `range` metres; on foot in the
// dock you walk up to it
const reachOf = (range) => Math.max(2.6, Math.min(5, range * 0.45));

export function createStationScene({ module: moduleIn, stand, roomOf, tier, things, add, stage: host, keep, load = null, models = {}, stations = [], act = {}, answer = () => undefined }) {
  if (!host?.renderer || !host?.scene) return null;
  const root = new THREE.Group();
  root.name = `${stand.id}-station`;
  root.rotation.y = stand.TURN;
  root.position.set(...stand.AT);
  add(root);
  let station = null;
  let gone = false;
  let time = 0;
  let since = 0;
  const hots = new Map(); // spot id → the thing it uses
  const v = new THREE.Vector3();
  let module = null;
  // (the stage and the station’s rooms fetched once there is a renderer to stage them with: the dock’s rules, which
  // read this file, need neither)
  const ready = Promise.all([import('./stage'), moduleIn()]).then(([{ createStation }, m]) => {
    module = m.default;
    if (gone) return null;
    return createStation({
    renderer: host.renderer,
    scene: host.scene,
    root,
    level: levelOf(tier),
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
  });
  keep({ dispose: () => station?.dispose() });
  const signOf = (hot) => (typeof hot.label === 'function' ? hot.label() : hot.label);
  return {
    ready,
    update(dt) {
      since += dt;
    },
    // (the frame’s camera once it has its place: the rooms’ clocks, the pool, the lamps’ shadows, the mirror)
    view(camera, more) {
      if (!station) return;
      time += since;
      station.frame(Math.min(since, 0.1), time, camera, more);
      since = 0;
    },
    cube: () => (station ? (station.zones[module.hub].env ?? null) : null),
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
