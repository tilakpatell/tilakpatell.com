// The Mega Seed rush, drawn (./seeds.js has its rules): while a rush runs,
// each seed still lying round town floats a metre up, turning and bobbing,
// with a pale gold shaft of light over it that's seen across the town. A
// seed is a fat brown teardrop, pointed at the top, its husk shaggy and
// furrowed, warm from within so it reads against the grass: Meshy's model
// (public/models/c137/rm/megaseed.glb, handed to useModel once ../street.js
// has it), and till then, or if it won't load, the same shape turned on a
// lathe in code. Picked up, it's gone; between rushes there's nothing to
// see. Two draw calls for the lot (the seeds, the shafts), both instanced;
// the shafts are light, not a thing, so they're kept out of the ink and cast
// no shadow.
//
//   buildSeeds({ gradientMap, tier }) → { group, noInk, update(t, seeds), useModel(scene), dispose() }

import * as THREE from 'three';
import { grain } from '../../../../lib/three/grain';
import { SEEDS } from './plan';

const LIFT = 1.0; // a seed's middle off the ground
const TALL = 0.6; // a seed's height (m)
const SHAFT = 16; // the shaft's height (m)
const TMP = new THREE.Object3D();
// the teardrop's outline, [radius, height] from its foot up: a round bottom
// swelling to its widest a third of the way up, then tapering to a point
const TEARDROP = [
  [0, 0],
  [0.09, 0.01],
  [0.16, 0.05],
  [0.2, 0.12],
  [0.21, 0.2],
  [0.19, 0.3],
  [0.15, 0.4],
  [0.1, 0.49],
  [0.05, 0.56],
  [0.012, 0.6],
  [0, 0.6],
];

export function buildSeeds({ gradientMap = null, tier = 'high' } = {}) {
  const group = new THREE.Group();
  group.name = 'mega-seeds';
  // a seed: a teardrop turned on a lathe, round at the foot and drawn to a
  // point, 0.6 m tall (sixteen round), its middle at the origin
  let seedGeo = new THREE.LatheGeometry(TEARDROP.map(([r, y]) => new THREE.Vector2(r, y)), 16);
  seedGeo.translate(0, -0.3, 0);
  seedGeo.computeVertexNormals();
  // (its husk: bark's furrows, strong, on the show's brown, with a low ember under it)
  let seedMat = grain(new THREE.MeshToonMaterial({ color: 0x7a4a2c, emissive: 0x5a2a0c, emissiveIntensity: 0.55, gradientMap }), 'bark', { strength: 0.8, tier });
  const seeds = new THREE.InstancedMesh(seedGeo, seedMat, SEEDS.length);
  seeds.name = 'mega-seeds:seeds';
  seeds.castShadow = true;
  seeds.frustumCulled = false; // (spread across the town: their bounds are the instances', not the geometry's)
  // the shaft: an open cone of light, wider at its foot, sixteen round
  const shaftGeo = new THREE.CylinderGeometry(0.1, 0.42, SHAFT, 16, 1, true);
  shaftGeo.translate(0, SHAFT / 2, 0);
  const shaftMat = new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true });
  const shafts = new THREE.InstancedMesh(shaftGeo, shaftMat, SEEDS.length);
  shafts.name = 'mega-seeds:shafts';
  shafts.frustumCulled = false;
  shafts.renderOrder = 2;
  seeds.count = 0;
  shafts.count = 0;
  group.add(seeds, shafts);

  return {
    group,
    noInk: [shafts],
    // `seeds`: those still lying round (./seeds.js's seedsLeft), each { id, x, z }
    update(t, left) {
      const n = left.length;
      seeds.count = n;
      shafts.count = n;
      group.visible = n > 0;
      if (!n) return;
      for (let i = 0; i < n; i++) {
        const s = left[i];
        // (each on its own beat, from where it lies, so they don't bob as one)
        const k = s.x * 0.37 + s.z * 0.21;
        TMP.position.set(s.x, LIFT + Math.sin(t * 2.2 + k) * 0.18, s.z);
        TMP.rotation.set(0.18, t * 1.6 + k, 0);
        TMP.scale.setScalar(1);
        TMP.updateMatrix();
        seeds.setMatrixAt(i, TMP.matrix);
        TMP.position.set(s.x, 0, s.z);
        TMP.rotation.set(0, 0, 0);
        TMP.scale.set(1, 0.92 + Math.sin(t * 3 + k) * 0.08, 1);
        TMP.updateMatrix();
        shafts.setMatrixAt(i, TMP.matrix);
      }
      seeds.instanceMatrix.needsUpdate = true;
      shafts.instanceMatrix.needsUpdate = true;
      shaftMat.opacity = 0.26 + Math.sin(t * 4) * 0.06;
    },
    // the model in place of the stand-in: its first mesh, stood as tall as
    // the stand-in (0.6 m) with its middle where the stand-in's is, warm from
    // within as the stand-in is. False if it has no mesh.
    useModel(scene) {
      let mesh = null;
      scene.traverse((o) => {
        if (!mesh && o.isMesh) mesh = o;
      });
      if (!mesh) return false;
      scene.updateMatrixWorld(true);
      const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      geo.computeBoundingBox();
      const box = geo.boundingBox;
      const mid = box.getCenter(new THREE.Vector3());
      const k = TALL / Math.max(1e-6, box.max.y - box.min.y);
      geo.translate(-mid.x, -mid.y, -mid.z).scale(k, k, k);
      const mat = mesh.material.clone();
      // (the file's own copies go; its texture is the clone's now)
      mesh.geometry.dispose();
      mesh.material.dispose();
      if (mat.emissive) {
        mat.emissive.setHex(0x3a1806);
        mat.emissiveIntensity = 0.5;
      }
      seedGeo.dispose();
      seedMat.dispose();
      seedGeo = geo;
      seedMat = mat;
      seeds.geometry = geo;
      seeds.material = mat;
      return true;
    },
    dispose() {
      seedGeo.dispose();
      seedMat.map?.dispose();
      seedMat.dispose();
      shaftGeo.dispose();
      shaftMat.dispose();
    },
  };
}
