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
// shadow is the picture's, its square round the ship (a ship is LENGTH,
// 0.26, long), its offsets in that square's texels.
//
// stageRenderer(canvas) → a WebGLRenderer on it, clear behind the ship, or
//   null with no WebGL
// stageLighting(scene, renderer, { chart }) → { falcon, show(kind, quality, root),
//   mounted(hull), dispose() }: the dock, or the Falcon's exterior; `root` the stand-in shown
// mountHero(shown, kind, { still, mounted }) : the iconic ship's own
//   model (the X-wing, the Falcon, the RV; the cruiser, built) put over the
//   stand-in `shown` once it has loaded, if still() says it's still the ship
//   shown; mounted(model) then.

import * as THREE from 'three';
import { BUDGETS, budget } from '../../../lib/device';
import { joinPicture } from '../../../lib/three/picture';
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
// freighter to LENGTH, and the key's square (half its side) with it; the
// dock's takes in the ship and its floor disc.
export const EXTERIOR_UNIT = LENGTH / 14.47;
export const SPAN = Object.freeze({ dock: LENGTH * 1.3, exterior: 8 * EXTERIOR_UNIT });

const ORIGIN = new THREE.Vector3();
// The hulls' normals are smoothed across their creases and their detail is
// dense: at the picture's half a texel along the normal the filter's reach
// read as acne across the Falcon's top (17.7% of its pixels darker), at a
// texel and a half it does not. The depth's is the picture's.
export const HULL_OFFSET = Object.freeze({ normal: 1.5 });
// the level a quality row is (its shadow map's size is its own), for the picture's plan
const levelOf = (quality) => Object.keys(BUDGETS).find((k) => BUDGETS[k].shadowMap === quality?.shadowMap) ?? 'high';

export function stageLighting(scene, renderer, { chart = false } = {}) {
  const key = new THREE.DirectionalLight(0xfff1dc, 1);
  scene.add(key, key.target);
  const toward = (a) => new THREE.Vector3(...a).normalize();
  const sky = createStageSky(toward(DOCK.key));
  let picture = null;
  let joined = '';
  let falcon = false;
  // The picture, with its key's shadow round the ship (`span`: its offsets
  // then come in texels of that square, pictureRules.js's keyOffsets). It is
  // joined again only when what it was joined for changes: the level, the
  // visitor's shadows, the dock or the Falcon (each its own square). The
  // chart's small canvas draws at Low's, a 512 map.
  const join = (quality) => {
    const level = chart ? 'low' : levelOf(quality);
    const shadows = Boolean(quality.shadows);
    const want = `${level}|${shadows}|${falcon}`;
    if (want === joined) return;
    picture?.dispose();
    const at = falcon ? EXTERIOR : DOCK;
    picture = joinPicture({ renderer, scene, tier: level, sun: key, sunDir: toward(at.key), dome: { material: sky.material, drawn: 'picture' }, ground: at.ground, shadows, span: falcon ? SPAN.exterior : SPAN.dock, keyOffset: HULL_OFFSET });
    joined = want;
  };
  // (the key turned, the sky's warm side with it, the key's square put round the ship, and the sky baked
  // again into the light in the shade)
  const place = ({ key: at, ground }) => {
    const dir = toward(at);
    sky.aim(dir);
    picture.set({ sunDir: dir, ground });
    picture.follow(ORIGIN, { force: true });
  };
  const cast = (root) =>
    root?.traverseVisible?.((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true;
    });
  const show = (kind, quality = budget(), root = null) => {
    falcon = kind === 'falcon';
    join(quality);
    place(falcon ? EXTERIOR : DOCK);
    // Both previews orbit the camera round the Falcon. Only the fixed hull
    // casts, so its depth map is drawn once, when the model replaces the
    // stand-in; in the dock the ship turns, and its shadow with it.
    Object.assign(renderer.shadowMap, { enabled: key.castShadow && !falcon, autoUpdate: !falcon, needsUpdate: false });
    picture.adopt(scene);
    if (key.castShadow && !falcon) cast(root);
  };
  show(null);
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
      scene.remove(key, key.target);
      Object.assign(renderer.shadowMap, { enabled: false, autoUpdate: true, needsUpdate: false });
    },
  };
}

export function mountHero(shown, kind, { still, mounted }) {
  const hero = heroOf(kind, SHIP_MODELS);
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
