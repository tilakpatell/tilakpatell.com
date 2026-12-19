import { describe, expect, it } from 'vitest';
import { bentNormal, cellsOf, charts, cut, dilate, dither, flatten, islands, pack, packShapes, raster, unwrap } from './ship-bake.mjs';

// two triangles making a unit square in the plane z = 0, sharing an edge by index
const square = (x = 0, z = 0) => [x, 0, z, x + 1, 0, z, x + 1, 1, z, x, 1, z];

describe('the second UV set', () => {
  it('finds the islands a mesh holds by shared corners', () => {
    // a square (two triangles on four corners) and a lone triangle
    const index = new Uint32Array([0, 1, 2, 0, 2, 3, 4, 5, 6]);
    const { of, count } = islands(index, 7);
    expect(count).toBe(2);
    expect(of[0]).toBe(of[1]);
    expect(of[2]).not.toBe(of[0]);
  });

  it('joins islands that lie in one plane and meet along an edge, and no others', () => {
    // squares side by side on z = 0 (each its own corners), one stood up on the shared edge x = 2,
    // and one in the plane z = 0.5 beside them
    const positions = new Float32Array([...square(0), ...square(1), 2, 0, 0, 2, 1, 0, 2, 1, 1, 2, 0, 1, ...square(2, 0.5)]);
    const quad = (b) => [b, b + 1, b + 2, b, b + 2, b + 3];
    const index = new Uint32Array([...quad(0), ...quad(4), ...quad(8), ...quad(12)]);
    const { of, count, folds } = charts({ positions, index });
    expect(count).toBe(3);
    expect(of[0]).toBe(of[2]); // the two flat squares are one chart
    expect(of[4]).not.toBe(of[0]); // the upright one is not
    expect(of[6]).not.toBe(of[0]); // nor the one a little above the plane
    expect(folds).toBe(0);
  });

  it('joins islands in one plane that meet at a T-junction, and not ones that only share the plane', () => {
    // a 2 × 1 plate, a square standing on the middle of its top edge (its corners on that edge,
    // no edge shared), and a square in the same plane a metre away
    const positions = new Float32Array([0, 0, 0, 2, 0, 0, 2, 1, 0, 0, 1, 0, 0.5, 1, 0, 1.5, 1, 0, 1.5, 2, 0, 0.5, 2, 0, 3, 0, 0, 4, 0, 0, 4, 1, 0, 3, 1, 0]);
    const quad = (b) => [b, b + 1, b + 2, b, b + 2, b + 3];
    const index = new Uint32Array([...quad(0), ...quad(4), ...quad(8)]);
    const { of, count } = charts({ positions, index });
    expect(count).toBe(2);
    expect(of[2]).toBe(of[0]);
    expect(of[4]).not.toBe(of[0]);
  });

  it('counts an island that is not flat as a fold, and keeps it apart', () => {
    // a square bent 90° along its diagonal shares corners, so it is one island that is not flat
    const positions = new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1]);
    const index = new Uint32Array([0, 1, 2, 1, 3, 2]);
    expect(charts({ positions, index }).folds).toBe(1);
  });

  it('lays each chart flat at its true size, turned to its tightest rectangle', () => {
    // a 4 × 1 rectangle turned 30° in the plane y = 3
    const c = Math.cos(Math.PI / 6),
      s = Math.sin(Math.PI / 6);
    const at = (u, v) => [u * c - v * s, 3, u * s + v * c];
    const positions = new Float32Array([...at(0, 0), ...at(4, 0), ...at(4, 1), ...at(0, 1)]);
    const index = new Uint32Array([0, 1, 2, 0, 2, 3]);
    const { of } = charts({ positions, index });
    const { uv, rects } = flatten({ positions, index }, of);
    const [r] = rects;
    expect(Math.max(r.w, r.h)).toBeCloseTo(4, 5);
    expect(Math.min(r.w, r.h)).toBeCloseTo(1, 5);
    // every corner inside its rectangle, distances kept
    for (let i = 0; i < 4; i++) {
      expect(uv[2 * i]).toBeGreaterThanOrEqual(-1e-6);
      expect(uv[2 * i + 1]).toBeGreaterThanOrEqual(-1e-6);
    }
    expect(Math.hypot(uv[2] - uv[0], uv[3] - uv[1])).toBeCloseTo(4, 5);
  });

  it('packs rectangles into the square without overlap, at the largest scale that fits', () => {
    const rects = Array.from({ length: 300 }, (_, i) => ({
      w: 1 + (i % 7),
      h: 1 + ((i * 3) % 5),
    }));
    const { scale, placed } = pack(rects, { size: 512, gutter: 4 });
    const boxes = placed.map((p, i) => {
      const [w, h] = p.turned ? [rects[i].h, rects[i].w] : [rects[i].w, rects[i].h];
      return {
        x: p.x,
        y: p.y,
        w: Math.ceil(w * scale) + 4,
        h: Math.ceil(h * scale) + 4,
      };
    });
    for (const b of boxes) expect(b.x >= 0 && b.y >= 0 && b.x + b.w <= 512 && b.y + b.h <= 512).toBe(true);
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const [a, b] = [boxes[i], boxes[j]];
        expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
      }
    expect(() => pack(rects, { size: 512, gutter: 4, scale: scale * 1.1 })).toThrow();
  });

  it('packs charts by their shape, so a triangle’s empty half takes another chart', () => {
    // two right triangles, legs 10 m: by their rectangles they need two 10 × 10 squares; by shape they share one
    const tri = (flip) => ({
      tris: [
        flip
          ? [
              [10, 10],
              [0, 10],
              [10, 0],
            ]
          : [
              [0, 0],
              [10, 0],
              [0, 10],
            ],
      ],
      w: 10,
      h: 10,
    });
    const shapes = [tri(false), tri(true)];
    const { scale, placed } = packShapes(shapes, { size: 64, cell: 1, gap: 0 });
    // both fit at a scale near the square's: 6.4 texels a metre, less a texel or two of edge
    expect(scale).toBeGreaterThan(5.5);
    // their cells do not overlap
    const grid = new Uint8Array(64 * 64);
    shapes.forEach((s, i) => {
      for (const [x, y] of cellsOf(s, placed[i], scale, 1)) {
        expect(grid[y * 64 + x]).toBe(0);
        grid[y * 64 + x] = 1;
      }
    });
  });

  it('keeps `gap` cells between charts', () => {
    const square = {
      tris: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
        ],
        [
          [0, 0],
          [1, 1],
          [0, 1],
        ],
      ],
      w: 1,
      h: 1,
    };
    const shapes = Array.from({ length: 6 }, () => square);
    const { scale, placed } = packShapes(shapes, { size: 32, cell: 1, gap: 2 });
    const owner = new Int32Array(32 * 32).fill(-1);
    shapes.forEach((s, i) => {
      for (const [x, y] of cellsOf(s, placed[i], scale, 1)) owner[y * 32 + x] = i;
    });
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 32; x++) {
        const o = owner[y * 32 + x];
        if (o < 0) continue;
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const [xx, yy] = [x + dx, y + dy];
            if (xx >= 0 && yy >= 0 && xx < 32 && yy < 32) expect([-1, o]).toContain(owner[yy * 32 + xx]);
          }
      }
  });

  it('unwraps a mesh to UVs in [0, 1] that no two charts share', () => {
    const positions = new Float32Array([...square(0), ...square(0, 2), 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1]);
    const quad = (b) => [b, b + 1, b + 2, b, b + 2, b + 3];
    const index = new Uint32Array([...quad(0), ...quad(4), ...quad(8)]);
    for (const shapes of [false, true]) {
      const { uv, report } = unwrap({ positions, index }, { size: 64, cell: 1, gap: 4, shapes });
      expect(report.charts).toBe(3);
      for (const x of uv) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1);
      }
      const ids = raster(uv, index, 64, (t) => 1 + Math.floor(t / 2));
      const seen = new Set(ids);
      expect(seen).toEqual(new Set([0, 1, 2, 3]));
      expect(report.overlap).toBe(0);
    }
  });
});

describe('the cuts', () => {
  it('rasterises triangles by texel centre', () => {
    // a triangle over the lower-left half of a 4 × 4 image
    const ids = raster(new Float32Array([0, 0, 1, 0, 0, 1]), new Uint32Array([0, 1, 2]), 4);
    expect(ids[0]).toBe(1); // (0.125, 0.125)
    expect(ids[15]).toBe(0); // (0.875, 0.875)
  });

  it('fills the gutter from the nearest charts and leaves what was baked alone', () => {
    const value = new Float32Array([0, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const has = new Uint8Array(16);
    has[5] = 1;
    dilate([value], has, 4, 2);
    expect(value[5]).toBe(0.5);
    expect(value[4]).toBe(0.5);
    expect(value[0]).toBe(0.5);
    expect(value[15]).toBe(0.5);
  });

  it('halves by the mean of the baked texels only', () => {
    const value = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0.2, 0.4, 0, 0, 0.6, 0.8]);
    const has = new Uint8Array([1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1]);
    const { values, has: h } = cut([value], has, 4, 2);
    expect(values[0][0]).toBe(1);
    expect(values[0][3]).toBeCloseTo(0.5, 6);
    expect(h[1]).toBe(0);
  });

  it('dithers 16 bits into 8 with no bias', () => {
    const n = 64 * 64;
    const out = dither(new Float32Array(n).fill(100.25 / 255), 64);
    const mean = out.reduce((a, b) => a + b, 0) / n;
    expect(mean).toBeCloseTo(100.25, 1);
    expect(new Set(out)).toEqual(new Set([100, 101]));
  });

  it('turns the two sky bakes into the bent normal, falling back to the surface’s own', () => {
    // irradiance under a sky of 0.5 + 0.5·d is half the open sky's plus half the mean open direction
    // (cosine-weighted, over π): here the sky gives 0.5, the direction (0.3, 0, 0.2)
    const b = bentNormal([0.4, 0.25, 0.35], 0.5, [0, 0, 1]);
    const l = Math.hypot(0.3, 0.2);
    expect(b[0]).toBeCloseTo(0.3 / l, 5);
    expect(b[1]).toBeCloseTo(0, 5);
    expect(b[2]).toBeCloseTo(0.2 / l, 5);
    // a point that sees no sky, or whose mean open direction is behind it, takes its own normal
    expect(bentNormal([0.25, 0.25, 0.25], 0, [0, 0, 1])).toEqual([0, 0, 1]);
    expect(bentNormal([0.25, 0.25, 0.15], 0.5, [0, 0, 1])).toEqual([0, 0, 1]);
  });
});
