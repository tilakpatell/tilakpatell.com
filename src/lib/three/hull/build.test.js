import { describe, expect, it } from 'vitest';
import { createHull, seeded } from './build';

// every triangle's own way (its corners' cross product) against the normals it carries
const facing = ({ position, normal }) => {
  let bad = 0;
  for (let i = 0; i < position.length; i += 9) {
    const [a, b, c] = [0, 3, 6].map((o) => [position[i + o], position[i + o + 1], position[i + o + 2]]);
    const x = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
    for (const o of [0, 3, 6]) if (x[0] * normal[i + o] + x[1] * normal[i + o + 1] + x[2] * normal[i + o + 2] <= 0) bad++;
  }
  return bad;
};
const lengths = ({ normal }) => {
  let worst = 0;
  for (let i = 0; i < normal.length; i += 3) worst = Math.max(worst, Math.abs(Math.hypot(normal[i], normal[i + 1], normal[i + 2]) - 1));
  return worst;
};

describe('the hull’s builder', () => {
  it('makes a box with real edges: six faces, twelve chamfers and eight corners, every one facing out', () => {
    const h = createHull({ seed: 'box' });
    h.box('plating', [2, 1, 1]);
    const { slots, bounds, triangles } = h.done();
    expect(triangles).toBe(44);
    expect(slots.plating.position.length).toBe(44 * 9);
    expect(bounds).toEqual({ min: [-1, -0.5, -0.5], max: [1, 0.5, 0.5] });
    expect(facing(slots.plating)).toBe(0);
    expect(lengths(slots.plating)).toBeLessThan(1e-6);
    // (no bevel: the six faces alone)
    const plain = createHull();
    plain.box('a', [1, 1, 1], { bevel: 0 });
    expect(plain.done().triangles).toBe(12);
  });

  it('turns a profile with a crease at every point, its outside to the right of its way', () => {
    const h = createHull({ seed: 'cyl' });
    h.cyl('dark', 1, 2, { seg: 12, bevel: 0.1 });
    const { slots, bounds } = h.done();
    expect(facing(slots.dark)).toBe(0);
    expect(lengths(slots.dark)).toBeLessThan(1e-6);
    expect(bounds.max[1]).toBeCloseTo(1, 9);
    expect(bounds.min[1]).toBeCloseTo(-1, 9);
    expect(bounds.max[0]).toBeCloseTo(1, 9);
    // (a band: its inner face looks at the axis)
    const r = createHull();
    r.ring('worn', 5, 1, 0.5, { seg: 16 });
    const ring = r.done();
    expect(facing(ring.slots.worn)).toBe(0);
    expect(ring.bounds.max[0]).toBeCloseTo(5.5, 9);
  });

  it('places, turns and scales what is built in a frame, the UVs at one texel density whatever the scale', () => {
    const h = createHull({ texel: 0.5 });
    h.at([10, 0, 0], [0, Math.PI / 2, 0], (q) => q.box('a', [2, 2, 4], { bevel: 0 }), 2);
    const { bounds, slots } = h.done();
    // (turned a quarter about y, the box's 4 lies along x; doubled)
    expect(bounds.min.map((v) => Math.round(v * 1e6) / 1e6)).toEqual([6, -2, -2]);
    expect(bounds.max.map((v) => Math.round(v * 1e6) / 1e6)).toEqual([14, 2, 2]);
    // (a face 8 long at half a repeat a unit spans 4 of UV)
    const us = [];
    for (let i = 0; i < slots.a.uv.length; i += 2) us.push(slots.a.uv[i], slots.a.uv[i + 1]);
    expect(Math.max(...us) - Math.min(...us)).toBeGreaterThanOrEqual(4 - 1e-6);
    expect(h.point([0, 0, 0])).toEqual([0, 0, 0]);
  });

  it('runs a strut from one point to another', () => {
    const h = createHull();
    h.beam('a', [0, 0, 0], [3, 4, 5], 0.1, { seg: 6 });
    const { bounds } = h.done();
    expect(bounds.min.every((v) => v > -0.11 && v < 0.01)).toBe(true);
    expect(bounds.max[0]).toBeGreaterThan(2.99);
    expect(bounds.max[1]).toBeGreaterThan(3.99);
    expect(bounds.max[2]).toBeGreaterThan(4.99);
    expect(bounds.max[2]).toBeLessThan(5.11);
  });

  it('covers a face in raised plates with a gap between them, each its own tone', () => {
    const h = createHull({ seed: 'plates' });
    h.plates('plating', 12, 8, { min: 1.5, gap: 0.2, thick: 0.1, lift: 0.2 });
    const { slots, bounds, triangles } = h.done();
    expect(triangles / 44).toBeGreaterThan(6); // (several plates)
    expect(bounds.min[0]).toBeCloseTo(-5.9, 6);
    expect(bounds.max[1]).toBeCloseTo(3.9, 6);
    expect(bounds.min[2]).toBeCloseTo(0, 6);
    expect(bounds.max[2]).toBeLessThanOrEqual(0.3 + 1e-6);
    expect(new Set(Array.from(slots.plating.color).map((v) => v.toFixed(3))).size).toBeGreaterThan(3);
  });

  it('colours a lit face by the light at each corner', () => {
    const h = createHull();
    h.lit('bay', [0, 0, 0], [2, 0, 0], [0, 2, 0], { nu: 2, nv: 2, light: (p, n) => [p[0], p[1], n[2]] });
    const { slots, triangles } = h.done();
    expect(triangles).toBe(8);
    expect(Array.from(slots.bay.normal.slice(0, 3))).toEqual([0, 0, 1]);
    expect(Math.max(...slots.bay.color)).toBe(2);
    expect(facing(slots.bay)).toBe(0);
  });

  it('leaves the fine parts out under detail FINE, makes nothing when dry, and is the same for the same seed', () => {
    const build = (o) => {
      const h = createHull({ seed: 'same', ...o });
      h.box('a', [4, 2, 2]);
      h.fine((f) => f.at([0, 1.2, 0], null, (q) => q.box('b', [0.5, 0.4, 0.5])));
      h.plates('a', 4, 2, { min: 0.6 });
      return h.done();
    };
    const whole = build({});
    const light = build({ detail: 0.45 });
    expect(Object.keys(whole.slots).sort()).toEqual(['a', 'b']);
    expect(Object.keys(light.slots)).toEqual(['a']);
    expect(light.triangles).toBeLessThan(whole.triangles);
    const dry = build({ dry: true });
    expect(dry.slots).toEqual({});
    expect(dry.bounds).toEqual(whole.bounds);
    expect(dry.triangles).toBe(whole.triangles);
    expect(Array.from(build({}).slots.a.position)).toEqual(Array.from(whole.slots.a.position));
    expect(seeded('x')()).toBe(seeded('x')());
  });

  it('lays a band of cells as one quad, its UV counting cells whatever the texel or the frame', () => {
    const h = createHull({ texel: 1 / 26 });
    h.at([0, 0, 0], null, (q) => q.band('rows', 14, 7, { cell: [3.5, 3.5], at: [4, 0] }), 18);
    const { uv, position } = h.done().slots.rows;
    expect(position.length / 9).toBe(2);
    const us = [];
    const vs = [];
    for (let i = 0; i < uv.length; i += 2) {
      us.push(uv[i]);
      vs.push(uv[i + 1]);
    }
    expect(Math.min(...us)).toBeCloseTo(4, 6);
    expect(Math.max(...us)).toBeCloseTo(8, 6);
    expect(Math.min(...vs)).toBeCloseTo(0, 6);
    expect(Math.max(...vs)).toBeCloseTo(2, 6);
  });
});
