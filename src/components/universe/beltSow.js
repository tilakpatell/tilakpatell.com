// Where a belt's rocks are sown, made physical: no two through each other. beltRocks draws each rock where a
// seeded random puts it, and at the home belt's density one pair in about twenty-five sat inside each other, some
// by three-quarters of their size: a hero rock's rubble passed through its neighbour's. apart() pushes every
// overlapping pair away from each other along the line between them, each by half, until none overlaps; a rock
// nobody touches stays exactly where it was drawn.
//
// REACH: how far a rock reaches, in its largest scale: past the baked hero rocks' reach (Lutetia's bounding radius
//   is 1.375 of its mean radius, frag-a's longest half-axis was 1.37 before it; Bennu's is 1.1)
// clearOf(rock) → the distance it keeps from another rock's centre to its own surface
// apart(rocks, { band, passes }) → rocks, moved in place (pure but for that; the same rocks give the same moves),
//   none pushed out of `band` ({ inner, outer, height }: a rock at its edge slides along it instead)

export const REACH = 1.4;

export const clearOf = (rock) => Math.max(rock.sx, rock.sy, rock.sz) * REACH;

export function apart(rocks, { band = null, passes = 64 } = {}) {
  const keep = (r) => {
    if (!band) return;
    const half = band.height / 2;
    r.y = Math.min(half, Math.max(-half, r.y));
    const d = Math.hypot(r.x, r.z);
    const to = Math.min(band.outer, Math.max(band.inner, d));
    if (d > 0 && to !== d) {
      r.x *= to / d;
      r.z *= to / d;
    }
  };
  if (rocks.length < 2) return rocks;
  const clear = rocks.map(clearOf);
  // a grid of cells as wide as two of the 98th-percentile rock, so a rock is weighed only against its neighbours;
  // the few bigger than that are weighed against every rock instead, or their size would set every cell's. A
  // cell's number is hashed: two cells that share one cost a few more pairs weighed (`seen` keeps a pair to once)
  const sorted = [...clear].sort((x, y) => x - y);
  const cut = sorted[Math.floor(0.98 * (sorted.length - 1))];
  const cell = 2 * cut;
  const big = clear.flatMap((c, i) => (c > cut ? [i] : []));
  const hash = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) | 0;
  const seen = new Int32Array(rocks.length).fill(-1);
  // (after the first pass only a pair with a rock that moved in the last can have come to overlap)
  let active = new Uint8Array(rocks.length).fill(1);
  let next = new Uint8Array(rocks.length);
  const settle = (i, j) => {
    const a = rocks[i];
    const b = rocks[j];
    let ux = b.x - a.x;
    let uy = b.y - a.y;
    let uz = b.z - a.z;
    let d = Math.hypot(ux, uy, uz);
    const need = clear[i] + clear[j];
    // (a millionth of the pair is no overlap: rounding, not rock)
    if (d >= need * (1 - 1e-6)) return;
    // (two at one point: apart along the belt's own plane, the same way every time)
    if (d < 1e-9) [ux, uy, uz, d] = [1, 0, 0, 1];
    // (a hair over what is needed, so rounding never leaves a pair just touching)
    const push = ((need - d) * 1.0001) / 2 / d;
    a.x -= ux * push;
    a.y -= uy * push;
    a.z -= uz * push;
    b.x += ux * push;
    b.y += uy * push;
    b.z += uz * push;
    keep(a);
    keep(b);
    next[i] = 1;
    next[j] = 1;
  };
  for (let pass = 0; pass < passes; pass++) {
    const grid = new Map();
    rocks.forEach((r, i) => {
      if (clear[i] > cut) return;
      const k = hash(Math.floor(r.x / cell), Math.floor(r.y / cell), Math.floor(r.z / cell));
      const list = grid.get(k);
      if (list) list.push(i);
      else grid.set(k, [i]);
    });
    seen.fill(-1);
    next.fill(0);
    for (let i = 0; i < rocks.length; i++) {
      if (!active[i] || clear[i] > cut) continue;
      const a = rocks[i];
      const cx = Math.floor(a.x / cell);
      const cy = Math.floor(a.y / cell);
      const cz = Math.floor(a.z / cell);
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++)
            for (const j of grid.get(hash(cx + dx, cy + dy, cz + dz)) ?? []) {
              // (a pair of two that moved is weighed from the first of them alone)
              if (j === i || (active[j] && j < i) || seen[j] === i) continue;
              seen[j] = i;
              settle(i, j);
            }
    }
    // (each big one against the small within its reach, by the grid, and each pair of big ones once, where either moved)
    for (const i of big) {
      const a = rocks[i];
      const reach = Math.ceil((clear[i] + cut) / cell);
      const cx = Math.floor(a.x / cell);
      const cy = Math.floor(a.y / cell);
      const cz = Math.floor(a.z / cell);
      for (let dx = -reach; dx <= reach; dx++)
        for (let dy = -reach; dy <= reach; dy++)
          for (let dz = -reach; dz <= reach; dz++)
            for (const j of grid.get(hash(cx + dx, cy + dy, cz + dz)) ?? []) {
              if (seen[j] === -2 - i || !(active[i] || active[j])) continue;
              seen[j] = -2 - i;
              settle(i, j);
            }
      for (const j of big) if (j > i && (active[i] || active[j])) settle(i, j);
    }
    if (!next.includes(1)) break;
    [active, next] = [next, active];
  }
  return rocks;
}
