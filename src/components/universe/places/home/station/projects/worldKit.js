// What the Projects station’s rooms share: the sun’s direction, the bay
// layout, the walkable rectangles, and the floor, decal and sign helpers. Part
// of the owner’s reference station’s world.js, converted one for one onto the
// site’s kit.

import * as THREE from 'three';

// (the sun is the sky’s, every station’s: ../worldSky.js)
export { SUN } from '../worldSky';

// Bay layout: centre x, which side of the promenade, accent colour.
export const BAYS = {
  bayA: { cx: 36, front: true, accent: 0x9bbc0f, code: 'A', name: 'GAME BOY EMULATOR' },
  bayB: { cx: 58, front: true, accent: 0xffc35a, code: 'B', name: 'OPEN SOURCE' },
  bayC: { cx: 36, front: false, accent: 0x3ee6b0, code: 'C', name: 'GPU CHECKPOINT-RESTART' },
  bayD: { cx: 58, front: false, accent: 0x6aa8ff, code: 'D', name: 'DEVSPACE' },
};

// Walkable rectangles [x0, x1, z0, z1]; the camera must stay inside their union.
export const WALK = [
  [-21, 21, -29.2, 29],
  [20.5, 24, 9.1, 14.9],
  [23.5, 74.5, 8.7, 15.3],
  [31.7, 40.3, 6.8, 9],
  [28.7, 43.3, -5.3, 7.0],
  [53.7, 62.3, 6.8, 9],
  [50.7, 65.3, -5.3, 7.0],
  [31.7, 40.3, 15, 17.2],
  [28.7, 43.3, 17.0, 29.3],
  [53.7, 62.3, 15, 17.2],
  [50.7, 65.3, 17.0, 29.3],
  [73, 75, 9.1, 14.9],
  [74.7, 99.3, -1.3, 25.3],
  [-14.8, 14.8, -36.2, -29],
];

// ── helpers: his world.js’s floor, decal and sign, which every station’s rooms use, are the shared shell’s now
// (lib/three/built/shell.js) ──
export { floor, decal, sign } from '../../../../../../lib/three/built/shell';
export const hex = (c) => '#' + new THREE.Color(c).getHexString();
