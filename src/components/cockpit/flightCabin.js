// Prepare the seat off-screen. A ship swap can overtake either the model load
// or the shader warm-up, so each request owns its scene and reflection target.
import * as THREE from 'three';
import { disposeTree } from '../../lib/three/renderer';
import { cabinEnvironment, pilotProbeLook } from './cabin';

export async function prepareFlightCabin({ build, kind, options, region, camera, warm, current }) {
  const pmrem = new THREE.PMREMGenerator(options.renderer);
  const scene = new THREE.Scene();
  let built;
  let probe;
  const dispose = () => {
    scene.environment = null;
    probe?.dispose();
    if (!built) return;
    built.dispose?.();
    disposeTree(built.inside);
    disposeTree(built.outside);
  };

  try {
    try {
      built = await build({ ...options, level: { id: options.tier }, pmrem });
      if (current() && !built.environment) {
        probe = cabinEnvironment(pmrem, pilotProbeLook(kind, region, built.rig, built.eye));
      }
    } finally {
      pmrem.dispose();
    }
    if (current()) {
      scene.add(built.inside);
      scene.environment = built.environment ?? probe;
      scene.environmentIntensity = built.envIntensity ?? 0.35;
      await warm(scene, camera, scene);
      if (current()) return { built, scene, dispose };
    }
  } catch (error) {
    dispose();
    throw error;
  }
  dispose();
  return null;
}
