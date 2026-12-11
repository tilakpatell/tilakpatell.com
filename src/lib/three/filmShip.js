// A ship set into a world for a film, in development only: lib/three/film.js’s act('ship'), for the
// films with a ship drawn into the world itself (the arrival films, scripts/arrival-film.mjs). The
// ship is the site’s own model, loaded as the site loads it (gltf.js’s loadGltf), lit by the world’s
// own lights and fog, reflecting the world as a cube taken where the film asks, with landing gear and
// an engine glow of its own (the model has neither). It changes nothing of the world but to add it.
//
//   filmShip({ scene, renderer }) → { act(o) }
//     act({ url }) → Promise: the model loaded and added, hidden till it is posed
//     act({ env: [x, y, z], shine }) → the world taken in a cube there, the ship hidden meanwhile: what
//       its metal reflects, `shine` times as strong (1 by default: the world’s own light)
//     act({ at, heading, pitch, bank, gear, glow }) → the ship posed: `at` the model’s origin, which
//       stands LIFT m over the ground once its gear is down; the angles as lib/cutscene/shot.js has
//       them (three’s 'YXZ'); gear 0 (up) to 1 (down); glow 0 to 1 (its engines)
//     act({ scar: { from, to, width } }) → the furrow a crash ploughs, from → to on flat ground: dark
//       earth laid on it (asked again, the same furrow longer); act({ scar: null }) takes it away
//     act({ remove: true }) → the ship taken away
//   LIFT: metres from the model’s origin down to the gear’s feet

import * as THREE from 'three';
import { CubeRenderTarget } from 'three/webgpu';
import { loadGltf } from './gltf';

export const LIFT = 1.4;

// the gear’s legs, round the hull’s middle (metres in the model’s frame), and the engines’ arc
const LEGS = [
  [6.2, 6.4],
  [-6.2, 6.4],
  [6.2, -6.4],
  [-6.2, -6.4],
];
const ENGINE = { spread: 0.85 }; // (radians either side of the back)

// the hull’s underside over (x, z): a ray from inside it, straight down
function undersideAt(model, x, z, box) {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, box.max.y + 1, z), new THREE.Vector3(0, -1, 0));
  const hits = ray.intersectObject(model, true);
  return hits.length ? hits[hits.length - 1].point.y : box.min.y;
}

function gearOf(model, box) {
  const metal = new THREE.MeshStandardMaterial({ color: 0x34363a, metalness: 0.7, roughness: 0.45 });
  const legs = LEGS.map(([x, z]) => {
    const top = undersideAt(model, x, z, box) + 0.3;
    const group = new THREE.Group();
    group.position.set(x, top, z);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1, 10), metal);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1, 8), metal);
    strut.rotation.z = Math.sign(x) * 0.35;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.28, 14), metal);
    for (const m of [leg, strut, foot]) {
      m.castShadow = true;
      group.add(m);
    }
    return { group, leg, strut, foot, reach: top + LIFT };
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

// the back of the hull’s rim, measured: the height at which a ray from behind reaches furthest back,
// and the disc it is the edge of (as wide as the hull, its back there)
function rimOf(model, box) {
  const ray = new THREE.Raycaster();
  let best = { y: (box.min.y + box.max.y) / 2, z: -Infinity };
  for (let y = box.min.y + 0.2; y < box.max.y; y += 0.2) {
    ray.set(new THREE.Vector3(0, y, box.max.z + 10), new THREE.Vector3(0, 0, -1));
    const hit = ray.intersectObject(model, true)[0];
    if (hit && hit.point.z > best.z + 0.05) best = { y, z: hit.point.z };
  }
  const r = Math.max(box.max.x, -box.min.x);
  return { y: best.y, r, z: (Number.isFinite(best.z) ? best.z : box.max.z) - r };
}

// the sublight engines: a band of light along the back of the rim
function engineOf(rim) {
  const geometry = new THREE.TorusGeometry(rim.r - 0.25, 0.3, 8, 48, ENGINE.spread * 2);
  const material = new THREE.MeshBasicMaterial({ color: 0x9ccfff, transparent: true, opacity: 0, depthWrite: false });
  const band = new THREE.Mesh(geometry, material);
  // (the torus lies in its own xy plane, its arc from +x round: laid flat, the arc’s middle to the back, +z)
  band.rotation.set(Math.PI / 2, 0, Math.PI / 2 - ENGINE.spread);
  band.position.set(0, rim.y, rim.z);
  return {
    band,
    set(k) {
      material.opacity = 0.85 * Math.min(1, Math.max(0, k));
      band.visible = k > 0.01;
    },
  };
}

export function filmShip({ scene, renderer }) {
  let ship = null; // { root, gear, engine, materials }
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
    const engine = engineOf(rimOf(model, box));
    root.add(engine.band);
    root.visible = false;
    scene.add(root);
    ship = { root, gear, engine, materials, box };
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
      const { root, gear, engine } = ship;
      if (o.at) root.position.set(...o.at);
      root.rotation.set(o.pitch ?? 0, o.heading ?? 0, o.bank ?? 0, 'YXZ');
      gear.set(o.gear ?? 0);
      engine.set(o.glow ?? 0);
      root.visible = true;
      root.updateMatrixWorld(true);
      return null;
    },
  };
}
