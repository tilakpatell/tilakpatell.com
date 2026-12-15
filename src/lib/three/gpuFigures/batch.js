// Many copies of one skinned body drawn as one InstancedMesh, each posed by
// its own skeleton off the scene graph (lane FL6, Task 2:
// docs/superpowers/plans/2026-12-14-engine-floor-laneFL6-figures.md). A
// figure keeps its model, its bones and whatever moves them (its animator);
// the model isn't in the scene, so nothing walks its bones as part of the
// frame. Once a frame each drawn figure's bones are solved into the palette
// (./pose.js, ./palette.js) and its model's world matrix becomes its
// instance's; the skin (./skin.js) does the rest on the GPU. On the classic
// renderer; the node renderer's skin comes with the first world on it.
//
// createFigureBatch({ mesh, max = 64, material, skin, castShadow, receiveShadow }) → batch
//   mesh: a SkinnedMesh of the body (any copy: its geometry is shared)
//   material: what the batch draws with, patched in place (one, or an array
//     for the geometry's groups); left out, a clone of mesh's
//   skin: how a material is skinned, (material, palette) → material: the
//     classic renderer's, ./skin.js's withSkin (given, never imported here,
//     so a node world's closure reaches no GLSL); on the node
//     renderer, ./skinNodes.js's withSkinNodes (a node material made from it),
//     passed in so a classic world never loads the node renderer
// batch.mesh: the InstancedMesh, for the scene
// batch.add(model, skinned = the SkinnedMesh under model with mesh's geometry, { matrix, tree }) → id
//   (in a batch of one, the batch shares the mesh's morph weights)
//   matrix: a Matrix4 the caller keeps up, where the figure is drawn (in
//   tree: pose.js's shareTree(), shared with the model's other meshes (their
//   bones walked once a frame: the owner sets tree.solved false each frame)
//   the batch mesh's own space); left out, the model's world matrix
// batch.remove(id); batch.has(id)
// batch.show(id, on): out of view, or skipped, a figure isn't drawn (and
//   writes nothing)
// batch.hold(id): this frame its rows and place stay as they were (a figure
//   animBudget skips: nothing written for it); a figure whose instance
//   moved as another left is written all the same
// batch.update(): every drawn figure's rows and place written (but those
//   held), then committed; the instance count the drawn figures; the holds
//   cleared
// batch.count: the drawn figures; batch.dispose()

import * as THREE from 'three';
import { createPalette } from './palette';
import { flatten, solve } from './pose';

const skinnedOf = (model, geometry) => {
  let found = null;
  model.traverse((o) => {
    if (!found && o.isSkinnedMesh && o.geometry === geometry) found = o;
  });
  return found;
};

const cloneOf = (m) => (Array.isArray(m) ? m.map((x) => x.clone()) : m.clone());

export function createFigureBatch({ mesh, max = 64, material: given = null, skin, castShadow = false, receiveShadow = false }) {
  if (!mesh?.isSkinnedMesh) throw new Error('createFigureBatch: not a SkinnedMesh');
  const bones = mesh.skeleton.bones.length;
  const palette = createPalette({ bones, max });
  const owned = !given; // (a clone the batch made is the batch's to free)
  const chosen = given ?? cloneOf(mesh.material);
  const material = Array.isArray(chosen) ? chosen.map((m) => skin(m, palette)) : skin(chosen, palette);
  if (typeof skin !== 'function') throw new Error('createFigureBatch: a skin is needed (./skin.js or ./skinNodes.js)');
  const nodes = !skin.depth; // (the node renderer's skin: its shadows skinned by the material itself)
  const im = new THREE.InstancedMesh(mesh.geometry, material, max);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.count = 0;
  im.frustumCulled = false; // (its copies are anywhere: the world culls a figure, by show())
  im.castShadow = castShadow;
  im.receiveShadow = receiveShadow;
  if (castShadow && !nodes) {
    im.customDepthMaterial = skin(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), palette);
    im.customDistanceMaterial = skin(new THREE.MeshDistanceMaterial(), palette);
  }

  const figures = new Map(); // id → { model, flat, on }
  let next = 1;
  const drawn = []; // the ids drawn, in instance order (rebuilt as they change)
  let dirty = true;

  const batch = {
    mesh: im,
    palette,
    get count() {
      return im.count;
    },
    add(model, skinned = skinnedOf(model, mesh.geometry), { matrix = null, tree } = {}) {
      if (!skinned) throw new Error('createFigureBatch.add: no SkinnedMesh of this body under the model');
      if (skinned.skeleton.bones.length !== bones) throw new Error('createFigureBatch.add: another skeleton');
      const id = next++;
      figures.set(id, { model, flat: flatten(model, skinned, tree), on: true, held: false, matrix });
      // (a batch of one shares its mesh's morph weights: a grip curled by a morph target)
      if (max === 1 && skinned.morphTargetInfluences) {
        im.morphTargetInfluences = skinned.morphTargetInfluences;
        im.morphTargetDictionary = skinned.morphTargetDictionary;
      }
      dirty = true;
      return id;
    },
    remove(id) {
      if (figures.delete(id)) dirty = true;
    },
    has: (id) => figures.has(id),
    hold(id) {
      const f = figures.get(id);
      if (f) f.held = true;
    },
    show(id, on) {
      const f = figures.get(id);
      if (f && f.on !== Boolean(on)) {
        f.on = Boolean(on);
        dirty = true;
      }
    },
    update() {
      let moved = false;
      if (dirty) {
        drawn.length = 0;
        for (const [id, f] of figures) if (f.on && drawn.length < max) drawn.push(id);
        dirty = false;
        moved = true; // (an instance may be another figure now: every row written)
      }
      let wrote = 0;
      for (let i = 0; i < drawn.length; i++) {
        const f = figures.get(drawn[i]);
        if (f.held && !moved) {
          f.held = false;
          continue;
        }
        f.held = false;
        wrote++;
        solve(f.flat, palette.data, palette.at(i));
        if (f.matrix) im.setMatrixAt(i, f.matrix);
        else {
          f.model.updateWorldMatrix(true, false);
          im.setMatrixAt(i, f.model.matrixWorld);
        }
      }
      for (const f of figures.values()) f.held = false;
      im.count = drawn.length;
      if (wrote) {
        im.instanceMatrix.needsUpdate = true;
        palette.commit();
      }
    },
    dispose() {
      palette.dispose();
      if (owned || nodes) for (const m of [].concat(material)) m.dispose(); // (a node material made here is the batch's)
      im.customDepthMaterial?.dispose();
      im.customDistanceMaterial?.dispose();
      im.dispose?.();
      figures.clear();
    },
  };
  return batch;
}
