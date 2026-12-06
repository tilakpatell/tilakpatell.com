// The others online in Cybertron's world (GameWorld's useTravellers), as
// the Middle-earth towns and C-137's street show theirs: each the hero of
// the area you're both in (Optimus in Iacon and on Earth, Megatron in
// Kaon), pale and shimmering, with their name over him
// (middleearth/towns/ghosts.js does the pale, the card and the ring). A
// ghost wears the hero's own shape: you're playing that hero, so his model
// is here already, and it's baked once a kind to one still geometry every
// ghost of it shares (a ghost is one pale material, so that's one draw and
// no bones). It downloads nothing: until the model's here, or where it
// never was asked for, the figure is the hero's blocky stand-in (bots.js's
// standIn), its boxes baked to one mesh. Driving, they're their vehicle;
// nothing here touches them, nor they anything here.
//
//   stepOf(player, area) → [h, flags]: what goes to the room each frame
//   bakeForm(root, metres) → a geometry: every mesh under `root` as it
//     stands, in one piece, on y = 0 and `metres` tall (or long)
//   squared(model, named) → the turn that faces a model ahead, by its shoulders
//   ghostFigure({ robot, vehicle }) → { group, top, robot, vehicle, dispose }
//   ghostPose(figure, t, p): robot or vehicle as they are, a walk's bob

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { askedModel, prepare, standIn } from './bots';
import { findBones } from '../../../lib/three/rig';
import { MODELS } from './catalog';

// where you are, to the others: the robot's ground speed, or the truck's
// (backwards counts), and the link keeps a height from the ground up
export function stepOf(p, area) {
  const speed = p.mode === 'vehicle' ? Math.abs(p.speed ?? 0) : Math.hypot(p.vx ?? 0, p.vz ?? 0);
  return [{ x: p.x, y: Math.max(0, p.y ?? 0), z: p.z, face: p.yaw, speed }, { ride: p.mode === 'vehicle', area }];
}

// a stand-in's boxes in one geometry, where it had them (and its own let go)
function baked(kind) {
  const g = standIn(kind);
  g.updateMatrixWorld(true);
  const parts = [];
  const mats = new Set();
  g.traverse((o) => {
    if (!o.isMesh) return;
    const p = new THREE.BufferGeometry();
    p.setIndex(o.geometry.index);
    p.setAttribute('position', o.geometry.attributes.position);
    p.setAttribute('normal', o.geometry.attributes.normal);
    parts.push(p.applyMatrix4(o.matrixWorld));
    o.geometry.dispose();
    mats.add(o.material);
  });
  for (const m of mats) m.dispose();
  const one = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  // (ghosts.js puts its pale material on it, and frees both)
  return new THREE.Mesh(one, new THREE.MeshBasicMaterial());
}

// Every mesh under `root` where it's drawn (a skinned one as its bones hold
// it), flattened into one geometry with its own normals, then stood on
// y = 0 and sized: `metres` tall, or long when it's longer than it's tall
export function bakeForm(root, metres) {
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  const out = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.visible || !o.geometry?.attributes?.position) return;
    if (o.isSkinnedMesh) o.skeleton.update();
    const index = o.geometry.index;
    const count = index ? index.count : o.geometry.attributes.position.count;
    for (let k = 0; k < count; k++) {
      o.getVertexPosition(index ? index.getX(k) : k, v).applyMatrix4(o.matrixWorld);
      out.push(v.x, v.y, v.z);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.computeBoundingBox();
  const box = g.boundingBox;
  const tall = box.max.y - box.min.y;
  const long = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  const k = metres / Math.max(1e-6, Math.max(tall, long));
  g.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2).scale(k, k, k);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// How far round a model has to be turned to face ahead: High Moon's robots
// rest in a fighter's stance, a shoulder toward you, and a ghost that walks
// north should face north. Read off the line of its shoulders (0 for a
// model with no arms to read it by)
export function squared(model, named = {}) {
  const { bones } = findBones(model, named ?? {});
  if (!bones.armL || !bones.armR) return 0;
  model.updateMatrixWorld(true);
  const across = new THREE.Vector3().setFromMatrixPosition(bones.armL.matrixWorld).sub(new THREE.Vector3().setFromMatrixPosition(bones.armR.matrixWorld));
  return -Math.atan2(-across.z, across.x);
}

// a kind's own shape, shared by every ghost of it and let go with the last
const worn = new Map(); // kind → { geometry, users }
const wear = (kind, loaded) => {
  let w = worn.get(kind);
  if (!w) {
    const spec = MODELS[kind] ?? {};
    const model = prepare(loaded.scene, spec);
    model.rotation.y = squared(model, spec.bones);
    w = { geometry: bakeForm(model, spec.metres ?? 7), users: 0 };
    worn.set(kind, w);
  }
  w.users++;
  return w.geometry;
};
const shed = (kind) => {
  const w = worn.get(kind);
  if (!w || --w.users > 0) return;
  w.geometry.dispose();
  worn.delete(kind);
};

export function ghostFigure({ robot, vehicle = null }) {
  const group = new THREE.Group();
  const body = baked(robot);
  group.add(body);
  let car = null;
  if (vehicle) {
    car = baked(vehicle);
    car.visible = false;
    group.add(car);
  }
  // the model in place of the boxes, where it's already here
  const wearing = [];
  let gone = false;
  for (const [mesh, kind] of [[body, robot], [car, vehicle]]) {
    if (!mesh) continue;
    askedModel(kind)?.then((loaded) => {
      if (gone || !loaded) return;
      mesh.geometry.dispose();
      mesh.geometry = wear(kind, loaded);
      wearing.push(kind);
    });
  }
  return {
    group,
    top: MODELS[robot]?.metres ?? 7,
    robot: body,
    vehicle: car,
    // (its own boxes freed; a shape it shares only once nobody wears it)
    dispose() {
      gone = true;
      for (const mesh of [body, car]) if (mesh && ![...worn.values()].some((w) => w.geometry === mesh.geometry)) mesh.geometry.dispose();
      for (const kind of wearing.splice(0)) shed(kind);
    },
  };
}

export function ghostPose(f, t, p) {
  const riding = Boolean(p.ride && f.vehicle);
  f.robot.visible = !riding;
  if (f.vehicle) f.vehicle.visible = riding;
  // (a big robot's weight: a slow bob as he strides, still when he stands)
  f.robot.position.y = !riding && p.moving ? Math.abs(Math.sin(t * 4.2)) * 0.18 : 0;
}
