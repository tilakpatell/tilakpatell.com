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
// batch. A cut swapped onto its bones, or a material or a geometry swapped
// onto one of its meshes (a world's own dress for it; a grip's morphs,
// lib/three/grip.js), is drawn anew. Each batch is culled as
// its mesh was (a bounds given it, boundFigure's, and its frustumCulled),
// and a mesh's own onBeforeRender is called as the batch is drawn, so what
// waits on a mesh's first frame (a dress put on then) still comes. A prop
// hung on a bone goes through attach(), never bone.add (a bone's children
// aren't drawn).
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
//   draw(): once a frame, after the figure is posed: its place, and its
//     rows owed: each batch solves them as the renderer draws it (a batch
//     culled, or drawn by no shadow, solves nothing).
//     On 'frame' it is drawn by the frame's walk itself (after everything
//     the game poses, an arm laid on a gun after the clips among it, and
//     before the shadows), and needs no call.
//   A prop's carrier is placed from its bone whenever anything asks for it
//   (the walk, or a muzzle's world position in the middle of a frame).
// frameWalk(scene) → undo(): the scene's own updateMatrixWorld (the one the
//   renderer calls a frame) marked as the frame's walk

import * as THREE from 'three';
import { createFigureBatch } from './batch';
import { shareTree } from './pose';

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
    if (walk === 'frame') api.draw(); // (the frame's walk: drawn as it stands now)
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
  let wore = []; // (each tracked mesh's material as its batch was made)
  let clones = [];
  let tree = null; // (the model's bones, walked once a frame for all its meshes)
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
    tree = shareTree();
    const mine = new Set(owned);
    model.traverse((o) => o.isSkinnedMesh && tracked.push(o));
    wore = tracked.map((m) => [m.material, m.geometry]);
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
      b.add(model, m, { matrix: at.clone().invert(), tree });
      // (culled as the mesh was, by bounds given it; else never culled, and sorted by the skinned
      // mesh's own bounds from its pose when first drawn, the bones walked once for it)
      b.mesh.frustumCulled = m.frustumCulled;
      if (m.boundingSphere) b.mesh.boundingSphere = m.boundingSphere.clone();
      else {
        b.mesh.boundingSphere = null;
        b.mesh.computeBoundingSphere = () => {
          walkAll.call(model, true);
          m.skeleton.update();
          m.computeBoundingSphere();
          b.mesh.boundingSphere = m.boundingSphere.clone();
        };
      }
      const e = { b, at, owed: false };
      b.update(); // (its instance, its place in the batch, written now: rows follow as it's drawn)
      // (its rows solved as it's drawn, so a figure culled, or out of every
      // shadow's reach, costs no pose; then the mesh's own hook, as if it were drawn)
      b.mesh.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
        if (e.owed) {
          e.owed = false;
          b.update();
        }
        m.onBeforeRender(renderer, scene, camera, m.geometry, m.material, group);
      };
      holder.add(b.mesh);
      batches.push(e);
    }
  };
  build();
  const api = {
    attach(bone, object) {
      const carrier = new THREE.Object3D();
      carrier.name = `on-${bone.name}`;
      // (placed from its bone whenever it's asked: the walk, or a world position asked for mid-frame)
      carrier.updateMatrix = function () {
        model.updateMatrix();
        this.matrix.multiplyMatrices(model.matrix, relTo(model, bone, _rn));
        this.matrixWorldNeedsUpdate = true;
      };
      carrier.add(object);
      holder.add(carrier);
      riders.push({ bone, carrier });
      carrier.updateMatrix();
    },
    draw() {
      if (tracked.some((m, i) => !m.parent || m.material !== wore[i][0] || m.geometry !== wore[i][1])) build(); // (a cut swapped onto the bones, a material onto a mesh, or a geometry: a grip's morphs)
      model.updateMatrix();
      tree.solved = false;
      for (const e of batches) {
        e.b.mesh.matrix.multiplyMatrices(model.matrix, e.at);
        e.b.mesh.matrixWorldNeedsUpdate = true;
        e.owed = true;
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
  return api;
}
