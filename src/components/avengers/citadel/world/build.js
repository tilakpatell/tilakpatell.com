// The first stretch's models put where ./places.js says: each loaded (its
// cut for the device, lib/three/gen3d), turned, measured, brought to its size
// and stood in place; the doorway cut through the carved front; the doors and
// the pendulum hung on pivots the scene turns.
//
//   buildPlaces({ load, group, tier, onShare }) → Promise<{ doors: { left, right }, pendulum, ready }>
//     load(name) → Promise<THREE.Object3D | null>, a copy of its own
//   fitInto(object, place) → the object, turned, scaled and placed (its box measured after the turn)

import * as THREE from 'three';
import { DOORS, PENDULUM, PLACES, scaleFor } from './places';
import { PLAN } from '../rules/plan';

const box = new THREE.Box3();
const size = new THREE.Vector3();
const centre = new THREE.Vector3();

// turned about its middle, then measured: the scale, then the place
export function fitInto(object, place) {
  const inner = new THREE.Group();
  inner.add(object);
  object.rotation.set(0, place.yaw ?? 0, place.roll ?? 0, 'YXZ');
  object.updateMatrixWorld(true);
  box.setFromObject(object, true);
  box.getSize(size);
  const [sx, sy, sz] = scaleFor(size.toArray(), place.fit ?? {});
  inner.scale.set(sx, sy, sz);
  inner.updateMatrixWorld(true);
  box.setFromObject(inner, true);
  box.getCenter(centre);
  const [x, z] = place.at ?? [0, 0];
  const y = place.y ?? {};
  inner.position.x = x - centre.x;
  inner.position.z = typeof place.front === 'number' ? place.front - box.max.z : z - centre.z;
  inner.position.y = typeof y.top === 'number' ? y.top - box.max.y : typeof y.bottom === 'number' ? y.bottom - box.min.y : -box.min.y;
  inner.updateMatrixWorld(true);
  return inner;
}

// the faces of `object` whose middles fall in a world box, taken out (on a
// copy of its geometry: the cut is this placement's alone)
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
export function carveOut(object, worldBox) {
  object.updateMatrixWorld(true);
  object.traverse((o) => {
    if (!o.isMesh || !o.geometry?.index) return;
    const g = o.geometry.clone();
    const pos = g.getAttribute('position');
    const idx = g.index.array;
    const kept = [];
    for (let i = 0; i < idx.length; i += 3) {
      _a.fromBufferAttribute(pos, idx[i]).applyMatrix4(o.matrixWorld);
      _b.fromBufferAttribute(pos, idx[i + 1]).applyMatrix4(o.matrixWorld);
      _c.fromBufferAttribute(pos, idx[i + 2]).applyMatrix4(o.matrixWorld);
      _a.add(_b).add(_c).divideScalar(3);
      if (!worldBox.containsPoint(_a)) kept.push(idx[i], idx[i + 1], idx[i + 2]);
    }
    g.setIndex(kept);
    o.geometry = g;
  });
}

const shade = (object, { cast = true } = {}) =>
  object.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = cast;
    o.receiveShadow = true;
  });

export async function buildPlaces({ load, group, onShare = () => {} }) {
  let done = 0;
  const all = PLACES.length + 3;
  const tick = () => onShare(++done / all);
  const placed = await Promise.all(
    PLACES.map(async (place) => {
      const model = await load(place.name);
      tick();
      if (!model) return null;
      const inner = fitInto(model, place);
      if (place.carve) {
        inner.updateMatrixWorld(true);
        box.setFromObject(inner, true);
        const c = place.carve;
        const x = place.at[0];
        const bottom = box.min.y + (c.y ?? 0);
        carveOut(inner, new THREE.Box3(new THREE.Vector3(x - c.w / 2, bottom, box.max.z - c.d), new THREE.Vector3(x + c.w / 2, bottom + c.h, box.max.z + 2)));
      }
      if (place.cut) {
        const { x, y, z } = place.cut;
        inner.updateMatrixWorld(true);
        carveOut(inner, new THREE.Box3(new THREE.Vector3(x[0], y[0], z[0]), new THREE.Vector3(x[1], y[1], z[1])));
      }
      shade(inner, { cast: place.group === 'boot' });
      inner.name = place.name;
      group.add(inner);
      return inner;
    }),
  );

  // the doors: each leaf on a pivot at its hinge, turned by the scene
  const leaf = async (spec, side) => {
    const model = await load(spec.name);
    tick();
    const pivot = new THREE.Group();
    pivot.name = spec.name;
    pivot.position.set(spec.hinge[0], PLAN.doors.y, spec.hinge[1]);
    if (model) {
      const inner = fitInto(model, { ...spec, at: [0, 0], y: { bottom: 0 } });
      // (the hinge at the leaf's outer edge: the leaf reaches in toward the middle)
      inner.updateMatrixWorld(true);
      box.setFromObject(inner, true);
      inner.position.x += side < 0 ? -box.min.x : -box.max.x;
      shade(inner);
      pivot.add(inner);
    }
    group.add(pivot);
    return pivot;
  };
  const [left, right] = await Promise.all([leaf(DOORS.left, -1), leaf(DOORS.right, 1)]);

  // the pendulum: hung from its pivot under the vault, its bob at the bottom
  const pendulum = new THREE.Group();
  pendulum.name = PENDULUM.name;
  pendulum.position.set(PLAN.pendulum.x, PLAN.pendulum.top, PLAN.pendulum.z);
  const bob = await load(PENDULUM.name);
  tick();
  if (bob) {
    const inner = fitInto(bob, { ...PENDULUM, at: [0, 0], y: { top: 0 } });
    shade(inner);
    pendulum.add(inner);
  }
  group.add(pendulum);
  return { doors: { left, right }, pendulum, placed: placed.filter(Boolean) };
}
