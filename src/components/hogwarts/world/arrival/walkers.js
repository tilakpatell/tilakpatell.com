// The first-years walking up the platform toward Hagrid (station.js). They
// walked to a line short of him and were sent fifty metres back down the
// platform from there, in the middle of the platform's shot: a figure gone
// from the picture as you watched. Now they come up to the line and stand,
// one behind another, the first at the line. A line that moves back (on the
// cut into Hagrid's close, which nobody may walk across) sends whoever is
// past it back down the platform: only ever on a cut. Pure.
//
//   walkOn(walkers, dt, line, { gap }) → walkers, each { x, v } given a new x and `stood`
//     (stood: at its place in the queue, not walking)

export const GAP = 0.9; // m between one standing first-year and the next
export const BACK = 50; // m a first-year past a line moved back goes down the platform

export function walkOn(walkers, dt, line, { gap = GAP } = {}) {
  for (const w of walkers) if (w.x > line + 1e-6) w.x -= BACK;
  // (the one furthest up first: each stops a gap behind the one in front)
  const order = walkers.map((w, i) => i).sort((a, b) => walkers[b].x - walkers[a].x);
  let front = line;
  for (const i of order) {
    const w = walkers[i];
    const next = w.x + w.v * dt;
    if (next >= front) {
      w.x = Math.max(w.x, front);
      w.stood = true;
    } else {
      w.x = next;
      w.stood = false;
    }
    front = Math.min(front, w.x) - gap;
  }
  return walkers;
}
