// A ship set into a world for a film, in development only: lib/three/film.js’s act('ship'), for a
// film with a ship drawn into the world itself. The ship is the site’s own model, loaded as the site
// loads it (gltf.js’s loadGltf), lit by the world’s own lights and fog, reflecting the world as a cube
// taken where the film asks, with landing gear of its own (the model has none). It changes nothing of
// the world but to add it. Its gear (gearOf) is not development’s only: Hogwarts’ live landing wears
// it too (components/hogwarts/world/landing.js).
//
//   filmShip({ scene, renderer }) → { act(o) }
//     act({ url }) → Promise: the model loaded and added, hidden till it is posed
//     act({ env: [x, y, z], shine }) → the world taken in a cube there, the ship hidden meanwhile: what
//       its metal reflects, `shine` times as strong (1 by default: the world’s own light)
//     act({ at, heading, pitch, bank, gear }) → the ship posed: `at` the model’s origin, which
//       stands LIFT m over the ground once its gear is down; the angles as lib/cutscene/shot.js has
//       them (three’s 'YXZ'); gear 0 (up) to 1 (down)
//     act({ scar: { from, to, width } }) → the furrow a crash ploughs, from → to on flat ground: dark
//       earth laid on it (asked again, the same furrow longer); act({ scar: null }) takes it away
//     act({ remove: true }) → the ship taken away
//   LIFT: metres from the model’s origin down to the gear’s feet
//   gearOf(model, box, { legs, floor }) → { legs, set(k) }: the gear, legs in the model’s own frame
//     ([x, z] under its hull, LEGS by default), feet at `floor` (y in that frame, −LIFT by default) once
//     down; set(k) lowers it, 0 up to 1 down (Hogwarts’ landing wears it too, world/landing.js)

import * as THREE from 'three';
import { CubeRenderTarget } from 'three/webgpu';
import { loadGltf } from './gltf';

export const LIFT = 0.5;

// the gear’s legs, short struts under the hull’s deepest part round its middle (metres in the model’s
// frame, the saucer’s middle 4.3 m back of the origin)
const LEGS = [
  [4.2, 6.8],
  [-4.2, 6.8],
  [4.2, -0.6],
  [-4.2, -0.6],
];

// the hull’s underside over (x, z): a ray from inside it, straight down
function undersideAt(model, x, z, box) {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, box.max.y + 1, z), new THREE.Vector3(0, -1, 0));
  const hits = ray.intersectObject(model, true);
  return hits.length ? hits[hits.length - 1].point.y : box.min.y;
}

export function gearOf(model, box, { legs: spots = LEGS, floor = -LIFT } = {}) {
  // (the hull’s own grey, worn metal: the gear is the ship’s, not black posts under it)
  const metal = new THREE.MeshStandardMaterial({ color: 0x8a8d90, metalness: 0.55, roughness: 0.55 });
  const legs = spots.map(([x, z]) => {
    const top = undersideAt(model, x, z, box) + 0.3;
    const group = new THREE.Group();
    group.position.set(x, top, z);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1, 12), metal);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1, 8), metal);
    strut.rotation.z = Math.sign(x) * 0.35;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.24, 16), metal);
    for (const m of [leg, strut, foot]) {
      m.castShadow = true;
      group.add(m);
    }
    return { group, leg, strut, foot, reach: top - floor };
  });
  return {
    legs,
    set(k) {
      for (const g of legs) {
        const l = Math.max(0.05, g.reach * k);
        g.group.visible = k > 0.02;
        g.leg.scale.y = l;
        g.leg.position.y = -l / 2;
        g.strut.scale.y = l * 0.8;
        g.strut.position.set(-Math.sign(g.group.position.x) * l * 0.12, -l * 0.42, 0);
        g.foot.position.y = -l + 0.14;
      }
    },
  };
}

export function filmShip({ scene, renderer }) {
  let ship = null; // { root, gear, materials }
  let cube = null;
  let scar = null;

  const furrow = (o) => {
    if (!o) {
      scar?.removeFromParent();
      scar = null;
      return;
    }
    if (!scar) {
      const material = new THREE.MeshStandardMaterial({ color: 0x3a2a1b, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      scar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
      scar.name = 'film:scar';
      scar.receiveShadow = true;
      scene.add(scar);
    }
    const [a, b] = [new THREE.Vector3(...o.from), new THREE.Vector3(...o.to)];
    const along = new THREE.Vector3().subVectors(b, a);
    const len = Math.max(0.01, along.length());
    scar.position.addVectors(a, b).multiplyScalar(0.5);
    scar.position.y += 0.04;
    // (the plane’s length, its y, laid flat along the furrow: its y to −z, then turned to the way)
    scar.rotation.set(-Math.PI / 2, Math.atan2(-along.x, -along.z), 0, 'YXZ');
    scar.scale.set(o.width ?? 6, len, 1);
    scar.updateMatrixWorld(true);
  };

  const load = async (url) => {
    const asset = await loadGltf(url, { renderer });
    if (!asset) throw new Error(`film ship: ${url} did not load`);
    const model = asset.scene.clone(true);
    const root = new THREE.Group();
    root.name = 'film:ship';
    root.add(model);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const materials = new Set();
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      // (its own copies: the cache’s are the site’s)
      o.material = [].concat(o.material).map((m) => {
        const c = m.clone();
        materials.add(c);
        return c;
      });
      if (o.material.length === 1) o.material = o.material[0];
    });
    const gear = gearOf(model, box);
    for (const l of gear.legs) root.add(l.group);
    root.visible = false;
    scene.add(root);
    ship = { root, gear, materials, box };
    return { box: { min: box.min.toArray(), max: box.max.toArray() } };
  };

  const capture = (at, shine = 1) => {
    const node = Boolean(renderer?.isWebGPURenderer);
    cube ??= node ? new CubeRenderTarget(256) : new THREE.WebGLCubeRenderTarget(256);
    const camera = new THREE.CubeCamera(1, 6000, cube);
    camera.position.set(...at);
    const was = ship?.root.visible;
    if (ship) ship.root.visible = false;
    camera.update(renderer, scene);
    if (ship) ship.root.visible = was;
    // (a node renderer filters a cube for roughness itself; the WebGL one is given it filtered)
    const map = node ? cube.texture : new THREE.PMREMGenerator(renderer).fromCubemap(cube.texture).texture;
    for (const m of ship?.materials ?? []) {
      m.envMap = map;
      m.envMapIntensity = shine;
      m.needsUpdate = true;
    }
  };

  return {
    async act(o = {}) {
      if (o.url) return load(o.url);
      if ('scar' in o) return furrow(o.scar);
      if (o.remove) {
        ship?.root.removeFromParent();
        ship = null;
        return null;
      }
      if (!ship) throw new Error('film ship: posed before it was loaded');
      if (o.env) return capture(o.env, o.shine ?? 1);
      const { root, gear } = ship;
      if (o.at) root.position.set(...o.at);
      root.rotation.set(o.pitch ?? 0, o.heading ?? 0, o.bank ?? 0, 'YXZ');
      gear.set(o.gear ?? 0);
      root.visible = true;
      root.updateMatrixWorld(true);
      return null;
    },
  };
}
