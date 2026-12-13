// A ship set into a world for a film, in development only: lib/three/film.js’s act('ship'), for a
// film with a ship drawn into the world itself. The ship is the site’s own model, loaded as the site
// loads it (gltf.js’s loadGltf), lit by the world’s own lights and fog, reflecting the world as a cube
// taken where the film asks, with landing gear of its own (the model has none). It changes nothing of
// the world but to add it.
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
//   LIFT, gearOf: the gear, from ./shipGear.js (the live landings wear it too)

import * as THREE from 'three';
import { CubeRenderTarget } from 'three/webgpu';
import { loadGltf } from './gltf';
import { gearOf } from './shipGear';

export { LIFT, gearOf } from './shipGear';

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
