// The grounds at Granby Ct, planted: the coconut palms round the lawn (at
// ./mansion.js's PALMS: the Stylized Nature Pack's palms, public/kit/nature/,
// CC0), shade trees between them (cherry blossoms by the house, where the
// detail allows), out in the court a neem on the turning circle's island
// and one at the back of each house's yard with its tulsi (./granbyplan.js
// says where), a flowering border inside the hedge and along the
// house's front, flowers at the pool's corners, and the lawn itself in
// clumps of grass and little flowers. All of it is Quaternius's Stylized
// Nature MegaKit (public/kit/naturemega/, CC0) through the site's kit loader
// (lib/three/kit): each part of each model is one instanced draw, and all of
// it sways in one wind (the palms the same, from their own kit). The camera submits only visible plants and uses
// the kit's lighter meshes for plants that occupy little of the screen.
// Nothing is planted where the party stands (CLEAR:
// where ./heroset.js puts things), and the scatter is seeded, so it's the
// same garden every visit.
//
// lawnTexture(r) → the lawn's picture, mown in stripes, for a disc r metres round
// planGrounds(detail) → { [model]: [{ x, z, yaw, scale, y? }] } (pure; y: what it stands on, 0 if not said)
// light(detail, model) → whether it's drawn at its LOD1, a third of the
//   triangles from the same file: all of it on low; the trees round the edge
//   and the lawn's grass and flowers on mid. Other plants switch by view size.
// kitOf(model) → the kit a model is from: 'nature' for the palms, else 'naturemega'
// clear(x, z, pad) → whether nothing of the party's is within `pad` of there
// plantGrounds(scene, { detail }) → { group, ready: Promise<boolean>,
//   update(dt), dispose }

import * as THREE from 'three';
import { seeded } from '../../lib/seeded';
import { loadKit } from '../../lib/three/kit';
import { paint } from './herokit';
import { COURT, lotOf } from './granbyplan';
import { PALMS } from './mansion';

const MOW = 3.2; // metres: the width of a stripe the mower left

// the lawn as a gardener leaves it for a party: mown up toward the house in
// stripes, one way and back (the grass laid toward you is darker), speckled
// blade by blade, a few soft patches where it grows thicker; one picture over
// the whole disc of the lawn, so a stripe is MOW metres wherever you stand
export function lawnTexture(r = 66, size = 1024) {
  const n = Math.round((r * 2) / MOW);
  const rand = seeded(1606);
  return paint(size, size, (g, w, h) => {
    for (let i = 0; i < n; i++) {
      // (a stripe laid away from you is the lighter, the one toward you the darker: set a step apart
      // that a lawn at night, lit by the moon and the party's glow, still reads as mown from above)
      g.fillStyle = i % 2 ? '#346429' : '#1c3f17';
      g.fillRect(Math.floor((i * w) / n), 0, Math.ceil(w / n) + 1, h);
    }
    for (let i = 0; i < 40; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rr = 20 + rand() * 70;
      const blot = g.createRadialGradient(x, y, 0, x, y, rr);
      blot.addColorStop(0, rand() < 0.5 ? 'rgba(10, 30, 8, 0.28)' : 'rgba(70, 110, 40, 0.16)');
      blot.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = blot;
      g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
    const img = g.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const k = 0.82 + rand() * 0.36;
      d[i] *= k;
      d[i + 1] *= k;
      d[i + 2] *= k;
    }
    g.putImageData(img, 0, 0);
  });
}

// where the party stands: boxes [x0, x1, z0, z1], rounds [x, z, r]
const BOXES = [
  [-26, 26, -52, -31], // the house
  [-11, 11, -31, -23], // its porch
  [-14, 14, -24, -2], // the pool and its deck
  [8, 25, -12, -4], // the diyas’ path to the gazebo
  [-32, -14, -6, 22], // the stage
  [-38, -24, 12, 36], // the food
  [-28, -16, 34, 41], // the banana-leaf table
  [-9, 9, 14, 60], // the red carpet, to the gate
  [-21, 21, 43, 60], // the gate and its tube men
];
const ROUNDS = [
  [0, 8, 16.5], // the dance floor and the baraat round it
  [30, -8, 7.5], // the gazebo
  [17, -16, 3.5], // the champagne tower
  [-14, 22, 2.5], // the trophies
  [-15, 32, 3.5], // the dancing horse
  [-8.6, 22.4, 3.5], // the elephants, at the head of the carpet (./elephantplan.js)
  [8.6, 22.4, 3.5],
  [-11.3, 26, 3.5],
  [11.3, 26, 3.5],
  [29, 6, 5], // his cut-out and its scaffold (./herodesi.js)
  [24, 22, 7], // the heart arch and its balloons
  [38, 10, 7], // the mandap
  [-40, -12, 3], // the breakup bench
  [-34, -28, 8], // the rain dance
  ...[[-30, -42], [32, -36], [46, -10], [-46, 6], [-40, 30], [42, 34], [-18, -26], [20, 40]].map(([x, z]) => [x, z, 3.5]), // the disco mushrooms
  ...PALMS.map(({ x, z }) => [x, z, 2.5]),
];
const HEDGE = { x: 62, z: 60 }; // ./mansion.js's, round it all

export function clear(x, z, pad = 0) {
  if (Math.hypot(x / HEDGE.x, z / HEDGE.z) * 60 > 58.5 - pad) return false;
  for (const [x0, x1, z0, z1] of BOXES) if (x > x0 - pad && x < x1 + pad && z > z0 - pad && z < z1 + pad) return false;
  for (const [cx, cz, r] of ROUNDS) if (Math.hypot(x - cx, z - cz) < r + pad) return false;
  return true;
}

// how much is planted, by detail: the palms' kinds, trees, cherry blossoms, the border's
// spacing in metres, clumps of grass, little flowers in the lawn
const LEVELS = {
  low: { palms: 1, trees: 10, blossoms: 0, border: 7, clumps: 70, daisies: 50 },
  mid: { palms: 2, trees: 16, blossoms: 2, border: 4.6, clumps: 160, daisies: 120 },
  high: { palms: 3, trees: 22, blossoms: 4, border: 3.4, clumps: 280, daisies: 220 },
  ultra: { palms: 5, trees: 28, blossoms: 4, border: 2.8, clumps: 420, daisies: 320 },
};
const TREES = ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_4', 'CommonTree_5'];
const BORDER = ['Bush_Common_Flowers', 'Bush_Common', 'Bush_Common_Flowers', 'Bush_Long_1'];
const GRASS = ['Grass_Common_Short', 'Grass_Common_Short', 'Grass_Common_Short', 'Grass_Wispy_Short', 'Grass_Wide_Short'];
const BLOSSOM_SPOTS = [
  [-29, -33],
  [29, -31],
  [-40, -40],
  [40, -24],
  [-22, -30],
  [22, -30],
];

const LAWN = /^(Grass_|Flower_6)/;
export const PALM_KINDS = ['PalmTree_1', 'PalmTree_2', 'PalmTree_3', 'PalmTree_4', 'PalmTree_5'];
const PALM_HEIGHT = 5.11; // (the pack's palms stand about this high, in metres, at scale 1)
export const kitOf = (model) => (model.startsWith('PalmTree_') ? 'nature' : 'naturemega');

export function light(detail, model) {
  if (detail === 'low') return true;
  return detail === 'mid' && (TREES.includes(model) || LAWN.test(model));
}

export function planGrounds(detail = 'high') {
  const L = LEVELS[detail] ?? LEVELS.high;
  const rand = seeded(4021);
  const plan = {};
  const put = (name, x, z, scale, yaw = rand() * Math.PI * 2, y = 0) => (plan[name] ??= []).push(y ? { x, z, yaw, scale, y } : { x, z, yaw, scale });
  const pick = (list) => list[Math.floor(rand() * list.length)];

  // the coconut palms where ./mansion.js stands them, each its height (and no two the same kind side by side)
  // (one kind on low, more above: each kind is two draws, or four where its lighter cut shows too)
  const kinds = PALM_KINDS.slice(0, L.palms);
  PALMS.forEach(({ x, z, h, a }, i) => put(kinds[i % kinds.length], x, z, h / PALM_HEIGHT, a));

  // the court's neems (the common tree's round crown): on the island, and at the back of each yard, its tulsi on its stand by the door
  put('CommonTree_2', COURT.circle.x, COURT.circle.z, 1.15, 0.6, 0.4);
  COURT.houses.forEach((h, i) => {
    const lot = lotOf(h);
    put(i % 2 ? 'CommonTree_1' : 'CommonTree_2', lot.tree[0], lot.tree[1], 0.9 + (i % 3) * 0.06, i * 1.7);
    put('Bush_Common', lot.tulsi[0], lot.tulsi[1], 0.38, i * 2.3, 0.9);
  });

  // the cherry blossoms by the house, then the shade trees round the lawn
  const trees = [];
  for (const [x, z] of BLOSSOM_SPOTS) {
    if (trees.length >= L.blossoms) break;
    if (!clear(x, z, 3)) continue;
    put(`CherryBlossom_${1 + (trees.length % 5)}`, x, z, 0.5 + rand() * 0.1);
    trees.push([x, z]);
  }
  const want = trees.length + L.trees;
  for (let tries = 0; tries < 3000 && trees.length < want; tries++) {
    const a = rand() * Math.PI * 2;
    const r = 44 + rand() * 14;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r * 0.95;
    if (!clear(x, z, 2.5) || trees.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 8)) continue;
    trees.push([x, z]);
    put(pick(TREES), x, z, 0.95 + rand() * 0.35);
  }

  // the flowering border inside the hedge, the house's front bed and the pool's corners
  const step = L.border / 58;
  for (let a = 0, i = 0; a < Math.PI * 2; a += step, i++) {
    const x = Math.cos(a) * (HEDGE.x - 2.8);
    const z = Math.sin(a) * (HEDGE.z - 2.6);
    if (!clear(x, z, -1.5) || PALMS.some((t) => Math.hypot(x - t.x, z - t.z) < 2.2)) continue;
    put(BORDER[i % BORDER.length], x, z, 0.85 + rand() * 0.3);
  }
  for (let x = 11; x <= 22; x += 2.2)
    for (const side of [-1, 1]) {
      const flowers = Math.round(x / 2.2) % 2;
      put(flowers ? 'Flower_3_Group' : 'Bush_Common_Flowers', side * x, -29.6, flowers ? 0.7 : 0.75);
    }
  for (const [x, z, name] of [
    [-15.5, -24.8, 'Flower_4_Group'],
    [15.5, -24.8, 'Flower_2_Group'],
    [-15.5, -1.2, 'Flower_2_Group'],
    [15.5, -1.2, 'Flower_4_Group'],
  ])
    if (clear(x, z)) put(name, x, z, 0.75);

  // the lawn: clumps of grass, and little flowers in it
  const lawn = () => {
    const r = 58 * Math.sqrt(rand());
    const a = rand() * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  for (let n = 0, tries = 0; n < L.clumps && tries < L.clumps * 20; tries++) {
    const [cx, cz] = lawn();
    if (!clear(cx, cz, 1)) continue;
    n++;
    for (let k = 2 + Math.floor(rand() * 4); k > 0; k--) put(pick(GRASS), cx + (rand() - 0.5) * 1.6, cz + (rand() - 0.5) * 1.6, 0.28 + rand() * 0.16);
  }
  for (let n = 0, tries = 0; n < L.daisies && tries < L.daisies * 20; tries++) {
    const [x, z] = lawn();
    if (!clear(x, z, 0.8)) continue;
    n++;
    put(rand() < 0.5 ? 'Flower_6' : 'Flower_6_2', x, z, 0.6 + rand() * 0.5);
  }
  return plan;
}

// Below this diameter the kit's lighter shape is enough. Keep the current
// shape between the two cut-offs so movement near the threshold is stable.
export function plantLod(diameter, wasLight) {
  return diameter < (wasLight ? 54 : 42);
}

function plantBatch(group, name, items, full, distant) {
  const box = new THREE.Box3();
  const bounds = new THREE.Box3();
  // Leave room for the kit's wind at the crown, in the plant's own metres.
  for (const { geometry, local } of [...full, ...(distant ?? [])]) {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    box.union(bounds.copy(geometry.boundingBox).applyMatrix4(local));
  }
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  sphere.radius += 0.25;

  const turn = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const start = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const plants = items.map(({ x, z, yaw, scale: size, y = 0 }) => {
    const matrix = new THREE.Matrix4().compose(start.set(x, y, z), turn.setFromAxisAngle(up, yaw), scale.setScalar(size));
    return { matrix, bound: sphere.clone().applyMatrix4(matrix), light: false };
  });

  const batches = (distant ? [full, distant] : [full]).map((parts) => ({
    visible: [],
    meshes: parts.map(({ geometry, material, local }) => {
      const mesh = new THREE.InstancedMesh(geometry, material, plants.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.visible = false;
      // The compacted list has already passed a per-plant frustum test.
      mesh.frustumCulled = false;
      mesh.name = name;
      group.add(mesh);
      return { mesh, local };
    }),
  }));
  const transform = new THREE.Matrix4();
  const centre = new THREE.Vector3();
  const counts = batches.map(() => 0);
  const changed = batches.map(() => false);

  return {
    cull(frustum, camera, focal) {
      counts.fill(0);
      changed.fill(false);
      for (const plant of plants) {
        if (!frustum.intersectsSphere(plant.bound)) continue;
        if (distant) {
          const depth = -centre.copy(plant.bound.center).applyMatrix4(camera.matrixWorldInverse).z;
          const diameter = (2 * focal * plant.bound.radius) / Math.max(camera.near, depth - plant.bound.radius);
          plant.light = plantLod(diameter, plant.light);
        }
        const level = Number(plant.light);
        const { visible, meshes } = batches[level];
        const slot = counts[level]++;
        if (visible[slot] === plant) continue;
        visible[slot] = plant;
        changed[level] = true;
        for (const { mesh, local } of meshes) mesh.setMatrixAt(slot, transform.multiplyMatrices(plant.matrix, local));
      }
      batches.forEach(({ visible, meshes }, level) => {
        const count = counts[level];
        visible.length = count;
        for (const { mesh } of meshes) {
          mesh.count = count;
          mesh.visible = count > 0;
          if (changed[level]) mesh.instanceMatrix.needsUpdate = true;
        }
      });
    },
    dispose() {
      for (const { meshes } of batches)
        for (const { mesh } of meshes) mesh.dispose();
    },
  };
}

export function plantGrounds(scene, { detail = 'high' } = {}) {
  const group = new THREE.Group();
  group.name = 'grounds';
  scene.add(group);
  const time = { value: 0 };
  const kits = { naturemega: loadKit('naturemega', { wind: { time } }), nature: loadKit('nature', { wind: { time } }) };
  const plants = [];
  let gone = false;
  let dirty = true;
  const projection = new THREE.Matrix4();
  const last = new THREE.Matrix4();
  const size = new THREE.Vector2();
  const frustum = new THREE.Frustum();
  let lastHeight = 0;
  const before = scene.onBeforeRender;

  // The renderer has updated the camera's matrices here, even for the
  // party's opening shot, a camera move from the menu or a buffer resize.
  function prepare(renderer, rendered, camera, target) {
    before.call(this, renderer, rendered, camera, target);
    const height = target?.height ?? renderer.getDrawingBufferSize(size).y;
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (!dirty && height === lastHeight && projection.equals(last)) return;
    dirty = false;
    lastHeight = height;
    last.copy(projection);
    frustum.setFromProjectionMatrix(projection);
    const focal = height * camera.projectionMatrix.elements[5] * 0.5;
    for (const batch of plants) batch.cull(frustum, camera, focal);
  }
  scene.onBeforeRender = prepare;

  const plant = async (name, items) => {
    const kit = kits[kitOf(name)];
    const full = () => kit.model(name).then((it) => it.parts);
    // LOD1 is in the same GLB as the full mesh. Stay with the full mesh if
    // that model has no lower level, and build only one batch on low.
    const lod = kit.lod1(name).catch(() => null);
    const lightOnly = light(detail, name);
    const [near, far] = lightOnly
      ? [await lod ?? await full(), null]
      : await Promise.all([full(), lod]);
    if (gone) return;
    plants.push(plantBatch(group, name, items, near, far));
    dirty = true;
  };
  const ready = Promise.all([kits.naturemega.manifest, kits.nature.manifest])
    .then(() => Promise.all(Object.entries(planGrounds(detail)).map(([name, items]) => plant(name, items))))
    .then(() => !gone)
    .catch(() => false);

  return {
    group,
    ready,
    update(dt) {
      time.value += dt;
    },
    dispose() {
      gone = true;
      if (scene.onBeforeRender === prepare) scene.onBeforeRender = before;
      for (const batch of plants) batch.dispose();
      group.removeFromParent();
      for (const kit of Object.values(kits)) kit.dispose();
    },
  };
}
