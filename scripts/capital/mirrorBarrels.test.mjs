import { describe, expect, it } from 'vitest';
import { mirrorBarrels, mirrorPoint } from './mirrorBarrels.mjs';

// two barrels as one mesh: each a single triangle along −z, the left (x < 0) shorter than the right, and one
// triangle of the cradle that crosses the middle
const mesh = () => ({
  position: new Float32Array([
    -1, 0, 0, -1, 1, 0, -1, 0, -2, // the left barrel, 2 long
    1, 0, 0, 1, 0, -3, 1, 1, 0, // the right barrel, 3 long
    -1, -1, 0, 1, -1, 0, 0, -1, 1, // the cradle, across the middle
  ]),
  normal: new Float32Array([-1, 0, 0, -1, 0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0]),
  uv: new Float32Array([0, 0, 0, 1, 1, 0, 0.5, 0, 0.5, 1, 1, 1, 0, 0, 1, 0, 0, 1]),
  tangent: new Float32Array(Array.from({ length: 9 }, () => [1, 0, 0, 1]).flat()),
  index: new Uint32Array([0, 1, 2, 3, 4, 5, 6, 7, 8]),
});

const tris = (out) => Array.from({ length: out.index.length / 3 }, (_, t) => [0, 1, 2].map((k) => Array.from(out.position.slice(out.index[t * 3 + k] * 3, out.index[t * 3 + k] * 3 + 3))));

describe('mirrorBarrels', () => {
  it('puts the long side’s mirror image in place of the short side, and keeps what crosses the middle', () => {
    const out = mirrorBarrels(mesh(), { x0: 0, keep: 1 });
    const t = tris(out);
    expect(t).toHaveLength(3);
    const left = t.find((tri) => tri.every((v) => v[0] < 0));
    expect(Math.min(...left.map((v) => v[2]))).toBe(-3);
    expect(t.some((tri) => tri.every((v) => v[0] > 0) && Math.min(...tri.map((v) => v[2])) === -3)).toBe(true);
    expect(t.some((tri) => tri.some((v) => v[0] < 0) && tri.some((v) => v[0] > 0))).toBe(true);
  });

  it('mirrors about the given plane, turns the copy’s normals and tangents and keeps its faces outward', () => {
    const out = mirrorBarrels(mesh(), { x0: 0.5, keep: 1 });
    // the right barrel (x = 1) mirrored about x = 0.5 stands at x = 0
    const all = tris(out);
    const copy = all.find((tri) => tri.every((v) => v[0] === 0));
    expect(copy).toBeTruthy();
    // its normal points the other way in x, and its tangent's handedness flips
    const at = out.index[all.indexOf(copy) * 3];
    expect(out.normal[at * 3]).toBe(-1);
    expect(out.tangent[at * 4]).toBe(-1);
    expect(out.tangent[at * 4 + 3]).toBe(-1);
    // the winding is reversed, so (a, b, c) of the mirror is the mirror of (a, c, b) of the source
    const [a, b, c] = copy;
    const cross = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
    expect(Math.sign(cross[0])).toBe(-1);
  });

  it('keeps the left side and mirrors it over the right when told to', () => {
    const out = mirrorBarrels(mesh(), { x0: 0, keep: -1 });
    expect(tris(out).filter((tri) => tri.every((v) => v[0] > 0)).every((tri) => Math.min(...tri.map((v) => v[2])) === -2)).toBe(true);
  });

  it('drops the vertices no triangle uses', () => {
    const out = mirrorBarrels(mesh(), { x0: 0, keep: 1 });
    expect(out.position.length / 3).toBe(9);
    expect(Math.max(...out.index)).toBe(8);
  });

  it('mirrors a point, such as a muzzle, about the plane', () => {
    expect(mirrorPoint([0.18, -0.005, -0.85], 0.01)).toEqual([-0.16, -0.005, -0.85]);
  });
});
