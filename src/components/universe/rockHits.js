// The rocks the ship can hit: the home belt, the rim, the debris streams
// between the wonders, and a world's own debris ring (belt.js's beltRocks,
// deepspace.js's debrisRocks, planets.js's `rockRing`: the same rocks the
// meshes draw). Pure (no three.js), so it's tested in
// Node; the scene sweeps the ship's way each frame against the fields it's
// near and plays out what a hit does.
//
// A field's rocks go into a grid of cells (each rock into every cell its
// sphere, padded, reaches), and a sweep walks the cells along the ship's
// way from last frame to this one, in steps of half a cell, testing only
// the rocks in them. At super speed a frame's way is a thousand units long,
// so the rocks it passes between frames are still found.
//
// What a hit does depends on how fast it was going and how big the rock is:
// at the boost or under, a rock about the ship's size or smaller breaks with
// a bump and a bigger one is glanced off (the scene's rockMeet, so a belt is
// threaded, not walled); above it (the pulse drive, super speed), the shields take it, more
// the faster and the bigger the rock (rockDamage), and the ship's knocked
// back under the pulse drive.
//
// rockGrid(rocks, cell) → grid; sweep(grid, from, to, radius, hidden) →
// { i, t, at } | null; rockDamage(speed, r); toBelt(p, angle) → p in a
// turning ring's own frame; nearRing(from, to, band) → whether a way comes
// near a ring at all; worldRing(ring, centre) → { local(p, t), back(p, t),
// near(from, to) }: a world's debris ring's frame (tilted, turning as one)

export const ROCK_HIT = {
  fast: 14, // past this (the boost, 12, and a little), a rock does damage
  base: 6, // shields a hit takes, at least
  perSize: 7, // and for each unit of the rock's size
  perSpeed: 0.05, // and for each unit a second past `fast` (a rock at the pulse drive's 300 is as bad as ever)
  most: 45, // at most, a hit
  cool: 0.35, // seconds after a hit before another counts
  gone: 60, // seconds a smashed rock is gone for
  slow: 0.3, // the share of its speed the ship keeps after a hit
  breaks: 0.3, // a rock smaller than this (its radius; the ship's about as long) breaks as the ship meets it at the boost or under, as every rock once did; bigger, the ship glances off it (handling.js's glanceShip)
};

// how far past a rock's own radius a grid looks for it (a quarter cell, the
// most a point of the way can be from the step it's tested at, and the
// widest ship that's swept, half a unit)
const PAD = (cell) => cell / 4 + 0.5;
const key = (ix, iy, iz) => `${ix},${iy},${iz}`;

// rocks: [{ x, y, z, r }]
export function rockGrid(rocks, cell = 12) {
  const cells = new Map();
  rocks.forEach((o, i) => {
    const reach = o.r + PAD(cell);
    const x0 = Math.floor((o.x - reach) / cell);
    const x1 = Math.floor((o.x + reach) / cell);
    const y0 = Math.floor((o.y - reach) / cell);
    const y1 = Math.floor((o.y + reach) / cell);
    const z0 = Math.floor((o.z - reach) / cell);
    const z1 = Math.floor((o.z + reach) / cell);
    for (let ix = x0; ix <= x1; ix++)
      for (let iy = y0; iy <= y1; iy++)
        for (let iz = z0; iz <= z1; iz++) {
          const k = key(ix, iy, iz);
          const list = cells.get(k);
          if (list) list.push(i);
          else cells.set(k, [i]);
        }
  });
  return { cell, cells, rocks };
}

// The first rock (not one of `hidden`) the way from `from` to `to` comes
// within `radius` (half a unit at most) of: { i, t (0 … 1 along the way),
// at (the ship's middle when it touches) }, or null.
export function sweep(grid, from, to, radius, hidden = null) {
  const { cell, cells, rocks } = grid;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const steps = Math.max(1, Math.ceil(len / (cell / 2)));
  const seen = new Set();
  let best = null;
  for (let s = 0; s <= steps; s++) {
    const k = s / steps;
    const list = cells.get(key(Math.floor((from.x + dx * k) / cell), Math.floor((from.y + dy * k) / cell), Math.floor((from.z + dz * k) / cell)));
    if (!list) continue;
    for (const i of list) {
      if (seen.has(i) || hidden?.has(i)) continue;
      seen.add(i);
      const o = rocks[i];
      const t = touch(from, dx, dy, dz, len, o, o.r + radius);
      if (t !== null && (!best || t < best.t)) best = { i, t };
    }
    // nothing nearer can come in a later step than one already found
    if (best && best.t * len < (k * len) - cell) break;
  }
  if (!best) return null;
  return { i: best.i, t: best.t, at: { x: from.x + dx * best.t, y: from.y + dy * best.t, z: from.z + dz * best.t } };
}

// where along the way (0 … 1) it first comes within `reach` of the rock's
// middle, or null if it never does
function touch(from, dx, dy, dz, len, o, reach) {
  const fx = from.x - o.x;
  const fy = from.y - o.y;
  const fz = from.z - o.z;
  const c = fx * fx + fy * fy + fz * fz - reach * reach;
  if (c <= 0) return 0; // already in it
  if (len < 1e-9) return null;
  const a = len * len;
  const b = 2 * (fx * dx + fy * dy + fz * dz);
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t >= 0 && t <= 1 ? t : null;
}

// shields a hit takes at `speed` from a rock `r` across
export const rockDamage = (speed, r) => (speed <= ROCK_HIT.fast ? 0 : Math.min(ROCK_HIT.most, ROCK_HIT.base + ROCK_HIT.perSize * r + ROCK_HIT.perSpeed * (speed - ROCK_HIT.fast)));

const ORIGIN = Object.freeze([0, 0, 0]);

// a point on the map in the frame of a ring turned `angle` about y (the
// belt and the rim turn round the sun)
// (`at`: what the ring goes round, layout.js's HOME_BAND.at, the Sun's own place; the point comes back in the ring's
// frame, its middle the origin)
export function toBelt(p, angle, at = ORIGIN) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const x = p.x - at[0];
  const z = p.z - at[2];
  return { x: x * c - z * s, y: p.y - at[1], z: x * s + z * c };
}

// whether the way from `from` to `to` comes near a ring ({ inner, outer,
// height } round the y axis, as layout.js's HOME_BAND and RIM are) at all: worth
// sweeping. Its nearest and furthest from the axis, against the ring's
// inner and outer edges, and its height against the ring's
export function nearRing(from, to, band, margin = 5) {
  // (about the band's own middle, `band.at`: the origin for a band that names none)
  const [ax, ay, az] = band.at ?? ORIGIN;
  const fx = from.x - ax;
  const fz = from.z - az;
  const tx = to.x - ax;
  const tz = to.z - az;
  const dx = tx - fx;
  const dz = tz - fz;
  const l2 = dx * dx + dz * dz;
  const k = l2 > 1e-9 ? Math.min(1, Math.max(0, -(fx * dx + fz * dz) / l2)) : 0;
  const near = Math.hypot(fx + dx * k, fz + dz * k);
  const far = Math.max(Math.hypot(fx, fz), Math.hypot(tx, tz));
  const top = band.height / 2 + margin;
  return near <= band.outer + margin && far >= band.inner - margin && Math.min(from.y, to.y) - ay <= top && Math.max(from.y, to.y) - ay >= -top;
}

// the box round a field's rocks, and whether a way comes into it (the
// debris streams: worth sweeping)
export function boxOf(rocks) {
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const o of rocks) {
    min.x = Math.min(min.x, o.x - o.r);
    min.y = Math.min(min.y, o.y - o.r);
    min.z = Math.min(min.z, o.z - o.r);
    max.x = Math.max(max.x, o.x + o.r);
    max.y = Math.max(max.y, o.y + o.r);
    max.z = Math.max(max.z, o.z + o.r);
  }
  return { min, max };
}
export function nearBox(from, to, { min, max }, margin = 2) {
  // the way's own box against the field's: a way that crosses the box's
  // corner without entering it is swept anyway, which costs only a sweep
  return Math.min(from.x, to.x) <= max.x + margin && Math.max(from.x, to.x) >= min.x - margin && Math.min(from.y, to.y) <= max.y + margin && Math.max(from.y, to.y) >= min.y - margin && Math.min(from.z, to.z) <= max.z + margin && Math.max(from.z, to.z) >= min.z - margin;
}

// A world's debris ring (planets.js's `rockRing`: Invincible's): tilted by
// `tilt` (a quaternion, { x, y, z, w }) about the world's middle, `centre`,
// and turning as one about its own axis at `spin` radians a second, so its
// rocks stand still in its frame and are swept as the belt's are. `centre` is
// read at each call, a vector ({ x, y, z }) or an [x, y, z] the world's place
// is kept in: the world goes round its star, and its ring with it. `local`
// takes a point on the map into that frame at time t, `back` brings one out;
// `near`: whether a way comes within the ring's outer edge (`out`) at all.
export function worldRing({ tilt, spin, out }, centre) {
  const turn = (v, q, sign) => {
    // v turned by q (its conjugate for sign -1): v + 2w(u × v) + 2u × (u × v)
    const ux = q.x * sign;
    const uy = q.y * sign;
    const uz = q.z * sign;
    const tx = 2 * (uy * v.z - uz * v.y);
    const ty = 2 * (uz * v.x - ux * v.z);
    const tz = 2 * (ux * v.y - uy * v.x);
    return { x: v.x + q.w * tx + (uy * tz - uz * ty), y: v.y + q.w * ty + (uz * tx - ux * tz), z: v.z + q.w * tz + (ux * ty - uy * tx) };
  };
  const mid = () => (Array.isArray(centre) ? centre : [centre.x, centre.y, centre.z]);
  return {
    local: (p, t) => {
      const [cx, cy, cz] = mid();
      return toBelt(turn({ x: p.x - cx, y: p.y - cy, z: p.z - cz }, tilt, -1), -spin * t);
    },
    back: (p, t) => {
      const [cx, cy, cz] = mid();
      const v = turn(toBelt(p, spin * t), tilt, 1);
      return { x: v.x + cx, y: v.y + cy, z: v.z + cz };
    },
    near: (from, to, margin = 5) => {
      const [cx, cy, cz] = mid();
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dz = to.z - from.z;
      const l2 = dx * dx + dy * dy + dz * dz;
      const k = l2 > 1e-9 ? Math.min(1, Math.max(0, -((from.x - cx) * dx + (from.y - cy) * dy + (from.z - cz) * dz) / l2)) : 0;
      return Math.hypot(from.x + dx * k - cx, from.y + dy * k - cy, from.z + dz * k - cz) <= out + margin;
    },
  };
}
