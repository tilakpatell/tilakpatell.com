// The gaming world's ground, made once a visit: Astra's patch sampled into
// its grid (./patch.js), the zones carved into it (./carve.js) and painted
// (./splat.js). Pure, so it runs in ./ground.worker.js off the page, or here
// where there is no worker (the tests, Node).
//
//   makeGround({ step, masks, registry }) → { grid, splat, far, farSplat, ms }
//     (far: patch.js's ring to the horizon, painted by its slope alone)

import { STEP, farGrid, sampleGrid } from './patch.js';
import { carve } from './carve.js';
import { splatGrid } from './splat.js';

export function makeGround({ step = STEP, masks, registry }) {
  const t = Date.now();
  const grid = carve(sampleGrid({ step }), masks);
  const splat = splatGrid(grid, masks, registry);
  const far = farGrid();
  const farSplat = splatGrid(far, {}, registry);
  return { grid, splat, far, farSplat, ms: Date.now() - t };
}
