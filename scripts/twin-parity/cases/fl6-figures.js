// Lane FL6's batch of figures (src/lib/three/gpuFigures/) against three's
// own skinning: the same figures at the same poses, on the node side as
// SkinnedMeshes in the scene (the renderer skins them), on the classic side
// off the scene graph, one InstancedMesh a body skinned from the palette
// (batch.js, skin.js). So the batch is held to three's skin, not to itself.
// The fixture (a chain of five bones under a scaled armature) at three
// poses, and a Meshy body of the site's (folk.js's dancer) with its arms,
// legs and back turned by hand, at two poses. The `-nodes` cases the other
// way round: the batch on the node side through the node renderer's skin
// (skinNodes.js), three's own SkinnedMesh on the classic side.
import * as THREE from 'three';
import { createFigureBatch } from '../../../src/lib/three/gpuFigures/batch.js';
import { withSkinNodes } from '../../../src/lib/three/gpuFigures/skinNodes.js';
import { withSkin } from '../../../src/lib/three/gpuFigures/skin.js';
import { bend, fixtureFigure } from '../../../src/lib/three/gpuFigures/fixture.js';
import { FOLK } from '../../../src/lib/three/folk.js';
import { loadGltf } from '../../../src/lib/three/gltf.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

const lights = (scene) => {
  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(2, 4, 3);
  scene.add(sun);
};

// the gallery's poses of a Meshy body: turned at named bones
const POSES = [
  { LeftArm: [0, 0, 1.1], RightArm: [0.4, 0, -0.9], LeftUpLeg: [-0.5, 0, 0], Spine01: [0.15, 0.3, 0] },
  { LeftForeArm: [0, -1.2, 0], RightForeArm: [0, 1.0, 0.3], RightUpLeg: [-0.8, 0, 0.1], RightLeg: [1.1, 0, 0], Head: [0.2, -0.5, 0] },
];
const turn = (model, pose) => {
  for (const [name, [x, y, z]] of Object.entries(pose)) {
    const b = model.getObjectByName(name);
    if (b) b.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)));
  }
};
const skinnedIn = (model) => {
  let s = null;
  model.traverse((o) => {
    if (!s && o.isSkinnedMesh) s = o;
  });
  return s;
};

// (the fixture at three poses, side by side)
const chains = (batched, skin) => ({ scene, camera }) => {
  camera.position.set(0, 1, 4.2);
  camera.lookAt(0, 0.8, 0);
  lights(scene);
  const figs = [0.6, 2.1, 4.4].map((t, i) => {
    const f = fixtureFigure({ segments: 5, colour: [0xd8a070, 0x70a0d8, 0xa0d870][i] });
    bend(f.bones, t);
    f.model.position.set(i * 1.1 - 1.1, 0, 0);
    f.model.rotation.y = i * 0.4;
    return f;
  });
  if (!batched) for (const f of figs) scene.add(f.model);
  else {
    const batch = createFigureBatch({ mesh: figs[0].mesh, max: 4, skin: skin ?? withSkin });
    // (each fixture's own geometry: one batch a figure, as three bodies)
    for (const f of figs) {
      const b = f === figs[0] ? batch : createFigureBatch({ mesh: f.mesh, max: 1, skin: skin ?? withSkin });
      b.add(f.model, f.mesh);
      b.update();
      scene.add(b.mesh);
    }
  }
};

// (the dancer, twice, at the gallery's two poses: one batch, two instances)
const dancers = (batched, skin) => async ({ scene, camera }) => {
  camera.position.set(0, 1.1, 3.4);
  camera.lookAt(0, 0.9, 0);
  lights(scene);
  const got = await loadGltf(FOLK.dancer.url);
  const models = POSES.map((pose, i) => {
    const m = clone(got.scene);
    m.position.set(i * 1.0 - 0.5, 0, 0);
    m.rotation.y = i ? -0.5 : 0.4;
    m.updateMatrixWorld(true);
    turn(m, pose);
    return m;
  });
  if (!batched) for (const m of models) scene.add(m);
  else {
    const batch = createFigureBatch({ mesh: skinnedIn(models[0]), max: 4, skin: skin ?? withSkin });
    for (const m of models) batch.add(m);
    batch.update();
    scene.add(batch.mesh);
  }
};

// (a chain with a morph target set, as a grip's curl is: lib/three/grip.js;
// the skin laid after the morph, where three's own goes)
const morphed = (batched, skin) => ({ scene, camera }) => {
  camera.position.set(0, 1, 3.2);
  camera.lookAt(0, 0.8, 0);
  lights(scene);
  const f = fixtureFigure({ segments: 4, colour: 0xd8a070 });
  const g = f.mesh.geometry;
  const p = g.attributes.position;
  const bulge = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) bulge[i * 3] = p.getX(i) * 0.9 * Math.sin((p.getY(i) / 1.6) * Math.PI);
  g.morphAttributes.position = [new THREE.Float32BufferAttribute(bulge, 3)];
  g.morphTargetsRelative = true;
  f.mesh.updateMorphTargets();
  f.mesh.morphTargetInfluences[0] = 0.8;
  bend(f.bones, 1.4);
  if (!batched) scene.add(f.model);
  else {
    const b = createFigureBatch({ mesh: f.mesh, max: 1, skin: skin ?? withSkin });
    b.add(f.model, f.mesh);
    b.update();
    scene.add(b.mesh);
  }
};

export default {
  'fl6-figures:chains': { node: chains(false), classic: chains(true) },
  'fl6-figures:dancers': { node: dancers(false), classic: dancers(true) },
  'fl6-figures:chains-nodes': { node: chains(true, withSkinNodes), classic: chains(false) },
  'fl6-figures:dancers-nodes': { node: dancers(true, withSkinNodes), classic: dancers(false) },
  'fl6-figures:morph': { node: morphed(false), classic: morphed(true) },
  'fl6-figures:morph-nodes': { node: morphed(true, withSkinNodes), classic: morphed(false) },
};
