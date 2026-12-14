// A ship you flew in on, landed into a world live and drawn there (lib/landing.js says where
// everything is at every moment; the world says where, in its makeLanding): the ship in the world,
// lit by its sun and its sky, on its gear or ploughing its furrow; the smoke it trails and the column
// off the wreck, the earth it throws up or the downwash off the ground, the cloud it comes out of; and
// the camera, which the world holds where this says until it hands you the walk. The ship is the stock
// Falcon, the universe map’s own model on its finest detail, turned so its nose is −z (the file’s is
// +z), with landing gear of its own (filmShip.js’s, which the model lacks), at the world’s scale.
//
// Draws while it plays: the ship (its model’s own), the puffs (one: cards on the GPU, placed each
// frame), the furrow (one). Once it is over the ship stays where it came to rest, its smoke thinning
// over the next minute and a half, and it is something the walk goes round (solids()). Its puffs and
// its furrow are drawn in a look of their own on each renderer, which a world takes its drawLanding
// from: ./landingClassic.js three’s own (GLSL, a world on the classic renderer: Dot Matrix);
// ./landingNodes.js the same in TSL (a world on the node renderer: Hogwarts, the Shire). This file,
// the rest, is the same on both and makes no shader of its own.
//
//   drawLandingWith(look, { scene, renderer, landing, outcome, ground, url, tier, ship, plan, across }) → {
//     (ship false: no model of its own, the world drawing and posing its own ship, this the puffs and the
//     furrow alone, `ready` at once; plan: the plan, made already, else landing.landingPlan(outcome);
//     across: the furrow's vertices across it, each on the ground (2: a flat world's; more where the
//     ground's triangles fold under it, or the ground rises through it in notches))
//     ready: Promise (the model in, posed on its first frame), ship (its root, once in),
//     plan, walker: { at: [x, z], yaw } where you stand when it hands over,
//     started, active, done, standing (you shown by the ship, as the camera comes round),
//     start(), step(dt) → { at, look, fov } the camera’s, or null once done, seek(t) (a check’s),
//     solids() → the walk’s circles where it rests, once begun,
//     after(dt): the wreck’s smoke on after the hand-over, dispose() }
//   landing: a world’s makeLanding(…) (its scale is the ship’s); ground(x, z) → y, the world’s
//   puffsWith(look, { scene, tier }) → { mesh, count, set(list), dispose() }: the puffs alone (list: { at, size,
//     opacity, turn, kind }), for a way in with no plan of its own; PUFFS: how many each tier draws
//   look (./landingClassic.js’s CLASSIC, ./landingNodes.js’s NODES):
//     look.puffs(tile) → the puffs’ material (instanced cards: aAt x, y, z, size; aLook opacity,
//       turn, kind 0 smoke 1 dust 2 cloud, seed), look.furrow(tile) → the furrow’s (uv: x metres
//       along over the scale, y across 0 to 1); `tile` a 64² noise in red, repeating

import * as THREE from 'three';
import { FALCON } from '../landing';
import { FULL, heroFile } from '../heroFile';
import { noiseTile } from '../noise';
import { gearOf } from './shipGear';
import { loadGltf } from './gltf';

export const FALCON_URL = FULL;
export const PUFFS = { low: 90, mid: 140, high: 200, ultra: 240 };
const KIND = { smoke: 0, dust: 1, cloud: 2 };

function tileOf(seed) {
  const tile = new THREE.DataTexture(noiseTile(64, { seed }), 64, 64, THREE.RedFormat, THREE.UnsignedByteType);
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.magFilter = tile.minFilter = THREE.LinearFilter;
  tile.needsUpdate = true;
  return tile;
}

// the ship: its model in a frame whose origin is the bottom of its hull under the middle, nose −z,
// at the world’s scale
async function shipOf(renderer, url, scale) {
  const asset = await loadGltf(url, { renderer });
  if (!asset) return null;
  const model = asset.scene.clone(true);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const middle = box.getCenter(new THREE.Vector3());
  // (its gear found under its hull while the model stands alone, in its own frame)
  const gear = gearOf(model, box, { floor: box.min.y - FALCON.lift });
  const frame = new THREE.Group();
  frame.position.set(-middle.x, -box.min.y, -middle.z);
  frame.add(model);
  const turn = new THREE.Group();
  turn.rotation.y = Math.PI; // (the file’s nose is +z: the mandibles’ gap is there)
  turn.scale.setScalar(scale);
  turn.add(frame);
  const root = new THREE.Group();
  root.name = 'landing:ship';
  root.add(turn);
  const own = new Set();
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    // (its own copies, the cache’s being the site’s; a world lends it no reflections, so its metal is
    // taken down to what the world’s sun and sky light read on)
    o.material = [].concat(o.material).map((m) => {
      const c = m.clone();
      if ('metalness' in c) c.metalness = Math.min(c.metalness ?? 0, 0.3);
      if ('roughness' in c) c.roughness = Math.max(c.roughness ?? 1, 0.5);
      own.add(c);
      return c;
    });
    if (o.material.length === 1) o.material = o.material[0];
  });
  for (const l of gear.legs) frame.add(l.group);
  return { root, gear, own };
}

// the puffs: cards turned to the eye, each placed from the CPU every frame (its middle and size, its
// opacity, turn and kind), shaded as a soft ball of smoke or earth, its edge eaten by a noise (the look’s)
function puffsOf(count, look) {
  const at = new Float32Array(count * 4); // x, y, z, size
  const seen = new Float32Array(count * 4); // opacity, turn, kind, seed
  const geo = new THREE.PlaneGeometry(1, 1);
  const aAt = new THREE.InstancedBufferAttribute(at, 4).setUsage(THREE.DynamicDrawUsage);
  const aLook = new THREE.InstancedBufferAttribute(seen, 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aAt', aAt);
  geo.setAttribute('aLook', aLook);
  const tile = tileOf(23);
  const mat = look.puffs(tile);
  mat.userData.noHouse = true;
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const ident = new THREE.Matrix4();
  for (let j = 0; j < count; j++) mesh.setMatrixAt(j, ident);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  mesh.name = 'landing:puffs';
  return {
    mesh,
    set(list) {
      const n = Math.min(count, list.length);
      for (let i = 0; i < n; i++) {
        const p = list[i];
        at.set([p.at[0], p.at[1], p.at[2], p.size], i * 4);
        seen.set([p.opacity, p.turn, KIND[p.kind] ?? 0, (p.turn * 0.159) % 1], i * 4);
      }
      mesh.count = n;
      aAt.needsUpdate = true;
      aLook.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      tile.dispose();
      mesh.dispose?.();
    },
  };
}

// the furrow: a ribbon of turned earth laid on the ground along the plough, shown as far as the ship
// has got (its draw range); clods and streaks of a darker and a drier earth along it, its edges broken
// into the grass, not a ruled line (the look’s); as wide as the ship’s scale makes it
function furrowOf(points, ground, scale, look, across = 2) {
  if (points.length < 2) return null;
  const WIDE = 9 * scale;
  const n = Math.max(2, Math.round(across));
  const pos = [];
  const uvs = [];
  const idx = [];
  let along = 0;
  points.forEach((p, i) => {
    if (i) along += Math.hypot(p.at[0] - points[i - 1].at[0], p.at[2] - points[i - 1].at[2]);
    const a = points[Math.max(0, i - 1)].at;
    const b = points[Math.min(points.length - 1, i + 1)].at;
    const dx = b[0] - a[0];
    const dz = b[2] - a[2];
    const l = Math.hypot(dx, dz) || 1;
    // (narrow where it first bites, full width a few metres on)
    const w = (WIDE / 2) * Math.min(1, 0.35 + i * 0.12);
    // (`n` vertices across, each on the ground: two for a flat world's, more where the ground folds
    // under a strip that wide)
    for (let c = 0; c < n; c++) {
      const side = -1 + (2 * c) / (n - 1);
      const x = p.at[0] + (-dz / l) * w * side;
      const z = p.at[2] + (dx / l) * w * side;
      pos.push(x, ground(x, z) + 0.08, z);
      uvs.push(along / scale, c / (n - 1));
    }
    if (i) {
      const k = (i - 1) * n;
      // (wound to face up: seen from above, not culled)
      for (let c = 0; c < n - 1; c++) idx.push(k + c, k + c + 1, k + c + n, k + c + 1, k + c + 1 + n, k + c + n);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const tile = tileOf(41);
  const mat = look.furrow(tile);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 1;
  mesh.receiveShadow = true;
  mesh.name = 'landing:furrow';
  mesh.frustumCulled = false;
  geo.setDrawRange(0, 0);
  return {
    mesh,
    show(t) {
      let shown = 0;
      while (shown < points.length && points[shown].t <= t) shown++;
      geo.setDrawRange(0, Math.max(0, shown - 1) * (n - 1) * 6);
    },
    dispose() {
      geo.dispose();
      mat.map?.dispose();
      mat.dispose();
      tile.dispose();
    },
  };
}

// the puffs alone, for a way in with no landing plan of its own (a generated planet's skim, its spray):
// the same cards in the same look, as many as the tier draws, set from a list each frame
export function puffsWith(look, { scene, tier = 'high' }) {
  const puffs = puffsOf(PUFFS[tier] ?? 200, look);
  scene.add(puffs.mesh);
  return {
    mesh: puffs.mesh,
    count: PUFFS[tier] ?? 200,
    set: (list) => puffs.set(list),
    dispose() {
      puffs.mesh.removeFromParent();
      puffs.dispose();
    },
  };
}

export function drawLandingWith(look, { scene, renderer, landing, outcome, ground, tier = 'high', url = heroFile('falcon', FALCON_URL, tier), ship: own = true, plan: made = null, across = 2 }) {
  const plan = made ?? landing.landingPlan(outcome);
  if (!plan) return null;
  const scale = landing.LIFT / FALCON.lift;
  let ship = null;
  let t = 0;
  let started = false;
  let done = false;
  const puffs = puffsOf(PUFFS[tier] ?? 200, look);
  scene.add(puffs.mesh);
  const furrow = furrowOf(landing.scarOf(plan), ground, scale, look, across);
  if (furrow) scene.add(furrow.mesh);

  const pose = (at) => {
    const now = landing.landingAt(plan, at);
    if (ship) {
      const s = now.ship;
      ship.root.position.set(...s.at);
      ship.root.rotation.set(s.pitch, s.heading, s.bank, 'YXZ');
      ship.gear.set(s.gear);
      ship.root.updateMatrixWorld(true);
    }
    const list = [...landing.smokeAt(plan, at).map((p) => ({ ...p, kind: 'smoke' })), ...landing.dustAt(plan, at).map((p) => ({ ...p, kind: 'dust' })), ...landing.cloudAt(plan, at).map((p) => ({ ...p, kind: 'cloud' }))];
    puffs.set(list);
    furrow?.show(at);
    return now.camera;
  };

  // (no ship of its own: the world draws and poses its own, and this the puffs and the furrow alone)
  const ready = (own ? shipOf(renderer, url, scale) : Promise.resolve(null))
    .then((made) => {
      ship = made;
      if (ship) scene.add(ship.root);
      pose(0);
    })
    .catch(() => {});

  return {
    plan,
    ready,
    walker: plan.walker,
    get ship() {
      return ship?.root ?? null;
    },
    get started() {
      return started;
    },
    get active() {
      return !done;
    },
    get done() {
      return done;
    },
    // (you are shown stood by the ship from as the camera begins to come round onto your view)
    get standing() {
      return started && t >= plan.T - landing.GLIDE;
    },
    // (held on its first frame till then: the entry’s cover fades off it)
    start() {
      started = true;
    },
    step(dt) {
      if (done) return null;
      if (started) t = Math.min(plan.T, t + dt);
      const camera = pose(t);
      if (t >= plan.T) done = true;
      return camera;
    },
    // (a check’s: straight to `at` seconds in, begun)
    seek(at) {
      started = true;
      t = Math.max(0, Math.min(plan.T, at));
      done = false;
    },
    // the smoke on off the wreck once you have the walk
    after(dt) {
      if (!done) return;
      t += dt;
      puffs.set(landing.smokeAt(plan, t).map((p) => ({ ...p, kind: 'smoke' })));
    },
    solids: () => (started ? landing.solidsOf(plan) : []),
    dispose() {
      ship?.root.removeFromParent();
      for (const m of ship?.own ?? []) m.dispose();
      puffs.mesh.removeFromParent();
      puffs.dispose();
      furrow?.mesh.removeFromParent();
      furrow?.dispose();
    },
  };
}

