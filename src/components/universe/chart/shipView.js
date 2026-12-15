// The ship on the nav map: the one you fly, as you've fitted it. The same
// buildShip the map flies and the Shipyard's showroom shows (the crew's own
// model over its stand-in, or your garage build, in your paint, with your
// parts bolted on: shipyard/shipStage.js), on a small clear canvas of its
// own over the chart, under the dock's light, seen from where the chart's
// camera is. Drawn again only when it has turned, leaned, changed size or
// been refitted: never on a frame of its own.
//
// createShipView(canvas) → { show({ kind, build, loadout }), pose({ angle,
//   pitch, bank, driving }), size(px), dispose() } | null (no WebGL)
//   show: the ship and what's fitted to it (a new hull or build is a new
//     ship, a new paint or part a new outfit on the same one)
//   pose: `angle` the way its nose points on the page before the chart is
//     tipped, in radians from across it round toward down it
//     (shipShapes.js's planeAngle), `pitch` the chart's own (0 straight
//     down), `bank` its lean, + to starboard, `driving` its engines up
//   size: the canvas's side in px; the ship is SPAN of it long
//   lost(): whether the browser has taken its context back
// keptShipView() → { canvas, view } | null: the page's one ship view, made the
//   first time the map asks and kept while the map is shut, so its context
//   and the shaders its first frame compiled are there for the next opening
//   (a new context compiles every program again: most of what the map's
//   opening waited on). Made again when the browser took its context back.
// SPAN: how much of the canvas's side the ship's length takes (the rest is
//   room for its wings, its parts and a lean, turned any way)

import * as THREE from 'three';
import { pixelRatio } from '../../../lib/device';
import { releaseContext } from '../../../lib/three/renderer';
import { LENGTH, buildShip } from '../shipModels';
import { paintById } from '../paint';
import { writeBuild } from '../shipyard/build';
import { mountHero, stageLighting, stageRenderer } from '../shipyard/shipStage';

export const SPAN = 0.5;

export function createShipView(canvas) {
  const renderer = stageRenderer(canvas);
  if (!renderer) return null;
  const scene = new THREE.Scene();
  const lights = stageLighting(scene, renderer, { chart: true });
  // (from straight above, up the page is −z: the chart's own north)
  const half = LENGTH / SPAN / 2;
  const camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, LENGTH * 40);
  camera.up.set(0, 0, -1);
  const turn = new THREE.Group(); // its heading on the chart's plane
  const roll = new THREE.Group(); // its lean about its nose
  const orbit = new THREE.Quaternion();
  turn.add(roll);
  scene.add(turn);

  let model = null;
  let shownKey = null;
  let gone = false;
  let side = 0;
  let at = { angle: 0, pitch: 0, bank: 0, driving: false };
  const t0 = performance.now();
  const draw = () => {
    if (gone || !model || !side) return;
    const d = LENGTH * 12;
    camera.position.set(0, Math.cos(at.pitch) * d, Math.sin(at.pitch) * d);
    camera.lookAt(0, 0, 0);
    // (the ship's nose is −z: turned so it points `angle` round the page, then leaned about it)
    turn.rotation.y = -(at.angle + Math.PI / 2);
    roll.rotation.z = -at.bank;
    // Keep the Falcon and its shadow still. The camera's inverse turn
    // shows the same heading and bank relative to the chart's north.
    if (lights.falcon) {
      orbit.copy(turn.quaternion).multiply(roll.quaternion).invert();
      camera.position.applyQuaternion(orbit);
      camera.quaternion.premultiply(orbit);
      turn.rotation.y = roll.rotation.z = 0;
    }
    model.setThrottle?.(at.driving ? 1 : 0.25);
    model.update((performance.now() - t0) / 1000);
    renderer.render(scene, camera);
  };

  return {
    show({ kind, build = null, loadout = null }) {
      if (gone || !kind) return;
      const k = `${kind}|${build ? writeBuild(build).join(',') : 'stock'}`;
      if (k !== shownKey) {
        if (model) {
          model.group.removeFromParent();
          model.dispose();
        }
        const shown = buildShip(kind, {}, { build });
        shown.group.scale.setScalar(1 / shown.size); // (the chart's mark is one ship length across, whatever the ship's size on the map)
        model = shown;
        roll.add(shown.group);
        shownKey = k;
        lights.show(kind, build, undefined, shown.group);
        mountHero(shown, kind, build, {
          still: () => !gone && model === shown,
          mounted: (hull) => {
            lights.mounted(hull);
            draw();
          },
        });
      }
      if (loadout) {
        model.paint(paintById(loadout.paint));
        model.outfit(loadout);
      }
      draw();
    },
    pose(next) {
      at = { ...at, ...next };
      draw();
    },
    size(px) {
      const s = Math.max(8, Math.round(px));
      if (s === side) return;
      side = s;
      renderer.setPixelRatio(pixelRatio(2));
      renderer.setSize(s, s, false);
      draw();
    },
    lost() {
      return gone || renderer.getContext().isContextLost();
    },
    dispose() {
      gone = true;
      model?.dispose();
      model = null;
      lights.dispose();
      renderer.dispose();
      releaseContext(renderer);
    },
  };
}

let kept = null;
export function keptShipView(doc = document) {
  if (kept && !kept.view.lost()) return kept;
  kept?.view.dispose();
  kept = null;
  const canvas = doc.createElement('canvas');
  const view = createShipView(canvas);
  if (view) kept = { canvas, view };
  return kept;
}
