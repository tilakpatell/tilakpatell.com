// The ship on a canvas of its own, the parts the Shipyard's showroom
// (./showroom.js) and the nav map's ship (../chart/shipView.js) share: the
// canvas's renderer, its light, and the real ship put over buildShip's
// stand-in. One place makes the renderer, so there is one to port when a
// canvas beside the world's goes to the runtime (docs/health/RULES.md).
//
// The light is the one picture's (lib/three/picture.js): one key, the sky
// (./stageSky.js, never drawn: the canvas stays clear) as the only light in
// the shade, the film at the one exposure. No fill, rim, bounce or
// hemisphere. The dock's key is high over the ship's left shoulder; the
// Falcon's comes from ahead on its exterior's bearing, 35° up. The key's
// shadow is framed here, round the ship at its own scale (a ship is LENGTH,
// 0.26, long, where the picture's own key frames a world in metres).
//
// stageRenderer(canvas) → a WebGLRenderer on it, clear behind the ship, or
//   null with no WebGL
// stageLighting(scene, renderer, { chart }) → { falcon, show(kind, build, quality, root),
//   mounted(hull), dispose() }: the dock, or the Falcon's exterior; `root` the stand-in shown
// mountHero(shown, kind, build, { still, mounted }) : the iconic ship's own
//   model (the X-wing, the Falcon, the RV; the cruiser, built) put over the
//   stand-in `shown` once it has loaded, if still() says it's still the ship
//   shown; mounted(model) then. A garage build has none: it is its modules.

import * as THREE from 'three';
import { budget } from '../../../lib/device';
import { joinPicture } from '../../../lib/three/picture';
import { BACK } from '../../../lib/three/pictureKey';
import { disposeTree, quiet } from '../../../lib/three/renderer';
import { heroFile, loadHeroModel } from '../shared/hull';
import { dropTransmission } from '../../../lib/three/glass';
import { CREW_INK, LENGTH, SHIP_MODELS } from '../shipModels';
import { heroOf } from './showroomRules';
import { createStageSky } from './stageSky';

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

// where the key stands (toward it) and what is under the ship
export const DOCK = Object.freeze({ key: [-1.5, 2.2, 1.6], ground: 0x141a26 });
// (the Falcon's exterior's bearing, raised from its 24° to 35°: at 24° the air took the key to 1.76 and the
// hull read blue-grey; 35° keeps the raking light that models its panels. falcon/exterior.js takes the same
// key when it joins the one picture)
export const EXTERIOR = Object.freeze({ key: [3, 9.34, -13], ground: 0x929fb9 });

// The exterior was lit in a 14.47-unit frame. The mount reduces the whole
// freighter to LENGTH, including the shadow's square and its normal offset.
export const EXTERIOR_UNIT = LENGTH / 14.47;
const SPAN = { dock: LENGTH * 1.3, exterior: 8 * EXTERIOR_UNIT };

// the key's shadow round the ship: its square, its depth either side of the ship along the key's ray
// (the key stands BACK off, where the picture puts it), and its offsets held in shadow texels
export function frameShadow(key, { shadows, shadowMap }, chart, span) {
  key.castShadow = Boolean(shadows);
  const cam = key.shadow.camera;
  Object.assign(cam, { left: -span, right: span, top: span, bottom: -span, near: BACK - span * 2, far: BACK + span * 2 });
  cam.updateProjectionMatrix();
  const side = chart ? Math.min(512, shadowMap) : shadowMap;
  if (key.shadow.mapSize.x !== side) {
    key.shadow.map?.dispose();
    key.shadow.map = null;
    key.shadow.mapSize.set(side, side);
  }
  // Preserve the 4K offsets in shadow texels. A fixed world-space bias
  // leaves dark stippling across sunlit panels on smaller maps.
  const texel = 4096 / side;
  key.shadow.bias = -0.00009 * texel;
  key.shadow.normalBias = 0.006 * EXTERIOR_UNIT * texel;
  key.shadow.radius = 1.3;
}

export function stageLighting(scene, renderer, { chart = false } = {}) {
  const key = new THREE.DirectionalLight(0xfff1dc, 1);
  scene.add(key, key.target);
  const toward = (a) => new THREE.Vector3(...a).normalize();
  const sky = createStageSky(toward(DOCK.key));
  const picture = joinPicture({ renderer, scene, tier: budget().tier, sun: key, sunDir: toward(DOCK.key), dome: { material: sky.material, drawn: 'picture' }, ground: DOCK.ground, shadows: false });
  let falcon = false;
  // (the key turned, the sky's warm side with it, and the sky baked again into the light in the shade)
  const place = ({ key: at, ground }) => {
    const dir = toward(at);
    sky.aim(dir);
    picture.set({ sunDir: dir, ground });
    picture.follow(null, { force: true });
  };
  const cast = (root) =>
    root?.traverseVisible?.((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true;
    });
  const show = (kind, build, quality = budget(), root = null) => {
    falcon = kind === 'falcon' && !build;
    place(falcon ? EXTERIOR : DOCK);
    frameShadow(key, quality, chart, falcon ? SPAN.exterior : SPAN.dock);
    // Both previews orbit the camera round the Falcon. Only the fixed hull
    // casts, so its depth map is drawn once, when the model replaces the
    // stand-in; in the dock the ship turns, and its shadow with it.
    Object.assign(renderer.shadowMap, { type: THREE.PCFShadowMap, enabled: key.castShadow && !falcon, autoUpdate: !falcon, needsUpdate: false });
    picture.adopt(scene);
    if (key.castShadow && !falcon) cast(root);
  };
  show(null, null);
  return {
    get falcon() {
      return falcon;
    },
    show,
    mounted(hull) {
      picture.adopt(scene);
      if (!key.castShadow) return;
      cast(hull);
      renderer.shadowMap.enabled = renderer.shadowMap.needsUpdate = true;
    },
    dispose() {
      picture.dispose();
      sky.dispose();
      key.shadow.dispose();
      scene.remove(key, key.target);
      Object.assign(renderer.shadowMap, { enabled: false, autoUpdate: true, needsUpdate: false });
    },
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
