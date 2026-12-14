// The ship on a canvas of its own, the parts the Shipyard's showroom
// (./showroom.js) and the nav map's ship (../chart/shipView.js) share: the
// canvas's renderer, a dock's light, and the real ship put over buildShip's
// stand-in. One place makes the renderer, so there is one to port when a
// canvas beside the world's goes to the runtime (docs/health/RULES.md).
//
// stageRenderer(canvas) → a WebGLRenderer on it, clear behind the ship, or
//   null with no WebGL
// dockLights() → [the sky's, the warm key, the blue fill, the rim from behind]
// mountHero(shown, kind, build, { still, mounted }) : the iconic ship's own
//   model (the X-wing, the Falcon, the RV; the cruiser, built) put over the
//   stand-in `shown` once it has loaded, if still() says it's still the ship
//   shown; mounted() then. A garage build has none: it is its modules.

import * as THREE from 'three';
import { disposeTree, quiet } from '../../../lib/three/renderer';
import { cloneScene, loadGLTF } from '../../../lib/three/gltfCache';
import { dropTransmission } from '../../../lib/three/glass';
import { CREW_INK, LENGTH, SHIP_MODELS } from '../shipModels';
import { heroOf } from './showroomRules';

export function stageRenderer(canvas) {
  let renderer;
  try {
    renderer = quiet(new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }));
  } catch {
    return null;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

export function dockLights() {
  const key = new THREE.DirectionalLight(0xfff6e8, 2.2);
  key.position.set(-1.5, 2.2, 1.6);
  const fill = new THREE.DirectionalLight(0x7cc8ff, 0.8);
  fill.position.set(1.8, 0.4, 1.2);
  const rim = new THREE.DirectionalLight(0xbfd8ff, 1.6);
  rim.position.set(0.6, 1.2, -2.2);
  return [new THREE.HemisphereLight(0xdfe8ff, 0x1a2030, 0.9), key, fill, rim];
}

export function mountHero(shown, kind, build, { still, mounted }) {
  const hero = heroOf(kind, build, SHIP_MODELS);
  if (!hero) return;
  if (hero.glb)
    loadGLTF(hero.glb)
      .then((g) => {
        const m = g && cloneScene(g);
        if (!m) return;
        dropTransmission(m); // (the Falcon's glass, without its extra pass)
        if (!still() || !shown.mount(shown.dress ? shown.dress(m) : m)) return disposeTree(m);
        mounted();
        return undefined;
      })
      .catch(() => {});
  else
    import('../../rickmorty/cruiser3d')
      .then((mod) => mod.buildCruiser({ ink: LENGTH / 2.7, crewInk: CREW_INK, fine: true }))
      .then((c) => {
        if (!c) return;
        if (!still() || !shown.mount(c.group, { update: c.update, drive: c.drive, dispose: c.dispose, ownGlow: true, tint: c.tint, setLooks: c.setLooks })) {
          c.dispose();
          disposeTree(c.group);
          return;
        }
        mounted();
      })
      .catch(() => {});
}
