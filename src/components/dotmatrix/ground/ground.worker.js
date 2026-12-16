// ./ground.js off the page: the zones' registry is built here from the same
// list, so only the step crosses over, and the grid and the splat come back
// as transferred buffers.

import { makeGround } from './ground.js';
import { registry } from '../zones/index.js';

self.onmessage = ({ data }) => {
  const made = makeGround({ step: data.step, masks: registry.masksOf(), registry });
  self.postMessage(made, [made.grid.heights.buffer, made.splat.buffer, made.far.heights.buffer, made.farSplat.buffer]);
};
