// What the walk goes round on the grounds (moved out of module.js as it was,
// names kept): a collider's outline as a row of small circles, and the ones
// near a point.
//
//   solidsOf(colliders) → [{ at: [x, z], r }]: a box as its outline's circles, a circle as itself
//   near(list, x, z, reach) → those of the list within reach of x, z

const REACH = 26; // m round you the walls are looked at for the walk
const STEP_AROUND = 0.7; // m between the stones a wall is walked round as

// a box’s outline as a row of small circles, which is what the walk goes round
function outline(box) {
  const c = Math.cos(box.turn ?? 0);
  const s = Math.sin(box.turn ?? 0);
  const P = (u, v) => [box.at[0] + u * c + v * s, box.at[1] - u * s + v * c];
  const hw = box.w / 2;
  const hd = box.d / 2;
  const corners = [P(-hw, -hd), P(hw, -hd), P(hw, hd), P(-hw, hd)];
  const r = Math.min(0.5, Math.max(0.25, Math.min(box.w, box.d) / 2));
  const out = [];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i];
    const [bx, bz] = corners[(i + 1) % 4];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / STEP_AROUND));
    for (let k = 0; k < n; k++) out.push({ at: [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n], r });
  }
  return out;
}
export function solidsOf(colliders) {
  return colliders.flatMap((c) => (c.kind === 'box' ? outline(c) : [{ at: c.at, r: c.r }]));
}
export const near = (list, x, z, reach = REACH) => list.filter((s) => Math.abs(s.at[0] - x) < reach + s.r && Math.abs(s.at[1] - z) < reach + s.r);
