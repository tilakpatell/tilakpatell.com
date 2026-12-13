// The first ground, waited for before the first frame (the 3D side's design,
// lane E, task 5, 2026-12-13). The ground streams in from a worker once it
// is asked for, and it was first asked for by the first frame's step: the
// world was shown as sky and ship, and the ground's shader, then the
// clutter's, were made in the frames after (two programs in the first
// second, three frames with a draw held back, in software). The module's
// prepare asks for it here, a frame at a time, until a leaf stands, so the
// warm draw has the ground in it.
//
//   FIRST_GROUND   ms at most the first frame waits for it (Minecraft waits as long for its first
//     column): a slow worker never holds the flight, and what lands later is readied by the frame guard
//   firstGround({ ask, leaves, frame, now, wait, alive }) → Promise<boolean>   ask() is the ground's
//     update round the ship, leaves() how many stand; true once one does, false at `wait` or when
//     the world is let go. Pure: nothing of three.

export const FIRST_GROUND = 3000;

export async function firstGround({ ask, leaves, frame, now = () => performance.now(), wait = FIRST_GROUND, alive = () => true } = {}) {
  const t0 = now();
  while (leaves() <= 0) {
    if (!alive() || now() - t0 >= wait) return false;
    ask();
    await frame();
  }
  return true;
}
