import { CEILING, COLLIDERS, WALLS, WAREHOUSE, inWarehouse } from './layout';

// ── the camera keeps inside the walls and under the ceiling ──
// (upstairs, anything head high or taller stops it all the way up: over a
// fridge or a vending machine there's half a metre under the ceiling tiles,
// and the camera sat in it, looking at the top of the thing)
const BLOCKERS = COLLIDERS.filter((c) => c.top).map((c) => ({
  ...c,
  top: c.x < 25 && c.top >= 1.5 ? CEILING : c.top,
  radius: c.kind === 'circle' ? c.r : Math.hypot(c.w, c.d) / 2,
  sin: Math.sin(c.turn || 0),
  cos: Math.cos(c.turn || 0),
}));
function boxDist(b, x, z) {
  const dx = x - b.x;
  const dz = z - b.z;
  return Math.max(Math.abs(dx * b.cos - dz * b.sin) - b.w / 2, Math.abs(dx * b.sin + dz * b.cos) - b.d / 2);
}
function segHits(walls, ax, az, bx, bz) {
  for (const [x0, z0, x1, z1] of walls) {
    const d1 = (bx - ax) * (z0 - az) - (bz - az) * (x0 - ax);
    const d2 = (bx - ax) * (z1 - az) - (bz - az) * (x1 - ax);
    const d3 = (x1 - x0) * (az - z0) - (z1 - z0) * (ax - x0);
    const d4 = (x1 - x0) * (bz - z0) - (z1 - z0) * (bx - x0);
    if (d1 * d2 < 0 && d3 * d4 < 0) return true;
  }
  return false;
}
function nearWall(walls, x, z, pad) {
  for (const [x0, z0, x1, z1] of walls) {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - (x0 + t * dx), z - (z0 + t * dz)) < pad) return true;
  }
  return false;
}
// the walls and the furniture near a line from `from` to `to` (only those can stop it)
const nearWalls = [];
const nearBlockers = [];
function gather(from, to, pad) {
  const x0 = Math.min(from.x, to.x) - pad;
  const x1 = Math.max(from.x, to.x) + pad;
  const z0 = Math.min(from.z, to.z) - pad;
  const z1 = Math.max(from.z, to.z) + pad;
  nearWalls.length = 0;
  nearBlockers.length = 0;
  for (const w of WALLS) if (Math.max(w[0], w[2]) >= x0 && Math.min(w[0], w[2]) <= x1 && Math.max(w[1], w[3]) >= z0 && Math.min(w[1], w[3]) <= z1) nearWalls.push(w);
  for (const c of BLOCKERS) {
    const r = c.radius;
    if (c.x + r >= x0 && c.x - r <= x1 && c.z + r >= z0 && c.z - r <= z1) nearBlockers.push(c);
  }
}
// how far from `from` to `to` the camera can go, as a fraction
export function clearance(from, to) {
  const N = 14;
  gather(from, to, 0.5);
  let px = from.x;
  let pz = from.z;
  for (let i = 1; i <= N; i++) {
    const k = i / N;
    const x = from.x + (to.x - from.x) * k;
    const y = from.y + (to.y - from.y) * k;
    const z = from.z + (to.z - from.z) * k;
    const roof = x < 25 ? CEILING : inWarehouse(x, z) ? WAREHOUSE.roof : Infinity;
    let bad = y > roof - 0.18 || segHits(nearWalls, px, pz, x, z) || nearWall(nearWalls, x, z, 0.22);
    if (!bad) for (const c of nearBlockers) if (y < c.top + 0.1 && (c.kind === 'circle' ? Math.hypot(x - c.x, z - c.z) < c.r + 0.18 : boxDist(c, x, z) < 0.18)) bad = true;
    if (bad) return Math.max(0.12, (i - 1) / N);
    px = x;
    pz = z;
  }
  return 1;
}
