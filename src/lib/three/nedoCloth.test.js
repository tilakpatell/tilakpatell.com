import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createCloth, topology, weld } from './cloth.js';
import { CAPE_LEVELS } from './capeCloth.js';
import {
  NEDO_DEPTH,
  NEDO_PARAM_COUNT,
  NEDO_WIDTH,
  buildMeshGraph,
  computeClothGradient,
  createNedoState,
  getNedoWeights,
  loadNedoWeights,
  nedoForward,
  nedoStep,
  parseNedoWeights,
  resolveCapsules,
  resolveSelfCollisions,
  setNedoWeights,
  softClip,
} from './nedoCloth.js';

const WEIGHTS_PATH = resolve('public/cloth/nedo-2026-12-08.fp16.nedw');
const WEIGHTS_BUF = readFileSync(WEIGHTS_PATH);
const WEIGHTS = parseNedoWeights(WEIGHTS_BUF);

function makeSheet(cols = 4, rows = 6, width = 0.5, height = 0.9, top = 1.5, z = -0.2) {
  const pos = [];
  const idx = [];
  for (let r = 0; r <= rows; r++)
    for (let c = 0; c <= cols; c++)
      pos.push((c / cols - 0.5) * width, top - (r / rows) * height, z);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      idx.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1);
    }
  const w = weld(Float32Array.from(pos));
  const t = topology(Uint32Array.from(idx), w.map);
  const rest = new Float64Array(w.count * 3);
  for (let i = 0; i < w.count; i++) for (let c = 0; c < 3; c++) rest[i * 3 + c] = pos[w.first[i] * 3 + c];
  const pins = new Float32Array(w.count);
  for (let i = 0; i < w.count; i++) pins[i] = rest[i * 3 + 1] > top - 1e-5 ? 1 : 0;
  return { rest, ...t, pins, count: w.count };
}

function minNonAdjacentDist(x, state) {
  let min = Infinity;
  for (let i = 0; i < state.count; i++) {
    for (let j = i + 1; j < state.count; j++) {
      let excluded = false;
      for (let k = state.exPtr[i]; k < state.exPtr[i + 1]; k++) {
        if (state.exIds[k] === j) {
          excluded = true;
          break;
        }
      }
      if (excluded) continue;
      const d = Math.hypot(x[i * 3] - x[j * 3], x[i * 3 + 1] - x[j * 3 + 1], x[i * 3 + 2] - x[j * 3 + 2]);
      if (d < min) min = d;
    }
  }
  return min;
}

afterEach(() => {
  setNedoWeights(null);
});

describe('NEDW pretrained weights', () => {
  it('parses public/cloth/nedo-2026-12-08.fp16.nedw with verified architecture and finite parameters', () => {
    expect(WEIGHTS.version).toBe(1);
    expect(WEIGHTS.dtype).toBe('fp16');
    expect(WEIGHTS.width).toBe(NEDO_WIDTH);
    expect(WEIGHTS.depth).toBe(NEDO_DEPTH);
    expect(WEIGHTS.paramCount).toBe(NEDO_PARAM_COUNT);
    expect(WEIGHTS.initialScale).toBeCloseTo(1e-4, 9);
    expect(WEIGHTS.payloadCrc32).toBe(1397195948);
    expect(WEIGHTS.fp32.length).toBe(NEDO_PARAM_COUNT);
    expect(WEIGHTS.f64.length).toBe(NEDO_PARAM_COUNT);
    for (let i = 0; i < WEIGHTS.fp32.length; i++) expect(Number.isFinite(WEIGHTS.fp32[i])).toBe(true);
  });

  it('rejects truncated buffers, bad magic bytes, and corrupted payloads', () => {
    expect(() => parseNedoWeights(new Uint8Array(8))).toThrow();
    const badMagic = Uint8Array.from(WEIGHTS_BUF);
    badMagic[0] ^= 0xff;
    expect(() => parseNedoWeights(badMagic)).toThrow(/magic/i);
    const corrupted = Uint8Array.from(WEIGHTS_BUF);
    corrupted[100] ^= 0x01;
    expect(() => parseNedoWeights(corrupted)).toThrow(/CRC32/i);
  });

  it('loads gracefully when fetch is missing', async () => {
    const prev = globalThis.fetch;
    globalThis.fetch = undefined;
    try {
      expect(await loadNedoWeights('/cloth/missing.nedw')).toBeNull();
      expect(getNedoWeights()).toBeNull();
    } finally {
      globalThis.fetch = prev;
    }
  });
});

describe('MeshGraph and physical gradients', () => {
  it('builds a symmetric CSR graph with self-loops and sorted neighbours', () => {
    const g = buildMeshGraph(3, Uint32Array.from([0, 1, 1, 2]));
    expect([...g.rowPtr]).toEqual([0, 2, 5, 7]);
    expect([...g.colIndices]).toEqual([0, 1, 0, 1, 2, 1, 2]);
  });

  it('clips features smoothly with soft_clip(x) = 10 * tanh(x / 10)', () => {
    expect(softClip(0)).toBe(0);
    expect(softClip(10)).toBeCloseTo(10 * Math.tanh(1), 6);
    expect(softClip(-1e6)).toBeCloseTo(-10, 6);
    expect(softClip(1e6)).toBeCloseTo(10, 6);
  });

  it('matches finite differences for inertia, gravity, membrane stretch, dihedral bend, and soft pins', () => {
    const s = makeSheet(3, 4);
    const pins = Float32Array.from(s.pins);
    // Add one half-pinned particle to verify the soft pin spring term
    pins[4] = 0.5;
    const state = createNedoState({ positions: s.rest, tris: s.tris, edges: s.edges, pins });
    const x = Float64Array.from(s.rest);
    for (let i = 0; i < s.count; i++) {
      if (pins[i] >= 1) continue;
      x[i * 3 + 2] += 0.03 * Math.sin(i * 1.9);
      x[i * 3 + 1] -= 0.015;
    }
    const g = [0, -9.81, 0];
    const dt = 1 / 120;
    const grad = new Float32Array(s.count * 3);
    computeClothGradient(x, s.rest, s.rest, pins, state.rest, dt, g, grad, { computeEnergy: true });
    const eps = 1e-6;
    let worst = 0;
    for (let i = 0; i < s.count; i++) {
      if (pins[i] >= 1) continue;
      for (let c = 0; c < 3; c++) {
        const o = i * 3 + c;
        const orig = x[o];
        x[o] = orig + eps;
        const ep = computeClothGradient(x, s.rest, s.rest, pins, state.rest, dt, g, state.grad, { computeEnergy: true });
        x[o] = orig - eps;
        const em = computeClothGradient(x, s.rest, s.rest, pins, state.rest, dt, g, state.grad, { computeEnergy: true });
        x[o] = orig;
        const fd = (ep - em) / (2 * eps);
        worst = Math.max(worst, Math.abs(grad[o] - fd) / Math.max(1, Math.abs(fd)));
      }
    }
    expect(worst).toBeLessThan(1e-5);
  });
});

describe('NeDO neural optimizer and collision guards', () => {
  it('decreases cloth incremental potential energy under gravity using the real pretrained weights', () => {
    const s = makeSheet(4, 6);
    const give = Float64Array.from(s.pins, (p) => 1 - p);
    const state = createNedoState({ positions: s.rest, tris: s.tris, edges: s.edges, pins: s.pins }, { initialScale: WEIGHTS.initialScale });
    const x = Float64Array.from(s.rest);
    for (let i = 0; i < s.count; i++) {
      if (s.pins[i]) continue;
      x[i * 3 + 2] += 0.04 * Math.sin(i * 1.4);
      x[i * 3 + 1] -= 0.02 * (1.5 - s.rest[i * 3 + 1]);
    }
    const g = [0, -9.81, 0];
    const dt = 1 / 120;
    const e0 = computeClothGradient(x, s.rest, s.rest, s.pins, state.rest, dt, g, state.grad, { computeEnergy: true });
    for (let it = 0; it < 20; it++) nedoStep(x, s.rest, s.rest, give, WEIGHTS, state, { dt, gravity: g, maxStep: 0.02 });
    const e20 = computeClothGradient(x, s.rest, s.rest, s.pins, state.rest, dt, g, state.grad, { computeEnergy: true });
    expect(Number.isFinite(e20)).toBe(true);
    expect(e20).toBeLessThan(e0 * 0.85);
    // Pinned collar particles stay fixed at their exact rest positions
    for (let i = 0; i < s.count; i++) {
      if (s.pins[i] < 1) continue;
      for (let c = 0; c < 3; c++) expect(x[i * 3 + c]).toBe(s.rest[i * 3 + c]);
    }
  });

  it('keeps zero NaN/Infinity on degenerate triangles, non-finite gradients, and all-pinned meshes', () => {
    const pos = Float64Array.from([0, 0, 0, 0, 0, 0, 1, 0, 0]);
    const tris = Uint32Array.from([0, 1, 2]);
    const edges = Uint32Array.from([0, 1, 1, 2, 0, 2]);
    const pins = Float32Array.from([1, 1, 1]);
    const state = createNedoState({ positions: pos, tris, edges, pins });
    const badGrad = Float32Array.from([NaN, Infinity, -Infinity, 1e35, 0, 0, 0, 0, 0]);
    const out = nedoForward(WEIGHTS, badGrad, state);
    for (const v of out.update) expect(Number.isFinite(v)).toBe(true);
    for (const v of state.logScale) expect(Number.isFinite(v)).toBe(true);
    const give = Float64Array.from([0, 0, 0]);
    nedoStep(pos, pos, pos, give, WEIGHTS, state, { dt: 1 / 120, gravity: [0, -9.81, 0] });
    for (const v of pos) expect(Number.isFinite(v)).toBe(true);
  });

  it('separates colliding limbs and folded non-adjacent cloth layers without moving adjacent rings', () => {
    const s = makeSheet(4, 6);
    const give = Float64Array.from(s.pins, (p) => 1 - p);
    const state = createNedoState({ positions: s.rest, tris: s.tris, edges: s.edges, pins: s.pins });
    const thickness = 0.02;

    // Capsule pushed straight through the middle of the sheet
    const xCap = Float64Array.from(s.rest);
    const cap = Float64Array.from([0, 1.4, -0.2, 0, 0.5, -0.2, 0.1]);
    resolveCapsules(xCap, give, cap, 1, thickness);
    for (let i = 0; i < s.count; i++) {
      if (give[i] <= 0) continue;
      const dist = Math.hypot(xCap[i * 3], Math.max(0, xCap[i * 3 + 1] - 1.4, 0.5 - xCap[i * 3 + 1]), xCap[i * 3 + 2] + 0.2);
      expect(dist).toBeGreaterThanOrEqual(0.1 + thickness - 1e-6);
    }

    // Fold the bottom row directly on top of a free upper row (same x, y, z)
    const xFold = Float64Array.from(s.rest);
    const upper = 2 * 5 + 2;
    const lower = 6 * 5 + 2;
    for (let c = 0; c < 3; c++) xFold[lower * 3 + c] = xFold[upper * 3 + c];
    const hits = resolveSelfCollisions(xFold, give, state, thickness);
    expect(hits).toBeGreaterThan(0);
    expect(minNonAdjacentDist(xFold, state)).toBeGreaterThanOrEqual(thickness - 1e-6);
  });

  it('integrates with createCloth across CAPE_LEVELS tiers, frame rates, carry, and reset', () => {
    const s = makeSheet(3, 4);
    expect(CAPE_LEVELS.low.nedoIterations).toBe(1);
    expect(CAPE_LEVELS.mid.nedoIterations).toBe(2);
    expect(CAPE_LEVELS.high.nedoIterations).toBe(3);
    expect(CAPE_LEVELS.ultra.nedoIterations).toBe(4);
    for (const tier of ['low', 'mid', 'high', 'ultra']) expect(CAPE_LEVELS[tier].selfCollision).toBe(true);

    const a = createCloth({ positions: s.rest, tris: s.tris, edges: s.edges, bends: s.bends, pins: s.pins }, { ...CAPE_LEVELS.low, nedoWeights: WEIGHTS, settle: 0 });
    const b = createCloth({ positions: s.rest, tris: s.tris, edges: s.edges, bends: s.bends, pins: s.pins }, { ...CAPE_LEVELS.low, nedoWeights: WEIGHTS, settle: 0 });
    expect(a.nedoActive).toBe(true);

    a.step(0, { targets: s.rest });
    b.step(0, { targets: s.rest });
    const limb = Float64Array.from([0, 1.1, -0.25, 0, 0.6, -0.25, 0.08]);
    const floor = [0, 1, 0, 0];

    // Equal total time (10/60 s) with even vs uneven frame steps
    for (let f = 0; f < 10; f++) a.step(1 / 60, { targets: s.rest, capsules: limb, floor });
    for (const dt of [1 / 120, 1 / 120, 1 / 30, 1 / 120, 1 / 120, 1 / 60, 1 / 60, 1 / 60, 1 / 60, 1 / 60, 1 / 60]) {
      b.step(dt, { targets: s.rest, capsules: limb, floor });
    }
    expect(a.stats.solver).toBe('nedo');
    expect(a.stretch()).toBeLessThan(0.05);
    for (let i = 0; i < a.x.length; i++) {
      expect(Number.isFinite(a.x[i])).toBe(true);
      expect(b.x[i]).toBeCloseTo(a.x[i], 6);
    }

    // Carry translates cloth and rotates NeDO history without throwing
    a.carry([1, 0, 0, 5, 0, 1, 0, 0, 0, 0, 1, -3]);
    expect(a.x[0]).toBeCloseTo(s.rest[0] + 5, 6);
    a.reset();
    expect(a.step(0, { targets: s.rest })).toBe(0);
    expect(a.x[0]).toBeCloseTo(s.rest[0], 6);
  });
});
