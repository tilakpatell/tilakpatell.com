// The ship on a canvas of its own, the parts the Shipyard's showroom
// (./showroom.js) and the nav map's ship (../chart/shipView.js) share: the
// canvas's renderer, a dock's light, and the real ship put over buildShip's
// stand-in. One place makes the renderer, so there is one to port when a
// canvas beside the world's goes to the runtime (docs/health/RULES.md).
//
// stageRenderer(canvas) → a WebGLRenderer on it, clear behind the ship, or
//   null with no WebGL
// dockLights() → [the sky's, the warm key, the blue fill, the rim from behind]
// stageLighting(scene, renderer, { chart }) → the dock or the Falcon's exterior light
// mountHero(shown, kind, build, { still, mounted }) : the iconic ship's own
//   model (the X-wing, the Falcon, the RV; the cruiser, built) put over the
//   stand-in `shown` once it has loaded, if still() says it's still the ship
//   shown; mounted(model) then. A garage build has none: it is its modules.

import * as THREE from 'three';
import { budget } from '../../../lib/device';
import { disposeTree, quiet } from '../../../lib/three/renderer';
import { heroFile, loadHeroModel } from '../shared/hull';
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

// The exterior was lit in a 14.47-unit frame. The mount reduces the whole
// freighter to LENGTH, including the shadow camera and its normal offset.
export const EXTERIOR_UNIT = LENGTH / 14.47;
function exteriorLights({ shadows, shadowMap }, chart) {
  const key = new THREE.DirectionalLight(0xffe8d1, 4.65);
  key.position.set(3, 6, -13).multiplyScalar(EXTERIOR_UNIT);
  key.castShadow = shadows;
  const span = 8 * EXTERIOR_UNIT;
  Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.4 * EXTERIOR_UNIT, far: 38 * EXTERIOR_UNIT });
  key.shadow.camera.updateProjectionMatrix();
  const side = chart ? Math.min(512, shadowMap) : shadowMap;
  key.shadow.mapSize.set(side, side);
  // Preserve the 4K offsets in shadow texels. A fixed world-space bias
  // leaves dark stippling across sunlit panels on smaller maps.
  const texel = 4096 / side;
  key.shadow.bias = -0.00009 * texel;
  key.shadow.normalBias = 0.006 * EXTERIOR_UNIT * texel;
  key.shadow.radius = 1.3;
  const sky = new THREE.HemisphereLight(0xa2c9ff, 0x929fb9, 0.58);
  const rim = new THREE.DirectionalLight(0x87beff, 3.35);
  rim.position.set(-4, 2.2, 14).multiplyScalar(EXTERIOR_UNIT);
  const bounce = new THREE.DirectionalLight(0xb7dbff, 1.65);
  bounce.position.set(1, -9, -3).multiplyScalar(EXTERIOR_UNIT);
  return [key, sky, rim, bounce];
}

export function stageLighting(scene, renderer, { chart = false } = {}) {
  const dock = dockLights();
  if (chart) for (const light of dock) light.intensity *= 1.5;
  scene.add(...dock);
  let exterior = null;
  const dispose = () => {
    if (!exterior) return;
    scene.remove(...exterior);
    exterior[0].shadow.dispose();
    exterior = null;
    scene.add(...dock);
    renderer.toneMapping = THREE.NoToneMapping;
    Object.assign(renderer.shadowMap, { enabled: false, autoUpdate: true, needsUpdate: false });
  };
  return {
    get falcon() {
      return !!exterior;
    },
    show(kind, build, quality = budget()) {
      dispose();
      if (kind !== 'falcon' || build) return;
      scene.remove(...dock);
      exterior = exteriorLights(quality, chart);
      scene.add(...exterior);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1;
      // Both previews orbit the camera. Only the fixed hull casts, so its
      // depth map is drawn once, when the model replaces the stand-in.
      Object.assign(renderer.shadowMap, { type: THREE.PCFShadowMap, autoUpdate: false });
    },
    mounted(hull) {
      if (!exterior?.[0].castShadow) return;
      hull.traverseVisible((o) => {
        if (o.isMesh) o.castShadow = o.receiveShadow = true;
      });
      renderer.shadowMap.enabled = renderer.shadowMap.needsUpdate = true;
    },
    dispose,
  };
}

export function mountHero(shown, kind, build, { still, mounted }) {
  const hero = heroOf(kind, build, SHIP_MODELS);
  if (!hero) return;
  if (hero.glb)
    loadHeroModel(heroFile(kind, hero.glb))
      .then((m) => {
        if (!m) return;
        dropTransmission(m); // (the Falcon's glass, without its extra pass)
        if (!still() || !shown.mount(shown.dress ? shown.dress(m) : m)) return disposeTree(m);
        mounted(m);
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
