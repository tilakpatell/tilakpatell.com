import { describe, expect, it } from 'vitest';
import { BELL, ENGINES, PASS, capped, engineOf, measure, nearest, radii, roundAgainst, splitBell, triKey } from './xwing-bells.mjs';

// A tube along z round an engine's axis, from z0 to z1: `sides` sides of radius r.
function tube([cx, cy], r, sides, z0 = 4.9, z1 = 5.98) {
  const s = [];
  for (let i = 0; i < sides; i++) {
    const a = (2 * Math.PI * i) / sides;
    const b = (2 * Math.PI * (i + 1)) / sides;
    const p = (t, z) => [cx + r * Math.cos(t), cy + r * Math.sin(t), z];
    s.push(...p(a, z0), ...p(b, z0), ...p(b, z1), ...p(a, z0), ...p(b, z1), ...p(a, z1));
  }
  return s;
}
// A flat cap across the mouth at z.
function cap([cx, cy], r, z) {
  return [cx - r, cy - r, z, cx + r, cy - r, z, cx + r, cy + r, z, cx - r, cy - r, z, cx + r, cy + r, z, cx - r, cy + r, z];
}

describe('the X-wing light cut’s engine bells', () => {
  it('knows a bell’s point by its engine, and nothing in front of the bell or out on the wing', () => {
    ENGINES.forEach(([x, y], e) => expect(engineOf(x + 0.1, y - 0.1, 5.5)).toBe(e));
    expect(engineOf(ENGINES[0][0], ENGINES[0][1], BELL.z - 0.01)).toBe(-1);
    expect(engineOf(ENGINES[0][0] + 0.45, ENGINES[0][1], 5.5)).toBe(-1);
    expect(engineOf(0, 0, 5.5)).toBe(-1);
  });

  it('splits triangles by where their middles lie', () => {
    const [x, y] = ENGINES[2];
    const pts = new Float32Array([x, y, 5.5, x + 0.05, y, 5.5, x, y + 0.05, 5.5, 3, 0, 0, 3.1, 0, 0, 3, 0.1, 0]);
    const [keep, bell] = splitBell(pts, [0, 1, 2, 3, 4, 5]);
    expect(bell).toEqual([0, 1, 2]);
    expect(keep).toEqual([3, 4, 5]);
  });

  it('meets a triangle along a ray at its distance, and misses beside it', () => {
    const s = [0, 0, 0, 1, 0, 0, 0, 1, 0];
    expect(nearest(s, [0.2, 0.2, 5], [0, 0, -1])).toBeCloseTo(5);
    expect(nearest(s, [0.9, 0.9, 5], [0, 0, -1])).toBe(Infinity);
    expect(nearest(s, [0.2, 0.2, -5], [0, 0, -1])).toBe(Infinity);
  });

  it('calls an open bell open and a closed mouth capped', () => {
    const e = ENGINES[0];
    expect(capped(tube(e, 0.24, 64), e)).toBe(0);
    expect(capped([...tube(e, 0.24, 64), ...cap(e, 0.24, 5.9)], e)).toBe(1);
  });

  it('calls a bell round against a round one, and a few flat sides not', () => {
    const e = ENGINES[1];
    const full = radii(tube(e, 0.24, 96), e);
    expect(roundAgainst(radii(tube(e, 0.24, 48), e), full)).toBe(1);
    expect(roundAgainst(radii(tube(e, 0.24, 6), e), full)).toBeLessThan(PASS.round);
    // (a bell crushed flat meets nothing where the full one meets its wall)
    expect(roundAgainst(radii([], e), full)).toBe(0);
  });

  it('names a triangle the same whichever corner it starts from', () => {
    const pts = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    expect(triKey(pts, [0, 1, 2], 0)).toBe(triKey(pts, [1, 2, 0], 0));
    expect(triKey(pts, [0, 1, 2], 0)).not.toBe(triKey(pts, [0, 2, 1], 0));
  });

  it('has four round, open bells in the light cut, against the full cut’s own', async () => {
    const j = await measure();
    expect(j.round).toBeGreaterThanOrEqual(PASS.round);
    expect(j.capped).toBeLessThanOrEqual(PASS.cappedOver);
  }, 60000);
});
