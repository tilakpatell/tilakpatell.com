// A way round the walls for C-137's walkers (./npc.js). The walkers steer
// straight for their stop and round what's in their way (lib/ai/steer.js's
// avoid: the solids, the people), but a wall is a line, not a thing to go
// round: one whose stop was the far side of a wall or a fence walked into it,
// was held there (./solid.js's settle) and gave up on the stop (npc.js's
// STALLED). Where the line to its stop crosses a wall, it now takes a way
// round: the place's floor as a grid of cells, those too near a wall or a
// solid shut (a person's room from either), A* across it, and the cells pulled
// tight to the few corners it turns at. A line that crosses no wall is left to
// the steering, step for step as it was. Pure, no three.js.
//
//   WAY = { cell, budget, near }: the grid's cell (m); the most cells A* opens
//     before it gives up; how near a corner a walker has passed it (m)
//   crossesWall(a, b, walls) → bool: whether the straight line from a to b
//     crosses a wall ([x0, z0, x1, z1, thick], ./rules.js's)
//   wayGrid(area, { colliders, walls }, { r, own, cell }) → grid: the place's
//     floor ({ x0, x1, z0, z1 }) in cells, shut within r (and a wall's half
//     thickness) of a wall, and where a solid ({ kind: 'circle' | 'box' },
//     ./solid.js's solidsOf) reaches with r round it, its route's own aside
//     (`own`, a Set of ids); built once, lazily, by whoever asks first
//   wayRound(grid, from, to, { budget }) → { corners: [{ x, z }, …], opened } | null:
//     the corners to walk to in turn, the last `to` itself; null if there's no
//     way within the budget (or none at all)

export const WAY = Object.freeze({ cell: 0.5, budget: 20000, near: 0.4 });

// whether segments ab and cd cross (touching counts)
const orient = (ax, az, bx, bz, cx, cz) => Math.sign((bx - ax) * (cz - az) - (bz - az) * (cx - ax));
const onSeg = (ax, az, bx, bz, px, pz) => Math.min(ax, bx) - 1e-9 <= px && px <= Math.max(ax, bx) + 1e-9 && Math.min(az, bz) - 1e-9 <= pz && pz <= Math.max(az, bz) + 1e-9;
function cross(ax, az, bx, bz, cx, cz, dx, dz) {
  const o1 = orient(ax, az, bx, bz, cx, cz);
  const o2 = orient(ax, az, bx, bz, dx, dz);
  const o3 = orient(cx, cz, dx, dz, ax, az);
  const o4 = orient(cx, cz, dx, dz, bx, bz);
  if (o1 !== o2 && o3 !== o4) return true;
  return (o1 === 0 && onSeg(ax, az, bx, bz, cx, cz)) || (o2 === 0 && onSeg(ax, az, bx, bz, dx, dz)) || (o3 === 0 && onSeg(cx, cz, dx, dz, ax, az)) || (o4 === 0 && onSeg(cx, cz, dx, dz, bx, bz));
}

export function crossesWall(a, b, walls = []) {
  for (const w of walls) if (cross(a.x, a.z, b.x, b.z, w[0], w[1], w[2], w[3])) return true;
  return false;
}

// how far (px, pz) is from the segment ab
function toSegment(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const l2 = vx * vx + vz * vz;
  const k = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2)) : 0;
  return Math.hypot(px - (ax + vx * k), pz - (az + vz * k));
}

// whether (px, pz) is inside a solid grown by r
function inSolid(c, px, pz, r) {
  if (c.kind === 'circle') return Math.hypot(px - c.x, pz - c.z) < c.r + r;
  const t = -(c.turn ?? 0);
  const dx = px - c.x;
  const dz = pz - c.z;
  const u = dx * Math.cos(t) - dz * Math.sin(t);
  const v = dx * Math.sin(t) + dz * Math.cos(t);
  return Math.abs(u) < c.w / 2 + r && Math.abs(v) < c.d / 2 + r;
}

export function wayGrid(area, { colliders = [], walls = [] } = {}, { r = 0.3, own = null, cell = WAY.cell } = {}) {
  const nx = Math.max(1, Math.ceil((area.x1 - area.x0) / cell));
  const nz = Math.max(1, Math.ceil((area.z1 - area.z0) / cell));
  const shut = new Uint8Array(nx * nz);
  const cx = (i) => area.x0 + (i + 0.5) * cell;
  const cz = (j) => area.z0 + (j + 0.5) * cell;
  // each thing laid over the cells its reach covers, not every cell over every thing
  const over = (x0, z0, x1, z1, test) => {
    const i0 = Math.max(0, Math.floor((x0 - area.x0) / cell));
    const i1 = Math.min(nx - 1, Math.floor((x1 - area.x0) / cell));
    const j0 = Math.max(0, Math.floor((z0 - area.z0) / cell));
    const j1 = Math.min(nz - 1, Math.floor((z1 - area.z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!shut[j * nx + i] && test(cx(i), cz(j))) shut[j * nx + i] = 1;
  };
  for (const [x0, z0, x1, z1, thick = 0.08] of walls) {
    const reach = r + thick / 2;
    over(Math.min(x0, x1) - reach, Math.min(z0, z1) - reach, Math.max(x0, x1) + reach, Math.max(z0, z1) + reach, (px, pz) => toSegment(px, pz, x0, z0, x1, z1) < reach);
  }
  for (const c of colliders) {
    if (own && c.id != null && own.has(c.id)) continue;
    const reach = (c.kind === 'circle' ? c.r : Math.hypot(c.w, c.d) / 2) + r;
    over(c.x - reach, c.z - reach, c.x + reach, c.z + reach, (px, pz) => inSolid(c, px, pz, r));
  }
  return { area, cell, nx, nz, shut, walls };
}

const cellOf = (g, x, z) => [Math.min(g.nx - 1, Math.max(0, Math.floor((x - g.area.x0) / g.cell))), Math.min(g.nz - 1, Math.max(0, Math.floor((z - g.area.z0) / g.cell)))];
const middle = (g, i, j) => ({ x: g.area.x0 + (i + 0.5) * g.cell, z: g.area.z0 + (j + 0.5) * g.cell });

// the open cell nearest (i, j), ring by ring (a walker pressed to a wall stands in a shut one)
function openNear(g, i, j, rings = 6) {
  if (!g.shut[j * g.nx + i]) return [i, j];
  for (let k = 1; k <= rings; k++) {
    let best = null;
    let bestD = Infinity;
    for (let b = j - k; b <= j + k; b++)
      for (let a = i - k; a <= i + k; a++) {
        if (Math.max(Math.abs(a - i), Math.abs(b - j)) !== k || a < 0 || b < 0 || a >= g.nx || b >= g.nz || g.shut[b * g.nx + a]) continue;
        const d = Math.hypot(a - i, b - j);
        if (d < bestD) [best, bestD] = [[a, b], d];
      }
    if (best) return best;
  }
  return null;
}

// whether a walker can go straight from a to b over open cells (and over no wall)
function open(g, a, b) {
  if (crossesWall(a, b, g.walls)) return false;
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(1, Math.ceil(d / (g.cell / 2)));
  for (let k = 0; k <= n; k++) {
    const [i, j] = cellOf(g, a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n);
    if (g.shut[j * g.nx + i]) return false;
  }
  return true;
}

// a small binary heap of cell indices by their f
function heap(f) {
  const a = [];
  return {
    size: () => a.length,
    push(v) {
      a.push(v);
      let i = a.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (f[a[p]] <= f[a[i]]) break;
        [a[p], a[i]] = [a[i], a[p]];
        i = p;
      }
    },
    pop() {
      const top = a[0];
      const end = a.pop();
      if (a.length) {
        a[0] = end;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1;
          const r = l + 1;
          let m = i;
          if (l < a.length && f[a[l]] < f[a[m]]) m = l;
          if (r < a.length && f[a[r]] < f[a[m]]) m = r;
          if (m === i) break;
          [a[m], a[i]] = [a[i], a[m]];
          i = m;
        }
      }
      return top;
    },
  };
}

const SQ2 = Math.SQRT2;
const STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQ2], [1, -1, SQ2], [-1, 1, SQ2], [-1, -1, SQ2]];

export function wayRound(g, from, to, { budget = WAY.budget } = {}) {
  const s = openNear(g, ...cellOf(g, from.x, from.z));
  const e = openNear(g, ...cellOf(g, to.x, to.z));
  if (!s || !e) return null;
  const { nx, nz, shut } = g;
  const N = nx * nz;
  // (the search's own numbers, kept on the grid and marked by which search wrote them: a street is 360,000
  // cells, and four fresh arrays of them a search were most of its time)
  const m = (g.memo ??= { gs: new Float32Array(N), f: new Float32Array(N), came: new Int32Array(N), seen: new Uint32Array(N), done: new Uint32Array(N), stamp: 0 });
  const stamp = ++m.stamp;
  const { gs, f, came, seen } = m;
  const touch = (k) => {
    if (seen[k] === stamp) return;
    seen[k] = stamp;
    gs[k] = Infinity;
    f[k] = Infinity;
    came[k] = -1;
  };
  const isDone = (k) => m.done[k] === stamp;
  const [ei, ej] = e;
  const h = (i, j) => {
    const dx = Math.abs(i - ei);
    const dz = Math.abs(j - ej);
    return Math.max(dx, dz) + (SQ2 - 1) * Math.min(dx, dz);
  };
  const start = s[1] * nx + s[0];
  const goal = ej * nx + ei;
  touch(start);
  touch(goal);
  gs[start] = 0;
  f[start] = h(s[0], s[1]);
  const q = heap(f);
  q.push(start);
  let opened = 0;
  while (q.size()) {
    const c = q.pop();
    if (isDone(c)) continue;
    m.done[c] = stamp;
    if (c === goal) break;
    if (++opened > budget) return null;
    const ci = c % nx;
    const cj = (c - ci) / nx;
    for (const [di, dj, w] of STEPS) {
      const i = ci + di;
      const j = cj + dj;
      if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
      const k = j * nx + i;
      if (shut[k] || isDone(k)) continue;
      touch(k);
      // (no corner cut between two shut cells)
      if (di && dj && (shut[cj * nx + i] || shut[j * nx + ci])) continue;
      const v = gs[c] + w;
      if (v < gs[k]) {
        gs[k] = v;
        f[k] = v + h(i, j);
        came[k] = c;
        q.push(k);
      }
    }
  }
  if (!isDone(goal)) return null;
  // the cells walked back, then pulled tight: from each corner, on to the farthest cell in a straight open line
  const cells = [];
  for (let c = goal; c !== -1; c = came[c]) cells.push(c);
  cells.reverse();
  const pts = cells.map((c) => middle(g, c % nx, (c - (c % nx)) / nx));
  pts[pts.length - 1] = { x: to.x, z: to.z };
  const corners = [];
  let at = { x: from.x, z: from.z };
  let k = 0;
  while (k < pts.length - 1) {
    let far = k + 1;
    for (let m = pts.length - 1; m > k + 1; m--)
      if (open(g, at, pts[m])) {
        far = m;
        break;
      }
    corners.push(pts[far]);
    at = pts[far];
    k = far;
  }
  if (!corners.length) corners.push({ x: to.x, z: to.z });
  return { corners, opened };
}
