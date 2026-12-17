// The ships' light bake, the parts with no Blender in them: a second UV set
// that splits no vertex, and the cuts made from the bake's 16-bit masters
// (scripts/ship-light-bake.mjs runs them; scripts/blender/ships/bake_ship_light.py
// bakes between the two).
//
// The unwrap. A ship's hull that is drawn flat-shaded is already cut into
// islands, each a run of triangles that share corners. Where every island is
// flat, each can be laid on its own plane at its true size with no
// distortion and no new seam, so the vertex count, the order and anything
// keyed to them (a per-vertex bake, a signature) stay as they are. Islands
// in one plane that meet along an edge are joined into one chart, so a deck
// cut into many islands by its colour sheet's tiling bakes with no seam.
//
//   islands(index, vertexCount) → { of: island per triangle, count }
//   charts({ positions, index }) → { of: chart per triangle, count, folds: islands that are not flat }
//   flatten({ positions, index }, of) → { uv: metres in each chart's own plane, rects: [{ w, h }] }
//   pack(rects, { size, gutter, scale? }) → the same by their rectangles (quick)
//   packShapes(shapes, { size, cell, gap, scale? }) → { scale: texels a metre, placed: [{ x, y, turned }] }
//   cellsOf(shape, placed, scale, cell) → the atlas cells a placed chart covers
//   unwrap({ positions, index }, { size, cell, gap, scale?, shapes? }) → { uv in [0, 1], of: chart per triangle, report }
//
// The cuts. Blender writes each pass at the finest size; the lighter levels
// are the same bake, averaged over the texels that were baked, then each
// level's gutter is filled again at its own size so nothing reads black.
//
//   raster(uv, index, size, idOf?, stats?) → Int32Array: the id of the triangle at each texel's centre (0: none)
//   dilate(channels, has, size, passes) → fills texels next to baked ones from their mean, in place
//   cut(channels, has, size, factor) → { values, has } at size / factor
//   dither(values, size) → Uint8Array, 0..1 to 0..255 with an 8 × 8 Bayer threshold (no bias, no steps)
//   bentNormal(skyByDirection, sky, normal) → the unit bent normal

const FLAT = 0.9998; // cos 1.1°: an island whose triangles all face within this of its mean is flat
const PLANE = 0.005; // m: two flat islands this close to one plane are in it

function finder(n) {
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const join = (a, b) => {
    a = find(a);
    b = find(b);
    if (a !== b) parent[b] = a;
  };
  return { find, join };
}

// compact ids, in the order each root is first met
function compact(n, root) {
  const ids = new Map();
  const of = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const r = root(i);
    if (!ids.has(r)) ids.set(r, ids.size);
    of[i] = ids.get(r);
  }
  return { of, count: ids.size };
}

export function islands(index, vertexCount) {
  const { find, join } = finder(vertexCount);
  const tris = index.length / 3;
  for (let t = 0; t < tris; t++) {
    join(index[3 * t], index[3 * t + 1]);
    join(index[3 * t], index[3 * t + 2]);
  }
  return compact(tris, (t) => find(index[3 * t]));
}

// a triangle's (unnormalised) normal: twice its area along it
function cross(p, a, b, c) {
  const ux = p[3 * b] - p[3 * a], uy = p[3 * b + 1] - p[3 * a + 1], uz = p[3 * b + 2] - p[3 * a + 2];
  const vx = p[3 * c] - p[3 * a], vy = p[3 * c + 1] - p[3 * a + 1], vz = p[3 * c + 2] - p[3 * a + 2];
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
}

const unit = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return l > 0 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 0, 0];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// each group's mean normal (by area), the largest triangle's when they cancel,
// and whether every triangle with an area faces within FLAT of it
function planes({ positions, index }, of, count) {
  const sum = Array.from({ length: count }, () => [0, 0, 0]);
  const largest = Array.from({ length: count }, () => ({ area: 0, n: [0, 0, 1] }));
  const point = Array.from({ length: count }, () => null);
  const tris = index.length / 3;
  for (let t = 0; t < tris; t++) {
    const n = cross(positions, index[3 * t], index[3 * t + 1], index[3 * t + 2]);
    const g = of[t], s = sum[g];
    s[0] += n[0];
    s[1] += n[1];
    s[2] += n[2];
    const area = Math.hypot(n[0], n[1], n[2]);
    if (area > largest[g].area) largest[g] = { area, n: unit(n) };
    point[g] ??= index[3 * t];
  }
  const normal = sum.map((s, g) => (Math.hypot(s[0], s[1], s[2]) > 1e-3 * largest[g].area ? unit(s) : largest[g].n));
  const flat = new Uint8Array(count).fill(1);
  for (let t = 0; t < tris; t++) {
    const n = cross(positions, index[3 * t], index[3 * t + 1], index[3 * t + 2]);
    if (Math.hypot(n[0], n[1], n[2]) < 1e-12) continue;
    if (dot(unit(n), normal[of[t]]) < FLAT) flat[of[t]] = 0;
  }
  const offset = normal.map((n, g) => (point[g] == null ? 0 : n[0] * positions[3 * point[g]] + n[1] * positions[3 * point[g] + 1] + n[2] * positions[3 * point[g] + 2]));
  return { normal, flat, offset };
}

// Flat islands in one plane that touch, at a corner or where one's corner
// lies on the other's edge (a T-junction shares no edge): each pair once to
// `pair`. Islands are grouped by their plane, then swept along one axis.
const TOUCH = 0.01; // m
function touching({ positions, index }, island, { normal, flat, offset }, pair) {
  const groups = new Map();
  for (let g = 0; g < island.count; g++) {
    if (!flat[g]) continue;
    const n = normal[g];
    const k = `${Math.round(n[0] * 1000)},${Math.round(n[1] * 1000)},${Math.round(n[2] * 1000)},${Math.round(offset[g] / PLANE)}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(g);
  }
  const tris = Array.from({ length: island.count }, () => []);
  for (let t = 0; t < index.length / 3; t++) if (flat[island.of[t]]) tris[island.of[t]].push(t);
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const n = normal[members[0]];
    const u = unit(Math.abs(n[0]) < 0.9 ? [0, n[2], -n[1]] : [-n[2], 0, n[0]]);
    const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const at = (v) => [positions[3 * v] * u[0] + positions[3 * v + 1] * u[1] + positions[3 * v + 2] * u[2], positions[3 * v] * w[0] + positions[3 * v + 1] * w[1] + positions[3 * v + 2] * w[2]];
    const shapes = members.map((g) => {
      const segs = [], points = [];
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const t of tris[g]) {
        const p = [at(index[3 * t]), at(index[3 * t + 1]), at(index[3 * t + 2])];
        for (let e = 0; e < 3; e++) {
          segs.push([p[e], p[(e + 1) % 3]]);
          points.push(p[e]);
          x0 = Math.min(x0, p[e][0]); x1 = Math.max(x1, p[e][0]);
          y0 = Math.min(y0, p[e][1]); y1 = Math.max(y1, p[e][1]);
        }
      }
      return { g, segs, points, x0: x0 - TOUCH, y0: y0 - TOUCH, x1: x1 + TOUCH, y1: y1 + TOUCH };
    });
    shapes.sort((a, b) => a.x0 - b.x0);
    const near = (p, [a, b]) => {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const l = dx * dx + dy * dy;
      const s = l > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
      return Math.hypot(p[0] - a[0] - s * dx, p[1] - a[1] - s * dy) < TOUCH;
    };
    const meets = (A, B) => A.points.some((p) => B.segs.some((s) => near(p, s))) || B.points.some((p) => A.segs.some((s) => near(p, s)));
    const open = [];
    for (const s of shapes) {
      for (let i = open.length - 1; i >= 0; i--) if (open[i].x1 < s.x0) open.splice(i, 1);
      for (const o of open) if (o.y0 <= s.y1 && s.y0 <= o.y1 && meets(o, s)) pair(o.g, s.g);
      open.push(s);
    }
  }
}

export function charts(mesh) {
  const { positions, index } = mesh;
  const island = islands(index, positions.length / 3);
  const { normal, flat, offset } = planes(mesh, island.of, island.count);
  // edges by where their ends are (a millimetre), not by index: islands meet
  // where their corners coincide but are not shared
  const key = (v) => `${Math.round(positions[3 * v] * 1000)},${Math.round(positions[3 * v + 1] * 1000)},${Math.round(positions[3 * v + 2] * 1000)}`;
  const keys = new Map();
  const at = (v) => {
    let k = keys.get(v);
    if (k === undefined) keys.set(v, (k = key(v)));
    return k;
  };
  const edges = new Map();
  const tris = index.length / 3;
  for (let t = 0; t < tris; t++) {
    for (let e = 0; e < 3; e++) {
      const [a, b] = [at(index[3 * t + e]), at(index[3 * t + ((e + 1) % 3)])];
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      const g = island.of[t];
      const list = edges.get(k);
      if (!list) edges.set(k, [g]);
      else if (!list.includes(g)) list.push(g);
    }
  }
  const { find, join } = finder(island.count);
  const coplanar = (a, b) => flat[a] && flat[b] && dot(normal[a], normal[b]) > FLAT && Math.abs(offset[a] - offset[b]) < PLANE;
  for (const list of edges.values()) {
    for (let i = 1; i < list.length; i++) if (coplanar(list[0], list[i])) join(list[0], list[i]);
  }
  touching(mesh, island, { normal, flat, offset }, (a, b) => coplanar(a, b) && join(a, b));
  const { of, count } = compact(tris, (t) => find(island.of[t]));
  let folds = 0;
  for (let g = 0; g < island.count; g++) if (!flat[g]) folds++;
  return { of, count, folds };
}

// Andrew's monotone chain over [x, y] pairs
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const q of p) {
    while (lower.length >= 2 && turn(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  for (const q of p.reverse()) {
    while (upper.length >= 2 && turn(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

export function flatten(mesh, of) {
  const { positions, index } = mesh;
  const count = of.reduce((a, c) => Math.max(a, c), -1) + 1; // (not a spread: a room has more triangles than a call has arguments)
  const { normal } = planes(mesh, of, count);
  const nv = positions.length / 3;
  const chartOf = new Int32Array(nv).fill(-1);
  for (let i = 0; i < index.length; i++) chartOf[index[i]] = of[Math.floor(i / 3)];
  const members = Array.from({ length: count }, () => []);
  for (let v = 0; v < nv; v++) if (chartOf[v] >= 0) members[chartOf[v]].push(v);
  const uv = new Float32Array(2 * nv);
  const rects = [];
  for (let c = 0; c < count; c++) {
    const n = normal[c];
    const t = unit(Math.abs(n[0]) < 0.9 ? [0, n[2], -n[1]] : [-n[2], 0, n[0]]); // n × x, or n × y
    const b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
    const flat = members[c].map((v) => {
      const p = [positions[3 * v], positions[3 * v + 1], positions[3 * v + 2]];
      return [dot(p, t), dot(p, b)];
    });
    // the tightest rectangle has a side along an edge of the hull
    const h = hull(flat);
    let best = { area: Infinity, cos: 1, sin: 0 };
    for (let i = 0; i < Math.max(1, h.length); i++) {
      const [a, q] = [h[i] ?? [0, 0], h[(i + 1) % h.length] ?? [1, 0]];
      const l = Math.hypot(q[0] - a[0], q[1] - a[1]);
      if (!(l > 0)) continue;
      const [cos, sin] = [(q[0] - a[0]) / l, (q[1] - a[1]) / l];
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const [x, y] of h) {
        const [u, w] = [x * cos + y * sin, -x * sin + y * cos];
        x0 = Math.min(x0, u); x1 = Math.max(x1, u);
        y0 = Math.min(y0, w); y1 = Math.max(y1, w);
      }
      const area = (x1 - x0) * (y1 - y0);
      if (area < best.area) best = { area, cos, sin, x0, y0, w: x1 - x0, h: y1 - y0 };
    }
    if (!Number.isFinite(best.area)) best = { cos: 1, sin: 0, x0: flat[0]?.[0] ?? 0, y0: flat[0]?.[1] ?? 0, w: 0, h: 0 };
    members[c].forEach((v, i) => {
      const [x, y] = flat[i];
      uv[2 * v] = x * best.cos + y * best.sin - best.x0;
      uv[2 * v + 1] = -x * best.sin + y * best.cos - best.y0;
    });
    rects.push({ w: best.w, h: best.h });
  }
  return { uv, rects };
}

// Bottom-left skyline packing of the charts' rectangles at `scale` texels a
// metre, each grown by `gutter` texels and laid on its long side; throws when
// they do not fit. Quick (seconds for the Star Destroyer's 26,000 charts), but
// a triangle wastes half its rectangle: packShapes is the bake's.
function skyline(rects, size, gutter, scale) {
  const dims = rects.map((r) => {
    const [w, h] = [Math.ceil(r.w * scale) + gutter, Math.ceil(r.h * scale) + gutter];
    return h > w ? { w: h, h: w, turned: true } : { w, h, turned: false };
  });
  const order = dims.map((_, i) => i).sort((a, b) => dims[b].h - dims[a].h || dims[b].w - dims[a].w || a - b);
  let line = [{ x: 0, y: 0, w: size }];
  const placed = new Array(rects.length);
  for (const i of order) {
    const { w, h, turned } = dims[i];
    if (w > size || h > size) throw new Error('a chart is larger than the map');
    let best = null;
    for (let s = 0; s < line.length; s++) {
      const x = line[s].x;
      if (x + w > size) break;
      let y = 0;
      for (let j = s, end = x + w; j < line.length && line[j].x < end; j++) y = Math.max(y, line[j].y);
      if (y + h <= size && (!best || y < best.y)) best = { x, y };
    }
    if (!best) throw new Error('the charts do not fit');
    placed[i] = { x: best.x, y: best.y, turned };
    const [x0, x1] = [best.x, best.x + w];
    const next = [];
    for (const seg of line) {
      const [a, b] = [seg.x, seg.x + seg.w];
      if (b <= x0 || a >= x1) next.push(seg);
      else {
        if (a < x0) next.push({ x: a, y: seg.y, w: x0 - a });
        if (a < x1 && b > x1) next.push({ x: x1, y: seg.y, w: b - x1 });
      }
    }
    next.push({ x: x0, y: best.y + h, w });
    next.sort((a, b) => a.x - b.x);
    line = [];
    for (const seg of next) {
      const last = line[line.length - 1];
      if (last && last.y === seg.y && last.x + last.w === seg.x) last.w += seg.w;
      else line.push({ ...seg });
    }
  }
  return placed;
}

// → { scale: texels a metre, the largest found that fits; placed: [{ x, y (texels), turned }] }
export function pack(rects, { size, gutter, scale }) {
  if (scale) return { scale, placed: skyline(rects, size, gutter, scale) };
  const area = rects.reduce((a, r) => a + r.w * r.h, 0);
  let hi = size / Math.sqrt(Math.max(area, 1e-12));
  let lo = 0, best = null;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    try {
      best = { scale: mid, placed: skyline(rects, size, gutter, mid) };
      lo = mid;
    } catch {
      hi = mid;
    }
  }
  if (!best) throw new Error('the charts do not fit at any scale');
  return best;
}

// The cells (`cell` texels square) a chart covers at `scale` texels a metre,
// conservatively: every cell its triangles touch. `turned`: laid with its
// axes swapped. → Uint8Array of w × h cells, with w and h.
function cover(shape, scale, cell, turned) {
  const k = scale / cell;
  const [W, H] = turned ? [shape.h, shape.w] : [shape.w, shape.h];
  const w = Math.max(1, Math.ceil(W * k + 1e-9)), h = Math.max(1, Math.ceil(H * k + 1e-9));
  const grid = new Uint8Array(w * h);
  for (const tri of shape.tris) {
    const p = tri.map(([a, b]) => (turned ? [b * k, a * k] : [a * k, b * k]));
    const s = Math.sign((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0])) || 1;
    const x0 = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0]))), x1 = Math.min(w - 1, Math.floor(Math.max(p[0][0], p[1][0], p[2][0])));
    const y0 = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1]))), y1 = Math.min(h - 1, Math.floor(Math.max(p[0][1], p[1][1], p[2][1])));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        // the cell is clear of the triangle when all four corners are outside one edge
        let out = false;
        for (let e = 0; e < 3 && !out; e++) {
          const [a, b] = [p[e], p[(e + 1) % 3]];
          const f = (cx, cy) => s * ((b[0] - a[0]) * (cy - a[1]) - (b[1] - a[1]) * (cx - a[0]));
          out = f(x, y) < 0 && f(x + 1, y) < 0 && f(x, y + 1) < 0 && f(x + 1, y + 1) < 0;
        }
        if (!out) grid[y * w + x] = 1;
      }
    }
  }
  return { grid, w, h };
}

// a cover's rows as runs [row, from, to), grown by `gap` cells all round (the rows from −gap): each row's runs
// widened by `gap`, then each row the union of the widened runs within `gap` rows of it
function runs({ grid, w, h }, gap) {
  const wide = [];
  for (let y = 0; y < h; y++) {
    const row = [];
    for (let x = 0; x < w; ) {
      if (!grid[y * w + x]) {
        x++;
        continue;
      }
      const start = x;
      while (x < w && grid[y * w + x]) x++;
      row.push([start - gap, x + gap]);
    }
    wide.push(row);
  }
  const rows = [];
  for (let y = -gap; y < h + gap; y++) {
    const spans = [];
    for (let yy = Math.max(0, y - gap); yy <= Math.min(h - 1, y + gap); yy++) spans.push(...wide[yy]);
    spans.sort((p, q) => p[0] - q[0]);
    let cur = null;
    for (const [p, q] of spans) {
      if (cur && p <= cur[1]) cur[1] = Math.max(cur[1], q);
      else {
        if (cur) rows.push([y, cur[0], cur[1]]);
        cur = [p, q];
      }
    }
    if (cur) rows.push([y, cur[0], cur[1]]);
  }
  return rows;
}

// The cells a placed chart covers, in the atlas's grid
export function cellsOf(shape, { x, y, turned }, scale, cell) {
  const c = cover(shape, scale, cell, turned);
  const out = [];
  for (let j = 0; j < c.h; j++) for (let i = 0; i < c.w; i++) if (c.grid[j * c.w + i]) out.push([x / cell + i, y / cell + j]);
  return out;
}

// Bottom-left placement of each chart by its own cells, largest first, `gap`
// cells clear of every other; throws when one does not fit.
function place(shapes, G, cell, gap, scale) {
  const occ = new Uint8Array(G * G);
  const longest = new Int32Array(G).fill(G); // the longest free run in each row
  const measure = (y) => {
    let best = 0, run = 0;
    for (let x = 0, at = y * G; x < G; x++, at++) {
      run = occ[at] ? 0 : run + 1;
      if (run > best) best = run;
    }
    longest[y] = best;
  };
  const order = shapes.map((_, i) => i).sort((a, b) => shapes[b].w * shapes[b].h - shapes[a].w * shapes[a].h || a - b);
  const placed = new Array(shapes.length);
  let low = 0;
  // where the last chart of each grown size went: the next of that size starts there (exact for the same
  // shape, since the atlas only fills; another shape of that size may miss a hole above it)
  const hint = new Map();
  for (const i of order) {
    const s = shapes[i];
    const turned = s.h > s.w;
    const c = cover(s, scale, cell, turned);
    const grown = runs(c, gap);
    // the test runs, widest first, and the narrowest a row must hold
    const need = new Map();
    for (const [r, a, b] of grown) need.set(r, Math.max(need.get(r) ?? 0, b - a));
    const tests = [...grown].sort((p, q) => q[2] - q[1] - (p[2] - p[1]));
    const size = `${c.w}×${c.h}`;
    let at = null;
    for (let y = Math.max(low, hint.get(size) ?? 0); y + c.h <= G && !at; y++) {
      let room = true;
      for (const [r, n] of need) {
        const yy = y + r;
        if (yy >= 0 && yy < G && longest[yy] < Math.min(n, G)) { room = false; break; }
      }
      if (!room) continue;
      for (let x = 0; x + c.w <= G; ) {
        let skip = 0;
        for (const [r, a, b] of tests) {
          const yy = y + r;
          if (yy < 0 || yy >= G) continue;
          const [from, to] = [Math.max(0, x + a), Math.min(G, x + b)];
          for (let xx = to - 1; xx >= from; xx--) {
            if (occ[yy * G + xx]) {
              skip = xx - (x + a) + 1;
              break;
            }
          }
          if (skip) break;
        }
        if (!skip) {
          at = { x, y };
          break;
        }
        x += skip;
      }
    }
    if (!at) throw new Error('the charts do not fit');
    for (let j = 0; j < c.h; j++) {
      for (let k = 0; k < c.w; k++) if (c.grid[j * c.w + k]) occ[(at.y + j) * G + at.x + k] = 1;
      measure(at.y + j);
    }
    while (low < G && longest[low] === 0) low++;
    hint.set(size, at.y);
    placed[i] = { x: at.x * cell, y: at.y * cell, turned };
  }
  return placed;
}

// Charts packed by their shapes into a `size` square of `cell`-texel cells, `gap` cells apart:
// shapes are [{ tris: [[[a, b] × 3], …] in metres, each chart's own, from 0; w, h: its extent }].
// → { scale: texels a metre, the largest found that fits; placed: [{ x, y (texels), turned }] }
export function packShapes(shapes, { size, cell, gap, scale, steps = 7 }) {
  const G = Math.floor(size / cell);
  if (scale) return { scale, placed: place(shapes, G, cell, gap, scale) };
  const area = shapes.reduce((n, s) => n + s.tris.reduce((m, [p, q, r]) => m + Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2, 0), 0);
  // down from a full square until one fits, then halve the interval: a fit is never larger than `hi`
  let hi = size / Math.sqrt(Math.max(area, 1e-12)), lo = 0, best = null;
  for (let s = hi * 0.9; !best; s *= 0.85) {
    if (s < hi * 1e-4) throw new Error('the charts do not fit at any scale');
    try {
      best = { scale: s, placed: place(shapes, G, cell, gap, s) };
      lo = s;
    } catch {
      hi = s;
    }
  }
  for (let i = 0; i < steps; i++) {
    const mid = (lo + hi) / 2;
    try {
      best = { scale: mid, placed: place(shapes, G, cell, gap, mid) };
      lo = mid;
    } catch {
      hi = mid;
    }
  }
  return best;
}

export function raster(uv, index, size, idOf = () => 1, stats = null) {
  const ids = new Int32Array(size * size);
  const tris = index.length / 3;
  for (let t = 0; t < tris; t++) {
    const [a, b, c] = [index[3 * t], index[3 * t + 1], index[3 * t + 2]];
    const [ax, ay, bx, by, cx, cy] = [uv[2 * a] * size, uv[2 * a + 1] * size, uv[2 * b] * size, uv[2 * b + 1] * size, uv[2 * c] * size, uv[2 * c + 1] * size];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (area === 0) continue;
    const s = Math.sign(area);
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(size - 1, Math.ceil(Math.max(ax, bx, cx) - 0.5));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(size - 1, Math.ceil(Math.max(ay, by, cy) - 0.5));
    const id = idOf(t);
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5;
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5;
        const e0 = s * ((bx - ax) * (py - ay) - (by - ay) * (px - ax));
        const e1 = s * ((cx - bx) * (py - by) - (cy - by) * (px - bx));
        const e2 = s * ((ax - cx) * (py - cy) - (ay - cy) * (px - cx));
        if (e0 < 0 || e1 < 0 || e2 < 0) continue;
        const k = y * size + x;
        if (stats && ids[k] && ids[k] !== id) stats.overlap++;
        ids[k] = id;
      }
    }
  }
  return ids;
}

export function unwrap(mesh, { size, cell, gap, scale = null, shapes: exact = false }) {
  const { of, count, folds } = charts(mesh);
  const { uv: local, rects } = flatten(mesh, of);
  const shapes = rects.map((r) => ({ ...r, tris: [] }));
  for (let t = 0; t < mesh.index.length / 3; t++) {
    shapes[of[t]].tris.push([0, 1, 2].map((k) => [local[2 * mesh.index[3 * t + k]], local[2 * mesh.index[3 * t + k] + 1]]));
  }
  const packed = exact ? packShapes(shapes, { size, cell, gap, scale }) : pack(rects, { size, gutter: cell * gap, scale });
  const { placed } = packed;
  scale = packed.scale;
  const nv = mesh.positions.length / 3;
  const chartOf = new Int32Array(nv).fill(-1);
  for (let i = 0; i < mesh.index.length; i++) chartOf[mesh.index[i]] = of[Math.floor(i / 3)];
  const uv = new Float32Array(2 * nv);
  for (let v = 0; v < nv; v++) {
    const c = chartOf[v];
    if (c < 0) continue;
    const p = placed[c];
    const [a, b] = p.turned ? [local[2 * v + 1], local[2 * v]] : [local[2 * v], local[2 * v + 1]];
    uv[2 * v] = (p.x + a * scale) / size;
    uv[2 * v + 1] = (p.y + b * scale) / size;
  }
  const stats = { overlap: 0 };
  const ids = raster(uv, mesh.index, size, (t) => of[t] + 1, stats);
  let covered = 0;
  for (const id of ids) if (id) covered++;
  return {
    uv,
    of,
    report: { charts: count, folds, scale, metresPerTexel: 1 / scale, gutter: cell * gap, overlap: stats.overlap, fill: covered / (size * size) },
  };
}

export function dilate(channels, has, size, passes) {
  const C = channels.length;
  const sum = new Float64Array(C);
  // the empty texels beside baked ones, then each pass's new ring
  let ring = [];
  const queued = new Uint8Array(size * size);
  const neighbours = (k, visit) => {
    const x = k % size, y = (k - x) / size;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= size) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx;
        if ((dx || dy) && xx >= 0 && xx < size) visit(yy * size + xx);
      }
    }
  };
  for (let k = 0; k < size * size; k++) {
    if (!has[k]) continue;
    neighbours(k, (j) => {
      if (!has[j] && !queued[j]) {
        queued[j] = 1;
        ring.push(j);
      }
    });
  }
  for (let p = 0; p < passes && ring.length; p++) {
    const values = new Float32Array(ring.length * C);
    ring.forEach((k, i) => {
      sum.fill(0);
      let n = 0;
      neighbours(k, (j) => {
        if (!has[j]) return;
        n++;
        for (let c = 0; c < C; c++) sum[c] += channels[c][j];
      });
      for (let c = 0; c < C; c++) values[i * C + c] = sum[c] / n;
    });
    ring.forEach((k, i) => {
      has[k] = 1;
      for (let c = 0; c < C; c++) channels[c][k] = values[i * C + c];
    });
    const next = [];
    for (const k of ring) {
      neighbours(k, (j) => {
        if (!has[j] && !queued[j]) {
          queued[j] = 1;
          next.push(j);
        }
      });
    }
    ring = next;
  }
}

export function cut(channels, has, size, factor) {
  const s = size / factor, C = channels.length;
  const values = channels.map(() => new Float32Array(s * s));
  const h = new Uint8Array(s * s);
  const sum = new Float64Array(C);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      let n = 0;
      sum.fill(0);
      for (let dy = 0; dy < factor; dy++) {
        const row = (y * factor + dy) * size + x * factor;
        for (let dx = 0; dx < factor; dx++) {
          const k = row + dx;
          if (!has[k]) continue;
          n++;
          for (let c = 0; c < C; c++) sum[c] += channels[c][k];
        }
      }
      if (!n) continue;
      h[y * s + x] = 1;
      for (let c = 0; c < C; c++) values[c][y * s + x] = sum[c] / n;
    }
  }
  return { values, has: h };
}

const BAYER = (() => {
  const m = [[0]];
  let b = m;
  for (let n = 1; n < 8; n *= 2) b = [...b.map((r) => [...r.map((v) => 4 * v), ...r.map((v) => 4 * v + 2)]), ...b.map((r) => [...r.map((v) => 4 * v + 3), ...r.map((v) => 4 * v + 1)])];
  return b.map((r) => r.map((v) => (v + 0.5) / 64));
})();

export function dither(values, size) {
  const out = new Uint8Array(values.length);
  for (let i = 0; i < values.length; i++) {
    const x = i % size, y = Math.floor(i / size);
    out[i] = Math.min(255, Math.max(0, Math.floor(values[i] * 255 + BAYER[y & 7][x & 7])));
  }
  return out;
}

export function bentNormal(skyByDirection, sky, normal) {
  if (!(sky > 1e-4)) return normal;
  const d = skyByDirection.map((e) => 2 * e - sky);
  const l = Math.hypot(...d);
  if (!(l > 1e-4) || dot(d, normal) <= 0) return normal;
  return d.map((x) => x / l);
}
