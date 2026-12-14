// A room’s cube on the classic renderer: the room as it is lit, drawn from
// one point into the six faces of a cube and prefiltered for every
// roughness (three’s PMREM), for its materials to read boxed (./room.js).
// It is the room’s fill light and what its metal shows: no ambient light, no
// picture of some other place. Taken twice over all the rooms, so the second
// time a wall is lit by what the first found bounced (one bounce: a floor’s
// glow on a ceiling). The method is the owner’s reference station’s (its
// main.js’s captureProbes). ./probeNodes.js is its twin on the node renderer.
//
//   createProbe(renderer, { size, near, far }) → {
//     take(scene, at) → a prefiltered cube (a render target: its `texture` is the environment; yours to dispose)
//     dispose() }
//   bakeRooms(renderer, scene, rooms, { size, passes, hide, mirror, light, step }) → Promise, the rooms’
//     cubes set (room.setEnv) and kept on each as room.cube, the one before freed
//     rooms: ./room.js’s (a cube is taken from room.probeAt, in the world, where it has one: a room that is
//     placed; else room.probe);  hide: [Object3D] left out of the cubes (what moves, what is not the room’s);
//     mirror: the mirror’s uniforms (./room.js’s PLANAR_U), its strength nought while the cubes are taken;
//     light(room, pass): the lamps set for that room before its cube is taken (a pool of lights handed to the
//     room you stand in lights one room at a time); what it hands back is called once the cube is taken;  step(done, of): after each cube, awaited (a place to
//     let a frame through);  passes: 2

import * as THREE from 'three';
import { PLANAR_U } from './room';

export function createProbe(renderer, { size = 256, near = 0.1, far = 1000 } = {}) {
  const cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType });
  const camera = new THREE.CubeCamera(near, far, cube);
  const pmrem = new THREE.PMREMGenerator(renderer);
  return {
    take(scene, at) {
      camera.position.copy(at);
      camera.update(renderer, scene);
      return pmrem.fromCubemap(cube.texture);
    },
    dispose() {
      cube.dispose();
      pmrem.dispose();
    },
  };
}

export async function bakeRooms(renderer, scene, rooms, { size = 256, passes = 2, hide = [], mirror = PLANAR_U, light = null, step = null, far = 1000 } = {}) {
  const probe = createProbe(renderer, { size, far });
  const shown = hide.map((o) => o.visible);
  for (const o of hide) o.visible = false;
  const strength = mirror?.uPlanarStrength.value ?? 0;
  if (mirror) mirror.uPlanarStrength.value = 0;
  const was = renderer.getRenderTarget();
  let done = 0;
  try {
    for (let pass = 0; pass < passes; pass++) {
      const taken = [];
      for (const room of rooms) {
        const after = light?.(room, pass);
        renderer.shadowMap.needsUpdate = true;
        taken.push([room, probe.take(scene, room.probeAt ?? room.probe)]);
        after?.();
        await step?.(++done, rooms.length * passes);
      }
      // (all of a pass’s cubes put on together, so no room’s second cube sees another’s first half set)
      for (const [room, target] of taken) {
        const old = room.cube;
        room.cube = target;
        room.setEnv(target.texture);
        old?.dispose();
      }
    }
  } finally {
    hide.forEach((o, i) => {
      o.visible = shown[i];
    });
    if (mirror) mirror.uPlanarStrength.value = strength;
    renderer.setRenderTarget(was);
    probe.dispose();
  }
}
