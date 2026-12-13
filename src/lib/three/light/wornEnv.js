// What a metal reflects where the scene’s environment is not its own: a
// little scene of the place round it, made into an environment once and
// worn per material, so the rest of the scene (and `scene.environment`,
// which another part of the world may own) is never touched. A metal with
// nothing to reflect is black.
//
// Either renderer: the caller hands in its own PMREMGenerator (three’s for
// the classic renderer, three/webgpu’s for the node renderer), so this file
// pulls neither into the other’s bundle. Knows no world.
//
//   bakeEnv(renderer, scene, { PMREMGenerator, sigma, near, far }) → texture | null
//     the scene filtered once; the texture’s dispose() frees the target it was made in.
//     The scene is the caller’s: baked again as it changes, freed by them
//   roomScene({ walls, warm, windows }) → { scene, dispose() }: a dark room, warm spots up high
//     where candles or lamps hang, cold windows down its sides
//   openScene({ sky, radius }) → { scene, set({ ground, fronts, windows }), dispose() }: out of doors,
//     a ground below, a ring of fronts round the eye with lit windows in them, under `sky` (a mesh of
//     the caller’s, drawn here at `radius`, kept and never freed here); colours linear [r, g, b]
//   wearEnv(materials, texture, k, worn?) → how many took it; with `worn` (a Map) each one’s own
//     envMap and envMapIntensity kept the first time, for shedEnv(worn) to give back
//   groundLight({ key, hemi }) / sideLight({ key, hemi }) → linear irradiance [r, g, b] on a face
//     turned up / a wall facing any way round, under a key (colour, intensity, dir) and a
//     hemisphere (sky, ground, intensity), as three lights them; lambert(albedo, e) → its radiance
//
// The sums are proved in proofs/Proofs/WornEnv.lean.

import * as THREE from 'three';

export function bakeEnv(renderer, scene, { PMREMGenerator, sigma = 0.02, near = 0.1, far = 100 } = {}) {
  if (!renderer || !scene || !PMREMGenerator) return null;
  const pmrem = new PMREMGenerator(renderer);
  try {
    const rt = pmrem.fromScene(scene, sigma, near, far);
    // (the texture is its render target’s: let go of alone, the target stayed, three megabytes a time)
    const tex = rt.texture;
    tex.dispose = () => rt.dispose();
    return tex;
  } catch {
    return null;
  } finally {
    pmrem.dispose();
  }
}

const freeAll = (scene, keep = null) =>
  scene.traverse((o) => {
    if (o === keep) return;
    o.geometry?.dispose();
    o.material?.dispose();
  });

export function roomScene({ warm = '#ffb46a', windows = '#3a4a70', walls = '#2a221c' } = {}) {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(20, 12, 40), new THREE.MeshBasicMaterial({ color: walls, side: THREE.BackSide })));
  const spot = new THREE.MeshBasicMaterial({ color: new THREE.Color(warm).multiplyScalar(4) });
  const ball = new THREE.SphereGeometry(0.6, 8, 6);
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(ball, spot);
    m.position.set(((i * 7) % 9) - 4, 4 + (i % 3), ((i * 13) % 34) - 17);
    scene.add(m);
  }
  const win = new THREE.MeshBasicMaterial({ color: new THREE.Color(windows).multiplyScalar(1.5) });
  const pane = new THREE.PlaneGeometry(2, 5);
  for (const x of [-9.9, 9.9])
    for (let z = -15; z <= 15; z += 6) {
      const m = new THREE.Mesh(pane, win);
      m.position.set(x, 3, z);
      m.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2;
      scene.add(m);
    }
  return { scene, dispose: () => freeAll(scene) };
}

// the ring: how far out the fronts stand, how high, and how many windows round it in how many rows
export const OPEN = { fronts: 22, tall: 9, eye: 1.6, windows: 28, rows: 2 };

export function openScene({ sky = null, radius = 80 } = {}) {
  const scene = new THREE.Scene();
  let held = null;
  if (sky) {
    // (the caller’s own sky, at a size the cube’s far plane takes in; its material read as it is now)
    held = new THREE.Mesh(sky.geometry, sky.material);
    sky.geometry.computeBoundingSphere?.();
    const r = sky.geometry.boundingSphere?.radius || radius;
    held.scale.setScalar(radius / r);
    held.renderOrder = -10;
    held.frustumCulled = false;
    scene.add(held);
  }
  const ground = new THREE.MeshBasicMaterial();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.98, 32), ground);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -OPEN.eye;
  scene.add(floor);
  const front = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(OPEN.fronts, OPEN.fronts, OPEN.tall, 32, 1, true), front);
  ring.position.y = OPEN.tall / 2 - OPEN.eye;
  scene.add(ring);
  // the windows: one instanced draw, each just inside the fronts and facing the eye, a row on the
  // ground floor and one over it, the upper row half a window round from the lower
  const lit = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const panes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.1, 1.5), lit, OPEN.windows * OPEN.rows);
  const one = new THREE.Object3D();
  for (let row = 0; row < OPEN.rows; row++)
    for (let i = 0; i < OPEN.windows; i++) {
      const a = ((i + row * 0.5) / OPEN.windows) * Math.PI * 2;
      one.position.set(Math.sin(a) * (OPEN.fronts - 0.05), 1.6 + row * 3.2 - OPEN.eye, Math.cos(a) * (OPEN.fronts - 0.05));
      one.lookAt(0, one.position.y, 0);
      one.updateMatrix();
      panes.setMatrixAt(row * OPEN.windows + i, one.matrix);
    }
  panes.frustumCulled = false;
  scene.add(panes);
  return {
    scene,
    set({ ground: g = null, fronts = null, windows = null } = {}) {
      if (g) ground.color.setRGB(...g);
      if (fronts) front.color.setRGB(...fronts);
      if (windows) lit.color.setRGB(...windows);
    },
    dispose: () => freeAll(scene, held),
  };
}

export function wearEnv(materials, texture, k = 1, worn = null) {
  if (!texture) return 0;
  let n = 0;
  for (const m of materials) {
    if (!m || !('envMap' in m)) continue;
    if (worn && !worn.has(m)) worn.set(m, { envMap: m.envMap ?? null, envMapIntensity: m.envMapIntensity });
    // (a program changes only when a material comes to wear one or stops: one PMREM for another of
    // its size is read through the same)
    const fresh = !m.envMap;
    m.envMap = texture;
    m.envMapIntensity = k;
    if (fresh) m.needsUpdate = true;
    n++;
  }
  return n;
}

export function shedEnv(worn) {
  for (const [m, was] of worn) {
    const changes = Boolean(m.envMap) !== Boolean(was.envMap);
    m.envMap = was.envMap;
    m.envMapIntensity = was.envMapIntensity;
    if (changes) m.needsUpdate = true;
  }
  worn.clear();
}

// The light on a face, as three’s lights give it: a directional key’s colour times its strength times
// the cosine to it (nought from behind), a hemisphere’s mix of its ground and sky by how far the face
// turns up, times its strength. A face turned up sees the hemisphere’s sky; a wall the even mix, and
// the key, round a ring of walls facing every way, 1/π of its level part on average (the mean of
// max(0, cos) round the circle).
const add = (a, b) => a.map((v, i) => v + b[i]);
const times = (a, k) => a.map((v) => v * k);

export function groundLight({ key, hemi }) {
  return add(times(key.colour, key.intensity * Math.max(0, key.dir[1])), times(hemi.sky, hemi.intensity));
}

export function sideLight({ key, hemi }) {
  const level = Math.hypot(key.dir[0], key.dir[2]);
  return add(times(key.colour, (key.intensity * level) / Math.PI), times(add(hemi.sky, hemi.ground), hemi.intensity / 2));
}

// (three’s Lambert: the albedo over π of what falls on it)
export const lambert = (albedo, e) => e.map((v, i) => ((Array.isArray(albedo) ? albedo[i] : albedo) * v) / Math.PI);
