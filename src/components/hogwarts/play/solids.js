// What the walk goes round on the grounds (moved out of module.js as it was,
// names kept): a collider's outline as a row of small circles, and the ones
// near a point.
//
//   solidsOf(colliders) → [{ at: [x, z], r }]: a box as its outline's circles, a circle as itself
//   near(list, x, z, reach) → those of the list within reach of x, z
//   keptNear() → kept(x, z, key, all) → near's answer, kept while you stay within KEEP metres of where it was
//     looked at and `key` (what stands: the shut gates, a ship come down) is the same; kept.runs counts the looks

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

// The walls near you, looked at once every few metres and not every frame: the castle is some 3,000 circles,
// and a walk moves a few centimetres a frame. The look reaches KEEP metres further than the walk needs, so
// while you are within KEEP metres of where it was made it still holds every circle within `reach` of you
// (proofs/Proofs/WallsNear.lean), and the walk meets the same walls; `all()` is asked only when it looks.
export const KEEP = 4;
export function keptNear({ reach = REACH, keep = KEEP } = {}) {
  let list = null;
  let x0 = 0;
  let z0 = 0;
  let key0 = null;
  const kept = (x, z, key, all) => {
    if (list && key === key0 && Math.hypot(x - x0, z - z0) <= keep) return list;
    list = near(all(), x, z, reach + keep);
    x0 = x;
    z0 = z;
    key0 = key;
    kept.runs += 1;
    return list;
  };
  kept.runs = 0;
  return kept;
}
