// The zones carved into Astra's ground (the design: docs/superpowers/specs/
// 2026-12-15-dot-matrix-gaming-world-design.md, "The ground"). The masks are
// the registry's (../zones/registry.js's masksOf), applied in order:
//   plazas: the ground levelled to the plaza's height inside it, blending back
//     to Astra's over its edge;
//   paths: (outside the plazas) the ground along a path's line is the line's own smoothed height
//     (the ground under it averaged over the path's width either side, along it),
//     blending back over a width either side, so a path never steps;
//   water: a pond or a river cut `depth` under the ground its banks stand on.
//
// Pure: no three.js. A grid is ./patch.js's { n, step, half, heights }.
//
//   carve(grid, { plazas, paths, water }) → a new grid, the heights carved
//   smoothstep(a, b, x), lineDistance(x, z, points) → { d, t } (t: 0…1 along the line by length)

import { outside } from '../zones/registry.js';

export function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function lineDistance(x, z, points) {
  let best = Infinity;
  let at = 0;
  let run = 0;
  let total = 0;
  for (let k = 1; k < points.length; k++) total += Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]);
  for (let k = 1; k < points.length; k++) {
    const [ax, az] = points[k - 1];
    const [bx, bz] = points[k];
    const vx = bx - ax;
    const vz = bz - az;
    const len = Math.hypot(vx, vz);
    const u = len ? Math.min(1, Math.max(0, ((x - ax) * vx + (z - az) * vz) / (len * len))) : 0;
    const d = Math.hypot(x - (ax + vx * u), z - (az + vz * u));
    if (d < best) {
      best = d;
      at = total ? (run + u * len) / total : 0;
    }
    run += len;
  }
  return { d: best, t: at };
}

// a point along a line at t (0…1 by length)
function pointOn(points, t) {
  const lens = [];
  let total = 0;
  for (let k = 1; k < points.length; k++) total += lens[k - 1] = Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]);
  let left = t * total;
  for (let k = 1; k < points.length; k++) {
    if (left <= lens[k - 1] || k === points.length - 1) {
      const u = lens[k - 1] ? Math.min(1, left / lens[k - 1]) : 0;
      return [points[k - 1][0] + (points[k][0] - points[k - 1][0]) * u, points[k - 1][1] + (points[k][1] - points[k - 1][1]) * u];
    }
    left -= lens[k - 1];
  }
  return points[0];
}

function sampler({ n, step, half, heights }) {
  return (x, z) => {
    const fx = Math.min(n - 1, Math.max(0, (x + half) / step));
    const fz = Math.min(n - 1, Math.max(0, (z + half) / step));
    const i = Math.min(n - 2, Math.floor(fx));
    const j = Math.min(n - 2, Math.floor(fz));
    const u = fx - i;
    const v = fz - j;
    const h = (a, b) => heights[b * n + a];
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  };
}

// a path's height along its line: the ground under it, averaged over a stretch
// either side so the bumps go (sampled every few metres and read back linearly)
function profileOf(path, height) {
  const pts = path.points;
  let total = 0;
  for (let k = 1; k < pts.length; k++) total += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
  const count = Math.max(2, Math.ceil(total / 4) + 1);
  const raw = Array.from({ length: count }, (_, k) => height(...pointOn(pts, k / (count - 1))));
  const reach = Math.max(2, Math.round((path.width * 2) / 4));
  const smooth = raw.map((_, k) => {
    let s = 0;
    let c = 0;
    for (let m = Math.max(0, k - reach); m <= Math.min(count - 1, k + reach); m++) s += raw[m], c++;
    return s / c;
  });
  return (t) => {
    const f = t * (count - 1);
    const k = Math.min(count - 2, Math.floor(f));
    return smooth[k] + (smooth[k + 1] - smooth[k]) * (f - k);
  };
}

export function carve(grid, { plazas = [], paths = [], water = [] } = {}) {
  const { n, step, half } = grid;
  const heights = Float32Array.from(grid.heights);
  const each = (f) => {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) f(j * n + i, i * step - half, j * step - half);
  };

  for (const p of plazas) {
    const zone = { centre: p.centre, plaza: p };
    each((k, x, z) => {
      const w = 1 - smoothstep(0, p.edge, outside(zone, x, z));
      if (w > 0) heights[k] += (p.level - heights[k]) * w;
    });
  }

  // (a path gives way to a plaza: on it, the plaza's level stands)
  const free = (x, z) => plazas.reduce((f, p) => f * smoothstep(0, p.edge, outside({ centre: p.centre, plaza: p }, x, z)), 1);
  for (const path of paths) {
    const along = profileOf(path, sampler({ n, step, half, heights }));
    const half_ = path.width / 2;
    each((k, x, z) => {
      const { d, t } = lineDistance(x, z, path.points);
      const w = (1 - smoothstep(half_, half_ + path.width, d)) * free(x, z);
      if (w > 0) heights[k] += (along(t) - heights[k]) * w;
    });
  }

  const banks = sampler({ n, step, half, heights: Float32Array.from(heights) });
  for (const pond of water) {
    each((k, x, z) => {
      let d;
      let bank;
      if (pond.shape === 'disc') {
        d = Math.hypot(x - pond.centre[0], z - pond.centre[1]) - pond.radius;
        bank = banks(pond.centre[0] + pond.radius, pond.centre[1]);
      } else {
        const hit = lineDistance(x, z, pond.points);
        d = hit.d - pond.width / 2;
        bank = banks(...pointOn(pond.points, hit.t));
      }
      const w = 1 - smoothstep(0, Math.max(step, pond.width ?? pond.radius) * 0.5, d);
      const bed = Math.min(heights[k], bank - pond.depth);
      if (w > 0) heights[k] += (bed - heights[k]) * w;
    });
  }

  return { n, step, half, heights };
}
