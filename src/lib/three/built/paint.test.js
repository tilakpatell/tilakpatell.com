import { describe, expect, it } from 'vitest';
import { CAVITY, noiseField, normalsOf, ormOf, softened } from './paint';

describe('the painter’s sums', () => {
  it('a noise field is the same for a seed, differs by seed, stays in 0 … 1 and tiles', () => {
    const a = noiseField(64, 7, 4, 4);
    const b = noiseField(64, 7, 4, 4);
    const c = noiseField(64, 8, 4, 4);
    expect(b).toBe(a); // (kept: one field a key)
    expect([...a.slice(0, 8)]).not.toEqual([...c.slice(0, 8)]);
    let least = Infinity;
    let most = -Infinity;
    for (const v of a) {
      least = Math.min(least, v);
      most = Math.max(most, v);
    }
    expect(least).toBeGreaterThanOrEqual(0);
    expect(most).toBeLessThanOrEqual(1);
    expect(most - least).toBeGreaterThan(0.3);
    // (tiling: the step across the seam is no bigger than the steps inside the tile)
    let inside = 0;
    let seam = 0;
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 63; x++) inside = Math.max(inside, Math.abs(a[y * 64 + x + 1] - a[y * 64 + x]));
      seam = Math.max(seam, Math.abs(a[y * 64] - a[y * 64 + 63]));
    }
    expect(seam).toBeLessThanOrEqual(inside * 1.01);
  });

  it('a field too coarse for an octave leaves that octave out and still fills the rest', () => {
    const f = noiseField(16, 3, 4, 6);
    expect(f.some((v) => v > 0)).toBe(true);
    expect(f.every((v) => v >= 0 && v <= 1)).toBe(true);
  });

  it('softening keeps a level height and the height’s sum, and spreads a single high point', () => {
    const flat = new Float32Array(64).fill(0.4);
    for (const v of softened(flat, 8)) expect(v).toBeCloseTo(0.4, 6);
    const spike = new Float32Array(64);
    spike[8 * 3 + 3] = 1;
    const out = softened(spike, 8);
    expect(out.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 5);
    expect(out[8 * 3 + 3]).toBeLessThan(0.2);
    expect(out[8 * 3 + 4]).toBeGreaterThan(0);
    // (wrapping: a point on the edge reaches the far side)
    const edge = new Float32Array(64);
    edge[0] = 1;
    expect(softened(edge, 8)[7]).toBeGreaterThan(0);
  });

  it('a level height’s normals point straight out, and a slope leans away from the rise', () => {
    const flat = normalsOf(new Float32Array(16).fill(0.5), 4, 3);
    for (let i = 0; i < flat.length; i += 4) expect([flat[i], flat[i + 1], flat[i + 2], flat[i + 3]]).toEqual([128, 128, 255, 255]);
    // a ramp rising to the right (u up), then falling at the wrap
    const size = 8;
    const ramp = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) ramp[y * size + x] = x / size;
    const n = normalsOf(ramp, size, 4);
    const mid = (3 * size + 3) * 4;
    expect(n[mid]).toBeLessThan(128); // (the normal leans back down the slope: −x)
    expect(n[mid + 1]).toBe(128);
    expect(n[mid + 2]).toBeGreaterThan(128);
    // a ramp rising up the page (v up): the row above is higher
    const rise = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) rise[y * size + x] = (size - y) / size;
    const m = normalsOf(rise, size, 4);
    expect(m[mid + 1]).toBeLessThan(128);
    expect(m[mid]).toBe(128);
  });

  it('the occlusion map shades a cavity, keeps a raised face lit, and carries roughness and metal as given', () => {
    const height = Float32Array.from([0, 0.25, 0.5, 1]);
    const rough = Float32Array.from([0, 0.5, 1, 0.2]);
    const metal = Float32Array.from([1, 0, 0.5, 0.2]);
    const o = ormOf(height, rough, metal);
    expect(o[0]).toBe(Math.round(CAVITY.floor * 255));
    expect(o[4]).toBeGreaterThan(o[0]);
    expect(o[8]).toBe(255);
    expect(o[12]).toBe(255);
    expect([o[1], o[5], o[9]]).toEqual([0, 128, 255]);
    expect([o[2], o[6], o[10]]).toEqual([255, 0, 128]);
    expect(o[3]).toBe(255);
  });
});
