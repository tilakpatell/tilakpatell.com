import { nurseryNoise } from './nurseryNoise';

self.onmessage = () => {
  const voxels = nurseryNoise();
  self.postMessage(voxels, [voxels.buffer]);
};
