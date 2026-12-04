// A ghost’s stuff (the design’s §4.10): pale blue-white, lit from inside at
// the edges, the room seen through it, added to what is behind rather than
// covering it. The house ghosts wear it (ghosts.js), and so does Professor
// Binns, who teaches in it (figures.js puts it on any figure dress.js marks a ghost).
//
//   ghostMaterial(tint) → a node material for one of a figure’s meshes

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { cameraPosition, dot, float, normalWorld, normalize, positionWorld, pow, sin, time, vec3 } from 'three/tsl';

export function ghostMaterial(tint = [0.8, 0.9, 1]) {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  m.userData.noHouse = true;
  // (the edges bright where the eye grazes them, the middle faint: a ghost is mostly outline)
  const view = normalize(cameraPosition.sub(positionWorld));
  const rim = pow(float(1).sub(dot(normalize(normalWorld), view).abs()), 2.2);
  const shimmer = sin(time.mul(1.7).add(positionWorld.y.mul(3))).mul(0.06).add(0.94);
  m.colorNode = vec3(...tint).mul(rim.mul(0.85).add(0.12)).mul(shimmer);
  return m;
}
