import { describe, expect, it } from 'vitest';
import { VERTS, buildChunk, morphK } from './chunk.js';
import { faceOf } from './cubeface.js';
import { N, groundAt, latticeDir, maxLevel, pointAt } from './lattice.js';
import { MU, lensK, ranges } from './select.js';
import { chunkOffset, morphK32, vertex32 } from './origin.js';
import { testWorld } from './fixtures/world.js';

// a 6,000 km world, the eye standing 1.7 m over its ground
const W = testWorld(6e6);
const L = maxLevel(W.R);
const K = lensK(2160, 60);
const f = Math.fround;

function standing(face, X, Y) {
  const dir = latticeDir(face, L, X + 0.37, Y + 0.61);
  const r = W.R + groundAt(W, dir) + 1.7;
  return [dir[0] * r, dir[1] * r, dir[2] * r];
}

describe('the floating origin', () => {
  it('draws the ground 2 to 6 m from the eye where it is, to a hundredth of a 4K pixel, at 1.7 m on a 6,000 km world', () => {
    const M = N * 2 ** L, X0 = M / 2 + 5000, Y0 = M / 3;
    const i = Math.floor(X0 / N), j = Math.floor(Y0 / N);
    const chunk = buildChunk(W, 4, L, i, j);
    const eye = standing(4, X0, Y0);
    const offset = chunkOffset(chunk.centre, eye);
    let worst = 0, checked = 0;
    const p = [0, 0, 0], v = [0, 0, 0];
    for (let y = 0; y < VERTS; y++) for (let x = 0; x < VERTS; x++) {
      pointAt(W, 4, L, i * N + x, j * N + y, p);
      const d = Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
      if (d < 2 || d > 6) continue;
      // (well inside the level's range, so unmorphed: the vertex is the lattice point itself)
      vertex32(offset, chunk.position, chunk.target, y * VERTS + x, 0, v);
      const err = Math.hypot(v[0] - (p[0] - eye[0]), v[1] - (p[1] - eye[1]), v[2] - (p[2] - eye[2]));
      worst = Math.max(worst, (err * K) / d);
      checked++;
    }
    expect(checked).toBeGreaterThan(50);
    expect(worst).toBeLessThan(0.01);
  });

  it('moves the ground smoothly as the eye moves a millimetre at a time (no jitter)', () => {
    const M = N * 2 ** L, X0 = M / 4, Y0 = M / 2 + 321;
    const i = Math.floor(X0 / N), j = Math.floor(Y0 / N);
    const chunk = buildChunk(W, 0, L, i, j), index = 7 * VERTS + 20;
    const eye0 = standing(0, X0, Y0), v = [0, 0, 0];
    let worst = 0;
    for (let s = 0; s < 200; s++) {
      const eye = [eye0[0] + s * 1e-3, eye0[1] - s * 0.4e-3, eye0[2] + s * 0.2e-3];
      vertex32(chunkOffset(chunk.centre, eye), chunk.position, chunk.target, index, 0, v);
      const truth = [0, 1, 2].map((a) => chunk.centre[a] + chunk.position[index * 3 + a] - eye[a]);
      worst = Math.max(worst, Math.hypot(v[0] - truth[0], v[1] - truth[1], v[2] - truth[2]));
    }
    // a step of the eye moves the drawn vertex by that step, to a micrometre
    expect(worst).toBeLessThan(1e-6);
  });

  it('is needed: float32 positions from the planet\'s centre would put the same ground half a metre off', () => {
    const M = N * 2 ** L, X0 = M / 2 + 5000, Y0 = M / 3;
    const eye = standing(4, X0, Y0), p = [0, 0, 0];
    let worst = 0;
    for (let k = 0; k < 64; k++) {
      pointAt(W, 4, L, X0 + (k % 8) * 3, Y0 + Math.floor(k / 8) * 3, p);
      const naive = [0, 1, 2].map((a) => f(f(p[a]) - f(eye[a])));
      worst = Math.max(worst, Math.hypot(...naive.map((x, a) => x - (p[a] - eye[a]))));
    }
    expect(worst).toBeGreaterThan(0.1);
  });

  it('morphs in float32 as the CPU does', () => {
    const r = ranges({ R: W.R, K, tau: 1 })[L];
    for (const d of [0, 0.5 * r, MU * r, 0.93 * r, 0.97 * r, r, 2 * r]) expect(morphK32(d, r, MU)).toBeCloseTo(morphK(d, r, MU), 5);
    expect(faceOf(latticeDir(4, L, 1, 1)).face).toBe(4);
  });
});
