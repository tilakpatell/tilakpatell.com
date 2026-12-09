// The Mega Seed rush, drawn (./seeds.js has its rules): while a rush runs,
// each seed still lying round town floats a metre up, turning and bobbing,
// gold and lit from within so the bloom takes it, with a pale shaft of light
// over it that's seen across the town. Picked up, it's gone; between rushes
// there's nothing to see. Two draw calls for the lot (the seeds, the shafts),
// both instanced; the shafts are light, not a thing, so they're kept out of
// the ink and cast no shadow.
//
//   buildSeeds({ gradientMap, tier }) → { group, noInk, update(t, seeds), dispose() }

import * as THREE from 'three';
import { grain } from '../../../../lib/three/grain';
import { SEEDS } from './plan';

const LIFT = 1.0; // a seed's middle off the ground
const SHAFT = 16; // the shaft's height (m)
const TMP = new THREE.Object3D();

export function buildSeeds({ gradientMap = null, tier = 'high' } = {}) {
  const group = new THREE.Group();
  group.name = 'mega-seeds';
  // a seed: round and long, pointed by its scale (sixteen round, twelve down)
  const seedGeo = new THREE.SphereGeometry(0.26, 16, 12);
  seedGeo.scale(0.72, 1.15, 0.72);
  // (a seed's skin: a leaf's cells, faint, under the glow)
  const seedMat = grain(new THREE.MeshToonMaterial({ color: 0xffb43a, emissive: 0xffa020, emissiveIntensity: 1.6, gradientMap }), 'leaf', { strength: 0.35, tier });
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
        TMP.rotation.set(0.25, t * 1.6 + k, 0);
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
    dispose() {
      seedGeo.dispose();
      seedMat.dispose();
      shaftGeo.dispose();
      shaftMat.dispose();
    },
  };
}
