// The first-years walking up the platform toward Hagrid (station.js). They
// walked to a line short of him and were sent fifty metres back down the
// platform from there, in the middle of the platform's shot: a figure gone
// from the picture as you watched. Now they come up to the line and stand,
// one behind another, the first at the line. A line that moves back (on the
// cut into Hagrid's close, which nobody may walk across) sends whoever is
// past it back down the platform: only ever on a cut. Pure.
//
//   walkOn(walkers, dt, line, { gap, key, back }) → walkers, each { [key], v } moved along `key` ('x' on
//     the platform, 'z' up the stair: steps.js's climbers, who once went 44 m back down from the top
//     in the stair's shot, and Hagrid, kept ahead of the first of them, back with them), and `stood`
//     (at its place in the queue, not walking)

export const GAP = 0.9; // m between one standing first-year and the next
export const BACK = 50; // m a first-year past a line moved back goes down the platform

export function walkOn(walkers, dt, line, { gap = GAP, key = 'x', back = BACK } = {}) {
  for (const w of walkers) if (w[key] > line + 1e-6) w[key] -= back;
  // (the one furthest up first: each stops a gap behind the one in front)
  const order = walkers.map((w, i) => i).sort((a, b) => walkers[b][key] - walkers[a][key]);
  let front = line;
  for (const i of order) {
    const w = walkers[i];
    const next = w[key] + w.v * dt;
    if (next >= front) {
      w[key] = Math.max(w[key], front);
      w.stood = true;
    } else {
      w[key] = next;
      w.stood = false;
    }
    front = Math.min(front, w[key]) - gap;
  }
  return walkers;
}
