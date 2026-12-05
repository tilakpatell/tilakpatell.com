// The city's cars as models: the seven of public/models/invincible/cars
// (scripts/inv-cars.mjs made them from Daniel Zhabotinsky's low-poly cars,
// CC BY 4.0), for the traffic (./life.js) and the kerbs
// (./streetLifeKit.js) alike. A car is two instanced draws, its paint (the
// instance's colour) and the rest of it on one atlas, at two levels: the
// whole model near the camera, its lighter copy down the street. Past that,
// or past what a tier may draw, the caller keeps its own box of a car, so a
// frame asks for each car in turn and draws the box only when told no:
//
//   const fleet = createFleet({ tier })
//   fleet.begin(camera)                                   each frame, before the asking
//   fleet.take(kind, id, x, y, z, yaw, tone) → bool        true: drawn here as a model
//   fleet.end()                                           and after it
//
// `kind` is ./life.js's (0 a saloon, 1 an SUV, 2 a cab, 3 a van), `id` any
// whole number that stays the car's (which model of its kind it is), `tone`
// 0 to 1 its paint.

import * as THREE from 'three';
import { loadGltf } from '../../../lib/three/gltf';

const DIR = '/models/invincible/cars';
// which models stand for each kind (a cab is the cab, now and then a cruiser at a kerb: ./streetLifeKit.js asks for kind 4)
const KINDS = [
  ['lt80', 'kiri86', 'kiri10', 'illinois90'],
  ['sw84', 'illinois90', 'kiri10'],
  ['taxi'],
  ['sw84', 'lt80'],
  ['cruiser97', 'taxi'],
];
// how near the whole model is drawn and how far its lighter copy, and how many of one model at each
const TIERS = {
  low: { models: ['lt80', 'kiri86', 'sw84', 'taxi'], near: 0, far: 42, whole: 0, light: 5 },
  mid: { models: ['lt80', 'kiri86', 'kiri10', 'illinois90', 'sw84', 'taxi', 'cruiser97'], near: 14, far: 85, whole: 3, light: 12 },
  high: { models: ['lt80', 'kiri86', 'kiri10', 'illinois90', 'sw84', 'taxi', 'cruiser97'], near: 26, far: 140, whole: 6, light: 26 },
  ultra: { models: ['lt80', 'kiri86', 'kiri10', 'illinois90', 'sw84', 'taxi', 'cruiser97'], near: 38, far: 200, whole: 10, light: 44 },
};
export const PAINT = [0xf2f2f0, 0xb8bcc2, 0x15171b, 0x8f1f1a, 0x1f3f86, 0x24402f, 0xc9b99a, 0x5c5f66, 0x6d1a26, 0x35627f, 0x9aa3a8, 0x2a2c31];

export function createFleet({ tier = 'mid' } = {}) {
  const T = TIERS[tier] ?? TIERS.mid;
  const group = new THREE.Group();
  group.name = 'cars';
  const models = {}; // name → [whole, light], each { paint, rest, n } once loaded
  let gone = false;

  async function load(name, level) {
    const got = await loadGltf(`${DIR}/${name}${level ? '.lod' : ''}.glb`);
    if (!got || gone) return;
    const cap = level ? T.light : T.whole;
    const set = { paint: null, rest: null, n: 0, local: {} };
    got.scene.updateMatrixWorld(true);
    got.scene.traverse((o) => {
      if (!o.isMesh || !(o.name === 'paint' || o.name === 'rest')) return;
      const m = new THREE.InstancedMesh(o.geometry, o.material, cap);
      m.name = `car:${name}:${o.name}${level ? ':far' : ''}`;
      m.count = 0;
      m.frustumCulled = false; // (its instances come and go round the camera: never culled whole)
      m.castShadow = !level && tier !== 'low';
      m.receiveShadow = true;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (o.name === 'paint') m.setColorAt(0, new THREE.Color(1, 1, 1));
      group.add(m);
      set[o.name] = m;
      set.local[o.name] = o.matrixWorld.clone(); // (the file's positions are packed small: its node unpacks them)
    });
    if (!set.rest) return;
    (models[name] ??= [null, null])[level] = set;
  }
  const ready = Promise.all(T.models.flatMap((name) => [load(name, 1), ...(T.whole ? [load(name, 0)] : [])])).catch((e) => console.warn(`cars: ${e?.message ?? e}`));

  const eye = new THREE.Vector3();
  const M = new THREE.Matrix4();
  const L = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const P = new THREE.Vector3();
  const S = new THREE.Vector3(1, 1, 1);
  const C = new THREE.Color();
  const UP = new THREE.Vector3(0, 1, 0);
  let open = false;
  const each = (fn) => {
    for (const levels of Object.values(models)) for (const set of levels) if (set) fn(set);
  };

  return {
    group,
    ready,
    far: T.far,
    begin(camera) {
      if (gone) return;
      // (in the city's own frame: the mirror city's is turned)
      eye.copy(camera.position);
      group.parent?.worldToLocal(eye);
      each((set) => (set.n = 0));
      open = true;
    },
    take(kind, id, x, y, z, yaw, tone) {
      if (!open) return false;
      const d = (x - eye.x) ** 2 + (z - eye.z) ** 2;
      if (d > T.far * T.far) return false;
      const names = KINDS[kind] ?? KINDS[0];
      let levels = null;
      for (let k = 0; k < names.length && !levels; k++) levels = models[names[(id + k) % names.length]];
      if (!levels) return false;
      const whole = levels[0];
      const set = whole && d < T.near * T.near && whole.n < T.whole ? whole : levels[1];
      if (!set || set.n >= (set === whole ? T.whole : T.light)) return false;
      M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, yaw), S);
      set.rest.setMatrixAt(set.n, L.multiplyMatrices(M, set.local.rest));
      if (set.paint) {
        set.paint.setMatrixAt(set.n, L.multiplyMatrices(M, set.local.paint));
        set.paint.setColorAt(set.n, C.set(PAINT[Math.min(PAINT.length - 1, Math.floor(tone * PAINT.length))]));
      }
      set.n++;
      return true;
    },
    end() {
      if (!open) return;
      open = false;
      each((set) => {
        for (const m of [set.rest, set.paint]) {
          if (!m) continue;
          m.count = set.n;
          m.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
      });
    },
    dispose() {
      gone = true;
      group.removeFromParent();
      // (the geometry and the materials are the loader's, shared: only the draws are this fleet's)
      for (const m of group.children.slice()) m.dispose();
    },
  };
}
