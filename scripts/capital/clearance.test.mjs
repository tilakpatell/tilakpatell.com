import { describe, expect, it } from 'vitest';
import { arcOf, boxDistance, meetsAt, outlineDistance, sampleTriangles } from './clearance.mjs';

// a made-up gun: a 10 × 10 m square house about its axis, 4 m high from its foot at 0, no barrels
const square = [[-5, -5], [5, -5], [5, 5], [-5, 5]];
const house = { shell: { outline: square, lo: 0, hi: 4 }, barrels: [] };
// a made-up wall of points 7 m to port (−x) of the axis, from 0 to 6 m up and 40 m long
const wall = [];
for (let y = 0; y <= 6; y += 0.5) for (let z = -20; z <= 20; z += 0.5) wall.push([-7, y, z]);

describe('a gun house’s clearance from its hull', () => {
  it('measures a point’s distance from a convex outline and from a box: 0 within', () => {
    expect(outlineDistance(square, [0, 0])).toBe(0);
    expect(outlineDistance(square, [8, 0])).toBeCloseTo(3);
    expect(outlineDistance(square, [8, 9])).toBeCloseTo(5);
    expect(boxDistance({ min: [0, 0, 0], max: [1, 1, 1] }, [0.5, 0.5, 0.5])).toBe(0);
    expect(boxDistance({ min: [0, 0, 0], max: [1, 1, 1] }, [1, 3, 1])).toBeCloseTo(2);
  });

  it('finds a house meets its hull when a point comes within the margin at a turn, and not otherwise', () => {
    expect(meetsAt(wall, house, 0, 0.5)).toBe(false); // (5 m out, the wall at 7)
    expect(meetsAt(wall, house, 0, 2.5)).toBe(true);
    expect(meetsAt(wall, house, Math.PI / 4, 0.5)).toBe(true); // (a corner reaches 7.07 m)
    expect(meetsAt([[0, 9, 0]], house, 0, 0.5)).toBe(false); // (over its top)
  });

  it('turns a house as the mount does: yaw 0 to the bow (−z), + to port (−x)', () => {
    const long = { shell: { outline: [[-1, -8], [1, -8], [1, 1], [-1, 1]], lo: 0, hi: 4 }, barrels: [] };
    expect(meetsAt(wall, long, 0, 0.5)).toBe(false);
    expect(meetsAt(wall, long, Math.PI / 2, 0.5)).toBe(true); // (its long end swung to port, into the wall)
    expect(meetsAt(wall, long, -Math.PI / 2, 0.5)).toBe(false);
  });

  it('gives the arc about a rest that stays clear, each end the last clear turn; none when the rest meets', () => {
    const long = { shell: { outline: [[-1, -8], [1, -8], [1, 1], [-1, 1]], lo: 0, hi: 4 }, barrels: [] };
    // (at rest to starboard; a quarter turn either way is clear)
    const [from, to] = arcOf(wall, long, -Math.PI / 2, 0.5, { half: Math.PI / 2, step: Math.PI / 180 });
    expect(from).toBeCloseTo(-Math.PI, 5);
    expect(to).toBeCloseTo(0, 5);
    // (a half turn either way: toward port only until its end's corner, 8.06 m out, comes within 0.5 m of the wall,
    // −cos θ − 8 sin θ = −6.5 at θ ≈ 0.815)
    const [, far] = arcOf(wall, long, -Math.PI / 2, 0.5, { half: Math.PI, step: Math.PI / 360 });
    expect(far).toBeGreaterThan(0.79);
    expect(far).toBeLessThan(0.83); // (the wall’s points 0.5 m apart: one step of slack)
    expect(arcOf(wall, long, Math.PI / 2, 0.5, { half: Math.PI / 2, step: Math.PI / 180 })).toBe(null);
  });

  it('counts barrels as part of the gun', () => {
    const gun = { shell: { outline: square, lo: 0, hi: 4 }, barrels: [{ min: [-0.5, 1, -12], max: [0.5, 2, -5] }] };
    expect(meetsAt(wall, gun, 0, 0.5)).toBe(false);
    expect(meetsAt(wall, gun, Math.PI / 2, 0.5)).toBe(true); // (barrels laid to port reach 12 m)
  });

  it('samples a triangle’s surface no coarser than the step', () => {
    const pts = sampleTriangles({ V: [[0, 0, 0], [4, 0, 0], [0, 0, 4]], T: [[0, 1, 2]] }, 0.5);
    expect(pts.length).toBeGreaterThan(30);
    for (const [x, , z] of pts) expect(x + z).toBeLessThanOrEqual(4 + 1e-9);
  });
});
