// The Projects station’s own scene (homeDress.js finds it by its name): the
// owner’s reference station, staged in the dock. home/station/stage.js
// builds its rooms, takes each room’s cube, hands the pool of lights to the
// room the eye is in and draws the floor’s mirror; this stands it where the
// dock’s bay is (home/station/plan.js’s turn and move), gives what it blocks
// to the walker, and makes each thing it lets you use a spot of the dock’s,
// so E, the prompt and a touch are the dock’s own.
//
// createScene({ tier, things, add, stage: { renderer, scene }, keep }) → { ready, update(dt, me), view(camera, more),
//   cube(), noAO(), offers(spot), use(spot), dispose() }
//   noAO(): what the contact shade leaves out (dockScene.js’s occlusion())
//   cube(): the hangar’s cube, for the ship and who walks to reflect (dockScene.js wears it on them)

import * as THREE from 'three';
import { levelOf } from '../../../../lib/three/built/roomRules';
import { createStation } from './station/stage';
import { AT, TURN, solidsOf } from './station/plan';

// how near a thing you stand to use it: the reference aimed at it from up to `range` metres; on foot in the
// dock you walk up to it
const reachOf = (range) => Math.max(2.6, Math.min(5, range * 0.45));

export function createScene({ tier, things, add, stage: host, keep }) {
  if (!host?.renderer || !host?.scene) return null;
  const root = new THREE.Group();
  root.name = 'projects-station';
  root.rotation.y = TURN;
  root.position.set(...AT);
  add(root);
  let station = null;
  let gone = false;
  let time = 0;
  let since = 0;
  const hots = new Map(); // spot id → the thing it uses
  const v = new THREE.Vector3();
  const ready = createStation({
    renderer: host.renderer,
    scene: host.scene,
    root,
    level: levelOf(tier),
    // (what a use asks of the camera, the reference’s flights: the dock’s camera is yours)
    act: { role() {}, stop() {}, fly() {} },
    step: () => new Promise((r) => setTimeout(r, 0)),
  }).then((s) => {
    if (gone) return void s.dispose();
    station = s;
    // what stands in the way, and what can be used: the walker’s and the dock’s
    things.solids.push(...solidsOf(s.ctx.blocks));
    s.ctx.hots.forEach((h, i) => {
      const hot = h.userData.hot;
      h.updateWorldMatrix(true, false);
      v.setFromMatrixPosition(h.matrixWorld);
      const id = `station-use-${i}`;
      hots.set(id, hot);
      things.spots.push({ id, kind: 'use', room: hot.zone === 'hangar' ? 'bay' : hot.zone, x: v.x, z: v.z, px: v.x, pz: v.z, reach: reachOf(hot.range), slot: null, use: id, verb: 'Use', sign: '', sheet: null });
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
    cube: () => station?.zones.hangar.env ?? null,
    // what the reference keeps out of its GTAO (its glass, its dust, its sky): the dock's occlusion()
    noAO: () => station?.ctx.noAO ?? null,
    offers(spot) {
      const hot = hots.get(spot.id);
      return hot ? { verb: 'Use', sign: signOf(hot) } : false;
    },
    use(spot) {
      const hot = hots.get(spot.id);
      if (!hot) return false;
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
