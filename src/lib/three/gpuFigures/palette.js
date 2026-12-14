// A batch of figures' bones in one texture (lane FL6): a row a drawn figure
// (its instance), `bones` × 3 texels across (./pose.js's rows: three of
// four floats a bone), in floats. Written by the CPU once a frame, read by
// the skin (./skin.js) by instance and bone.
//
// createPalette({ bones, max }) → { data, texture, uniform, at(row), moveRow(from, to), commit(), dispose() }
//   at(row): where a figure's rows start in `data`
//   moveRow(from, to): a row copied over another (a batch compacting its
//     drawn figures as one leaves)
//   commit(): the texture sent again, after a frame's rows are written

import * as THREE from 'three';
import { ROW } from './pose';

export function createPalette({ bones, max }) {
  if (!(bones > 0 && max > 0)) throw new Error('createPalette: bones and max must be over 0');
  const width = bones * 3;
  const data = new Float32Array(width * max * 4);
  const texture = new THREE.DataTexture(data, width, max, THREE.RGBAFormat, THREE.FloatType);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  const span = bones * ROW;
  return {
    data,
    texture,
    uniform: { value: texture },
    bones,
    max,
    at: (row) => row * span,
    moveRow(from, to) {
      if (from !== to) data.copyWithin(to * span, from * span, from * span + span);
    },
    commit() {
      texture.needsUpdate = true;
    },
    dispose() {
      texture.dispose();
    },
  };
}
