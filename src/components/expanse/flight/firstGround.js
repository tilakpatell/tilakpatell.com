// The first ground, waited for before the first frame (the 3D side's design,
// lane E, task 5, 2026-12-13). The ground streams in from a worker once it
// is asked for, and it was first asked for by the first frame's step: the
// world was shown as sky and ship, and the ground's shader, then the
// clutter's, were made in the frames after (two programs in the first
// second, three frames with a draw held back, in software). The module's
// prepare asks for it here, a frame at a time, until a leaf stands, so the
// warm draw has the ground in it.
//
// Generated solid worlds need a mesh under the ship and at least coarse
// cover out to the horizon. Keep taking worker answers while the models
// load. A worker that stops making progress cannot hold the loader.
// Allow extra time for cold worker imports and high resolution lighting
// only on these worlds, up to three loading windows in total.

export const FIRST_GROUND = 3000;

export async function firstGround({ ask, stats, frame, now = () => performance.now(), wait = FIRST_GROUND, coverWait = 0, depthOnly = false, alive = () => true }) {
  const t0 = now();
  let lastProgress = t0;
  let fewestHoles = Infinity;
  while (alive()) {
    const { leaves, under, holes } = stats();
    // Astra renders its entire horizon. Only the local contact mesh
    // must be ready before the flight can take control there.
    if (leaves > 0 && (!coverWait || (under && (depthOnly || holes === 0)))) return true;
    const t = now();
    if (coverWait && leaves && holes < fewestHoles) {
      fewestHoles = holes;
      lastProgress = t;
    }
    if (coverWait ? t - lastProgress >= coverWait || t - t0 >= 3 * coverWait : t - t0 >= wait) return false;
    ask();
    await frame();
  }
  return false;
}
