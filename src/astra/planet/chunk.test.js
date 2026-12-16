import { describe, expect, it } from 'vitest';
import { cubePoint, faceOf, nodeKey } from './cubeface.js';
import { TILE, VERTS, buildChunk, drawnVertex, morphK } from './chunk.js';
import { N, groundAt, latticeDir } from './lattice.js';
import { MU, frustumPlanes, lensK, ranges, select } from './select.js';
import { testWorld } from './fixtures/world.js';

// a small world, so a view's selection builds in a test's time: its finest
// level (10) is 0.24 m, as on every world
const W = testWorld(5e3, 400, 0.03);
const START = latticeDir(4, 3, 101, 177);
// the view: ahead along the face's +s, tilted a third down, 60° high, 16:9
// (from orbit, straight down at the planet)
function view(eye, orbit = false) {
  const up = eye.map((v) => v / Math.hypot(...eye));
  const ahead = [1, 0, 0].map((v, k) => v - up[0] * up[k]);
  if (orbit) return frustumPlanes(eye, up.map((v) => -v), ahead, 60, 16 / 9);
  return frustumPlanes(eye, ahead.map((v, k) => v - 0.35 * up[k]), up, 60, 16 / 9);
}

function cache(world) {
  const built = new Map();
  const get = (f, L, i, j) => {
    const k = nodeKey(f, L, i, j);
    if (!built.has(k)) built.set(k, buildChunk(world, f, L, i, j));
    return built.get(k);
  };
  return { get, built };
}

function eyeOver(world, dir, clearance) {
  const r = world.R + groundAt(world, dir) + clearance;
  return [dir[0] * r, dir[1] * r, dir[2] * r];
}

// every boundary vertex of every drawn chunk, by its lattice point's place on
// the cube (exact, whichever face or level made it)
function edges(drawn, get, eye) {
  const at = new Map();
  const list = [];
  for (const d of drawn) {
    const c = get(d.face, d.level, d.i, d.j), M = N * 2 ** d.level;
    for (let y = 0; y < VERTS; y++) for (let x = 0; x < VERTS; x++) {
      if (x && y && x < N && y < N) continue;
      const X = d.i * N + x, Y = d.j * N + y;
      const key = cubePoint(d.face, (2 * X - M) / M, (2 * Y - M) / M).join(',');
      const p = drawnVertex(c, y * VERTS + x, eye, d.range, MU);
      const v = { d, x, y, key, p };
      list.push(v);
      if (!at.has(key)) at.set(key, []);
      at.get(key).push(v);
    }
  }
  return { at, list };
}

// the largest gap, in metres and in pixels, between drawn chunks' edges
function cracks(drawn, get, eye, K) {
  const { at, list } = edges(drawn, get, eye);
  let worst = 0, worstPx = 0, open = 0;
  const gap = (v, q) => {
    const g = Math.hypot(v.p[0] - q[0], v.p[1] - q[1], v.p[2] - q[2]);
    const dist = Math.hypot(v.p[0] - eye[0], v.p[1] - eye[1], v.p[2] - eye[2]);
    worst = Math.max(worst, g);
    worstPx = Math.max(worstPx, (g * K) / dist);
  };
  const byChunk = new Map(list.map((v) => [`${v.d.face}/${v.d.level}/${v.d.i}/${v.d.j}/${v.x}/${v.y}`, v]));
  for (const v of list) {
    const others = at.get(v.key).filter((o) => o.d !== v.d);
    if (others.length) { for (const o of others) gap(v, o.p); continue; }
    // no other chunk has this point: it must sit midway on a coarser chunk's edge
    const along = v.y === 0 || v.y === N ? [1, 0] : [0, 1];
    const nb = [-1, 1].map((s) => byChunk.get(`${v.d.face}/${v.d.level}/${v.d.i}/${v.d.j}/${v.x + s * along[0]}/${v.y + s * along[1]}`));
    const ends = nb.map((n) => n && at.get(n.key).filter((o) => o.d.level === v.d.level - 1));
    if (!ends[0]?.length || !ends[1]?.length) { open++; continue; }
    const a = ends[0][0].p, b = ends[1][0].p;
    gap(v, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
  }
  return { worst, worstPx, open };
}

const K4K = lensK(2160, 60), KLOW = lensK(1080 * 0.5, 60);

describe('a chunk', () => {
  it('is made the same, byte for byte, whatever was made before it', () => {
    const a = buildChunk(W, 2, 5, 9, 17);
    buildChunk(W, 0, 3, 1, 1);
    const b = buildChunk(W, 2, 5, 9, 17);
    expect(new Uint8Array(b.position.buffer)).toEqual(new Uint8Array(a.position.buffer));
    expect(new Uint8Array(b.target.buffer)).toEqual(new Uint8Array(a.target.buffer));
  });

  it('anchors the ground\'s grain to the planet: two neighbours\' tile places agree where they meet, modulo the tile', () => {
    const a = buildChunk(testWorld(6e6), 4, 14, 5000, 7001), b = buildChunk(testWorld(6e6), 4, 14, 5001, 7001);
    // the shared edge's first vertex: a's (N, 0) is b's (0, 0)
    const ta = [0, 1, 2].map((k) => a.tileOrigin[k] + a.position[N * 3 + k]), tb = [0, 1, 2].map((k) => b.tileOrigin[k] + b.position[k]);
    for (let k = 0; k < 3; k++) {
      const d = ((ta[k] - tb[k]) % TILE + TILE * 1.5) % TILE - TILE / 2;
      // (a vertex 290 m from a 575 m chunk's centre is float32 to about 30 µm)
      expect(Math.abs(d)).toBeLessThan(1e-4);
      expect(a.tileOrigin[k]).toBeGreaterThanOrEqual(0);
      expect(a.tileOrigin[k]).toBeLessThan(TILE);
    }
  });

  it('morphs exactly onto its parent: at k = 1 every vertex lies on the parent chunk\'s triangles', () => {
    const child = buildChunk(W, 4, 6, 41, 22), parent = buildChunk(W, 4, 5, 20, 11);
    // the child is the parent's quadrant (1, 0); its even vertex (2x, 2y) is the parent's (16 + x, y)
    const far = [1e9, 0, 0];
    for (let y = 0; y < VERTS; y += 2) for (let x = 0; x < VERTS; x += 2) {
      const c = drawnVertex(child, y * VERTS + x, far, 1, MU), p = drawnVertex(parent, (y / 2) * VERTS + 16 + x / 2, far, Infinity, MU);
      expect(Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2])).toBeLessThan(2e-3);
    }
  });

  it('keeps its box round every place it is drawn, and its morph within 0…1', () => {
    const c = buildChunk(W, 1, 7, 100, 77);
    for (let v = 0; v < VERTS * VERTS; v++) for (const arr of [c.position, c.target]) for (let a = 0; a < 3; a++) {
      const x = c.centre[a] + arr[v * 3 + a];
      expect(x).toBeGreaterThanOrEqual(c.boxMin[a] - 1e-3);
      expect(x).toBeLessThanOrEqual(c.boxMax[a] + 1e-3);
    }
    expect([morphK(0, 100, MU), morphK(MU * 100, 100, MU), morphK(200, 100, MU), morphK(5, Infinity, MU)]).toEqual([0, 0, 1, 0]);
    expect(morphK(100 - ((1 - MU) * 100) / 2, 100, MU)).toBeCloseTo(0.5, 12);
  });
});

describe('the drawn ground', () => {
  const cases = [
    ['standing, 1.7 m', 1.7, K4K, 1], ['a low pass, 60 m', 60, K4K, 1], ['2 km', 2000, K4K, 1],
    ['orbit, 30 km', 30e3, K4K, 1], ['Low, standing', 1.7, KLOW, 4], ['Low, 300 m', 300, KLOW, 4],
  ];
  for (const [name, clearance, K, tau] of cases) {
    it(`has no crack on any shared edge (${name})`, () => {
      const { get } = cache(W);
      const eye = eyeOver(W, START, clearance);
      const r = ranges({ R: W.R, K, tau });
      const drawn = select({ eye, R: W.R, ranges: r, bounds: get, planes: view(eye, clearance > 10e3), horizon: W.R + W.hmin });
      expect(drawn.stretched).toBe(0);
      const { worst, worstPx, open } = cracks(drawn, get, eye, K);
      // an edge with nothing beside it is the view's or the horizon's own edge, never inside the picture
      expect(open).toBeLessThan(drawn.length * 2 * N);
      expect(worstPx).toBeLessThan(0.01);
      if (clearance < 100) expect(worst).toBeLessThan(1e-3);
      expect(drawn.length).toBeGreaterThan(0);
    });
  }

  it('does not pop: where a level swaps for the next under a place, the ground there is the same either side', () => {
    const { get } = cache(W);
    const r = ranges({ R: W.R, K: K4K, tau: 1 });
    const s0 = faceOf(START);
    function dirAt(s, metres) {
      const ds = (metres / W.R) * (4 / Math.PI);
      const a = Math.tan(((s.s + ds) * Math.PI) / 4), b = Math.tan(((s.t + ds * 0.3) * Math.PI) / 4), l = Math.hypot(a, b, 1);
      return [a / l, b / l, 1 / l];
    }
    const heightUnder = (drawn, dir, eye) => {
      const fo = faceOf(dir);
      for (const d of drawn) {
        if (d.face !== fo.face) continue;
        const M = N * 2 ** d.level, x = ((fo.s + 1) / 2) * M - d.i * N, y = ((fo.t + 1) / 2) * M - d.j * N;
        if (x < 0 || y < 0 || x > N || y > N) continue;
        const X = Math.min(N - 1, Math.floor(x)), Y = Math.min(N - 1, Math.floor(y));
        const c = get(d.face, d.level, d.i, d.j);
        const tri = x - X >= y - Y ? [[X, Y], [X + 1, Y], [X + 1, Y + 1]] : [[X, Y], [X + 1, Y + 1], [X, Y + 1]];
        const [p0, p1, p2] = tri.map(([a, b]) => drawnVertex(c, b * VERTS + a, eye, d.range, MU));
        const u = p1.map((v, k) => v - p0[k]), w = p2.map((v, k) => v - p0[k]);
        const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        return { level: d.level, h: (n[0] * p0[0] + n[1] * p0[1] + n[2] * p0[2]) / (n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2]) - W.R };
      }
      return null;
    };
    // probes on the ground 20 to 300 m ahead of the walk's start
    const probes = [20, 45, 80, 130, 210, 300].map((m) => dirAt(s0, m));
    const at = (metres, p, morph) => {
      const eye = eyeOver(W, dirAt(s0, metres), 30);
      const drawn = select({ eye, R: W.R, ranges: r, bounds: get, planes: view(eye), horizon: W.R + W.hmin });
      return heightUnder(morph ? drawn : drawn.map((d) => ({ ...d, range: Infinity })), p, eye);
    };
    // walk 2 m at a time; where the level under a probe changes, find the
    // moment it swaps to a micrometre and look either side of it
    let swaps = 0, morphed = 0, popped = 0;
    for (const p of probes) for (let m = 0; m < 160; m += 4) {
      const a = at(m, p, true), b = at(m + 4, p, true);
      if (!a || !b || a.level === b.level) continue;
      let lo = m, hi = m + 4;
      for (let q = 0; q < 40; q++) { const mid = (lo + hi) / 2; if (at(mid, p, true)?.level === a.level) lo = mid; else hi = mid; }
      const before = at(lo, p, true), after = at(hi, p, true);
      if (!before || !after) continue;
      swaps++;
      morphed = Math.max(morphed, Math.abs(after.h - before.h));
      popped = Math.max(popped, Math.abs(at(hi, p, false).h - at(lo, p, false).h));
    }
    expect(swaps).toBeGreaterThanOrEqual(4);
    // with no morph the ground jumps where levels swap; with it, it is the same ground either side
    expect(popped).toBeGreaterThan(5e-3);
    expect(morphed).toBeLessThan(1e-4);
  });
});
