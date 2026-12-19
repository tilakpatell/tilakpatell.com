// Prepare the seat off-screen. A ship swap can overtake either the model load
// or the shader warm-up, so each request owns its scene and reflection target.
//
// On the levels with one, the seat's metal, paint and glass reflect the
// cabin as it is lit now and the sky outside (./liveProbe.js, the intro's own
// probe): the first cube is taken here, behind the blink, and the cabin's
// materials fitted to it before their programs are made, so the first frame
// in the seat doesn't compile; the cabin itself is in the cubes after. What's outside is the map's own environment
// (`live.outside()`: a scene with it as its background, turned into the
// ship's frame), never the map drawn again: the map keeps its one live
// environment. The caller takes the next cubes a face a frame (`live`). A
// vehicle's own environment (the RV's desert sky) is its intro's world, not
// space: in the seat the live one takes its place.
//
//   prepareFlightCabin({ build, kind, options, region, camera, warm, current,
//     live }) → { built, scene, live (the probe, or null), dispose } | null
//   live: { size (the cube's), aniso (the most taps a picture's read with at a
//     slant), outside() → the scene of what's out there }, or null for the
//     painted sphere (./cabin.js) alone

import * as THREE from 'three';
import { disposeTree } from '../../lib/three/renderer';
import { cabinEnvironment, pilotProbeLook } from './cabin';
import { createLiveProbe, seatAniso, sharpen } from './liveProbe';

// (what's drawn over the sky in the first cube: nothing)
const SKY_ALONE = new THREE.Scene();

export async function prepareFlightCabin({ build, kind, options, region, camera, warm, current, live = null }) {
  const pmrem = new THREE.PMREMGenerator(options.renderer);
  const scene = new THREE.Scene();
  let built;
  let probe;
  let taken = null;
  // (the generator's kept while a live probe filters through it)
  let pmremKept = false;
  const dispose = () => {
    scene.environment = null;
    probe?.dispose();
    taken?.dispose();
    if (pmremKept) pmrem.dispose();
    if (!built) return;
    built.dispose?.();
    disposeTree(built.inside);
    disposeTree(built.outside);
  };

  try {
    try {
      built = await build({ ...options, level: { id: options.tier }, pmrem });
      // (not the cruiser's: its cel paint reflects nothing; and with a live
      // one, no painted sphere to be replaced before it's ever seen)
      if (current() && live?.size && kind !== 'cruiser') {
        taken = createLiveProbe({ renderer: options.renderer, pmrem, size: live.size });
        pmremKept = true;
      } else if (current() && !built.environment) {
        probe = cabinEnvironment(pmrem, pilotProbeLook(kind, region, built.rig, built.eye));
      }
    } finally {
      if (!pmremKept) pmrem.dispose();
    }
    if (current()) {
      scene.add(built.inside);
      scene.environment = built.environment ?? probe;
      scene.environmentIntensity = built.envIntensity ?? 0.35;
      // (the photoreal Falcon, X-wing and RV at the card's most: liveProbe.js's SHARPEST)
      const aniso = seatAniso(kind, options.renderer, live?.aniso ?? 1);
      if (aniso > 1) sharpen(built.inside, aniso);
      if (taken) {
        // A vehicle's own environment is the intro's world (the RV's desert
        // sky, on every surface), and the seat's out in space: its surfaces
        // read the live one instead. The vehicle still owns its own, and frees it.
        if (built.environment) {
          built.inside.traverse((o) => {
            for (const m of [o.material].flat()) {
              if (m?.envMap !== built.environment) continue;
              m.envMap = null;
              m.needsUpdate = true;
            }
          });
        }
        taken.box(built.inside, built.eye);
        // The first cube is the sky alone; the cabin comes into the next, a
        // face a frame once you're in the seat, its shaders made by then
        // (the warm below, against this cube). Taken with the cabin in it, its
        // every material was made twice, once to be drawn into the cube and
        // once to read it, the first lot all at once in the middle of the flight.
        scene.environment = taken.take(live.outside(), SKY_ALONE, new THREE.Vector3(...built.eye));
        scene.environmentIntensity = built.liveIntensity ?? built.envIntensity ?? 0.35;
        // (what it boxes stays in the seat's depth cover: boxed() in
        // lib/three/light/boxReflect.js says so, as it moves no vertex)
        taken.fit(built.inside);
      }
      await warm(scene, camera, scene);
      if (current()) return { built, scene, live: taken, dispose };
    }
  } catch (error) {
    dispose();
    throw error;
  }
  dispose();
  return null;
}
