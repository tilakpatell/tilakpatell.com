// The sky's grain: noise that tiles, made once in code (nothing to fetch),
// two scales of it in one map so the look reads both at once: R the fine
// break-up galaxy/sky.js's look always had (its grain at 40 to the sphere),
// G finer still (its grain at 110). Fine enough that its repeat doesn't
// show; anything coarser the look works out itself. With its mipmaps, so
// where it is finer than the pixels it fades to even.
//
// skyGrain() → a THREE.DataTexture, the same one every time

import * as THREE from 'three';
import { tileFbm } from '../../../lib/texture';

const SIZE = 256;
let made = null;

export function skyGrain() {
  if (made) return made;
  const scales = [tileFbm(11, { base: 8, octaves: 5 }), tileFbm(23, { base: 22, octaves: 3 })];
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      for (let c = 0; c < 2; c++) data[i + c] = Math.round(Math.min(1, Math.max(0, scales[c](x / SIZE, y / SIZE))) * 255);
      data[i + 3] = 255;
    }
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  made = t;
  return t;
}
