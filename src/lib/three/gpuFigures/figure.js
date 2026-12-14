// One rigged figure drawn by batches, its bones out of the frame's walk
// (lane FL6: docs/superpowers/plans/2026-12-14-engine-floor-laneFL6-figures.md).
// Its model stays where it is, but the walk stops at the model: its own
// world matrix is kept, its bones' are made only when something asks
// (getWorldPosition and its kin climb and make the chain, as an aim, a look,
// a hand and a ragdoll do). The model itself isn't drawn; each of its
// skinned meshes is, by a batch (./batch.js) beside it, placed where that
// mesh was (its instance the way back to the model), so a transparent
// figure's parts sort as they did, its bounds the skinned mesh's own when
// three first asks for them. A material the figure owns is drawn with as it
// is on the classic renderer (its fade stays its own; the node renderer's
// skin makes a node material from it); a shared one is cloned for the
// batch. A cut swapped onto its bones is drawn anew. A prop hung on a bone
// goes through attach(), never bone.add (a bone's children aren't drawn).
// First used by the Death Star's inside (scene/figures.js).
//
// skinFigure(model, { owned = [], skin, walk = 'always' }) → { attach(bone, object), draw(), dispose() } | null
//   model: the figure's root under its holder (the bones and skinned meshes
//     under it); null where it can't be (no holder, no skinned mesh, one
//     bound detached or morphed)
//   skin: a batch's skin (./batch.js: the classic one unless given;
//     ./skinNodes.js's withSkinNodes on the node renderer)
//   walk: 'always', the walk stops at the model whoever walks; 'frame', only
//     the frame's walk of a scene frameWalk() has marked does, and a walk the
//     game asks for itself (updateMatrixWorld(true) on a holder) still makes
//     the bones' matrices, as before
//   draw(): once a frame, after the figure is posed: its rows, its place, and
//     its props on their bones
// frameWalk(scene) → undo(): the scene's own updateMatrixWorld (the one the
//   renderer calls a frame) marked as the frame's walk

import * as THREE from 'three';
import { createFigureBatch } from './batch';

const _rn = new THREE.Matrix4();
const walkAll = THREE.Object3D.prototype.updateMatrixWorld;
let framing = 0;

// a node's matrix relative to the model, from the locals up to it
export function relTo(model, node, out) {
  out.identity();
  for (let n = node; n && n !== model; n = n.parent) {
    if (n.matrixAutoUpdate) n.updateMatrix();
    out.premultiply(n.matrix);
  }
  return out;
}

export function frameWalk(scene) {
  const own = scene.updateMatrixWorld;
  scene.updateMatrixWorld = function (force) {
    framing++;
    try {
      return own.call(this, force);
    } finally {
      framing--;
    }
  };
  return () => {
    scene.updateMatrixWorld = own;
  };
}

export function skinFigure(model, { owned = [], skin, walk = 'always' } = {}) {
  const holder = model?.parent;
  if (!holder) return null;
  const found = [];
  model.traverse((o) => o.isSkinnedMesh && found.push(o));
  if (!found.length || found.some((m) => m.bindMode !== THREE.AttachedBindMode || m.morphTargetInfluences?.length)) return null;
  // (the walk stops here: the model's world, never its bones'; on 'frame',
  // only the frame's walk does)
  model.updateMatrixWorld = function (force) {
    if (walk === 'frame' && !framing) return walkAll.call(this, force);
    if (this.matrixAutoUpdate) this.updateMatrix();
    if (this.matrixWorldNeedsUpdate || force) {
      if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      else this.matrixWorld.copy(this.matrix);
      this.matrixWorldNeedsUpdate = false;
    }
  };
  model.visible = false;
  let batches = [];
  let tracked = [];
  let clones = [];
  const riders = [];
  const build = () => {
    for (const { b } of batches) {
      b.mesh.removeFromParent();
      b.dispose();
    }
    for (const c of clones) c.dispose();
    batches = [];
    clones = [];
    tracked = [];
    const mine = new Set(owned);
    model.traverse((o) => o.isSkinnedMesh && tracked.push(o));
    for (const m of tracked) {
      const mats = [].concat(m.material).map((x) => {
        if (mine.has(x)) return x;
        const c = x.clone();
        clones.push(c);
        return c;
      });
      const b = createFigureBatch({ mesh: m, max: 1, material: Array.isArray(m.material) ? mats : mats[0], ...(skin && { skin }), castShadow: m.castShadow, receiveShadow: m.receiveShadow });
      b.mesh.name = `${m.name || 'skin'}-gpu`;
      const at = relTo(model, m, new THREE.Matrix4());
      b.mesh.matrixAutoUpdate = false;
      b.add(model, m, { matrix: at.clone().invert() });
      // (sorted by the skinned mesh's own bounds, from its pose when first drawn; the bones walked once for it)
      b.mesh.boundingSphere = null;
      b.mesh.computeBoundingSphere = () => {
        walkAll.call(model, true);
        m.skeleton.update();
        m.computeBoundingSphere();
        b.mesh.boundingSphere = m.boundingSphere.clone();
      };
      holder.add(b.mesh);
      batches.push({ b, at });
    }
  };
  build();
  return {
    attach(bone, object) {
      const carrier = new THREE.Object3D();
      carrier.matrixAutoUpdate = false;
      carrier.name = `on-${bone.name}`;
      carrier.add(object);
      holder.add(carrier);
      riders.push({ bone, carrier });
      model.updateMatrix();
      carrier.matrix.multiplyMatrices(model.matrix, relTo(model, bone, _rn)); // (where it is now, not a frame late)
      carrier.matrixWorldNeedsUpdate = true;
    },
    draw() {
      if (tracked.some((m) => !m.parent)) build(); // (a cut swapped onto the bones)
      model.updateMatrix();
      for (const e of batches) {
        e.b.mesh.matrix.multiplyMatrices(model.matrix, e.at);
        e.b.mesh.matrixWorldNeedsUpdate = true;
        e.b.update();
      }
      for (const r of riders) {
        r.carrier.matrix.multiplyMatrices(model.matrix, relTo(model, r.bone, _rn));
        r.carrier.matrixWorldNeedsUpdate = true;
      }
    },
    dispose() {
      for (const { b } of batches) {
        b.mesh.removeFromParent();
        b.dispose();
      }
      for (const c of clones) c.dispose();
      for (const r of riders) r.carrier.removeFromParent();
      delete model.updateMatrixWorld;
    },
  };
}
