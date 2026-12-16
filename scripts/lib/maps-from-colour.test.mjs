import { describe, expect, it } from 'vitest';
import { RANGE, classify, heightFromColour, localMean, metalRoughFromColour, normalFromHeight } from './maps-from-colour.mjs';

const W = 64;
// a grey plate crossed by one dark panel line (column 32) and one hatch (a dark square)
function plate({ line = true, hatch = true, rgb = [150, 152, 155] } = {}) {
  const px = new Uint8ClampedArray(4 * W * W);
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const dark = (line && x === 32) || (hatch && x >= 10 && x < 18 && y >= 10 && y < 18 && (x === 10 || x === 17 || y === 10 || y === 17));
      const o = 4 * (y * W + x);
      px.set(dark ? [40, 40, 42, 255] : [...rgb, 255], o);
    }
  }
  return px;
}
const at = (map, x, y) => Array.from(map.slice(4 * (y * W + x), 4 * (y * W + x) + 4));
const unit = ([r, g, b]) => [r, g, b].map((v) => v / 127.5 - 1);

describe('height from a colour map', () => {
  it('cuts a panel line in, and leaves a plain plate flat', () => {
    const h = heightFromColour(plate({ hatch: false }), W, W);
    expect(h[20 * W + 32]).toBeLessThan(h[20 * W + 20] - 0.1);
    const flat = heightFromColour(plate({ line: false, hatch: false }), W, W);
    for (const v of flat) expect(Math.abs(v)).toBeLessThan(1e-6);
  });

  it('reads a broad change of paint as no slope (the local mean is taken off)', () => {
    const px = plate({ line: false, hatch: false });
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) px[4 * (y * W + x)] += Math.round((60 * x) / W);
    const h = heightFromColour(px, W, W);
    // away from the wrap seam, the ramp reads as next to nothing
    expect(Math.abs(h[20 * W + 30] - h[20 * W + 34])).toBeLessThan(0.01);
  });

  it('the local mean of a constant is that constant', () => {
    for (const v of localMean(new Float32Array(W * W).fill(0.3), W, W, 3)) expect(v).toBeCloseTo(0.3, 5);
  });
});

describe('a normal map from the height', () => {
  it('is flat (128, 128, 255) on a flat plate', () => {
    const n = normalFromHeight(new Float32Array(W * W), W, W);
    expect(at(n, 5, 5)).toEqual([128, 128, 255, 255]);
  });

  it('leans away from a ridge, in glTF’s green-up convention', () => {
    const hgt = new Float32Array(W * W);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) hgt[y * W + x] = Math.max(0, 1 - Math.hypot(x - 32, y - 32) / 8);
    const n = normalFromHeight(hgt, W, W);
    expect(unit(at(n, 36, 32))[0]).toBeGreaterThan(0.1); // right of the peak: leans right
    expect(unit(at(n, 28, 32))[0]).toBeLessThan(-0.1);
    expect(unit(at(n, 32, 36))[1]).toBeLessThan(-0.1); // below it in the image: leans down
    expect(unit(at(n, 32, 28))[1]).toBeGreaterThan(0.1);
  });

  it('every texel is a unit vector facing out', () => {
    const n = normalFromHeight(heightFromColour(plate(), W, W), W, W);
    for (let i = 0; i < W * W; i++) {
      const v = unit(at(n, i % W, Math.floor(i / W)));
      expect(Math.hypot(...v)).toBeCloseTo(1, 1);
      expect(v[2]).toBeGreaterThan(0);
    }
  });
});

describe('a metal-rough map from the colour', () => {
  it('tells bare metal, paint, glass and recesses apart', () => {
    expect(classify(150, 152, 155).metal).toBeGreaterThan(0.9);
    expect(classify(200, 40, 40).paint).toBeGreaterThan(0.9);
    expect(classify(10, 10, 12).recess).toBeGreaterThan(0.9);
    expect(classify(20, 40, 80).glass).toBe(1);
  });

  it('keeps every texel within its kind’s physical range', () => {
    const lo = { r: Math.min(...Object.values(RANGE).map((k) => k.roughness[0])), m: 0 };
    const hi = { r: Math.max(...Object.values(RANGE).map((k) => k.roughness[1])), m: Math.max(...Object.values(RANGE).map((k) => k.metalness[1])) };
    const mr = metalRoughFromColour(plate(), W, W);
    for (let i = 0; i < W * W; i++) {
      expect(mr[4 * i]).toBe(255);
      expect(mr[4 * i + 1] / 255).toBeGreaterThanOrEqual(lo.r - 0.01);
      expect(mr[4 * i + 1] / 255).toBeLessThanOrEqual(hi.r + 0.01);
      expect(mr[4 * i + 2] / 255).toBeLessThanOrEqual(hi.m + 0.01);
    }
  });

  it('makes a grey plate paint, a bright speck on it bare metal, a red one paint and a dark line a rough recess', () => {
    const grey = metalRoughFromColour(plate(), W, W);
    expect(at(grey, 20, 40)[2] / 255).toBeLessThanOrEqual(RANGE.paint.metalness[1] + 0.01);
    expect(at(grey, 32, 40)[1] / 255).toBeGreaterThan(at(grey, 20, 40)[1] / 255);
    // (worn through: one texel much brighter than the plate round it)
    const worn = plate();
    worn.set([250, 250, 250, 255], 4 * (40 * W + 44));
    expect(at(metalRoughFromColour(worn, W, W), 44, 40)[2] / 255).toBeGreaterThan(0.5);
    const red = metalRoughFromColour(plate({ rgb: [200, 40, 40] }), W, W);
    expect(at(red, 20, 40)[2] / 255).toBeLessThanOrEqual(RANGE.paint.metalness[1] + 0.01);
  });
});
