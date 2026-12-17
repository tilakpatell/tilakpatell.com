import { describe, expect, it } from "vitest";
import {
  boxBlur,
  composite,
  softenRGB,
  tileScan,
} from "./stationSurfacesBake.mjs";

const fill = (n, ch, v) => new Uint8Array(n * n * ch).fill(v);
const his = (n) => {
  const colour = fill(n, 3, 120);
  colour.set([200, 180, 160], 0); // (one bright texel: his drawn feature)
  return {
    colour,
    normal: fill(n, 3, 128).map((v, i) => (i % 3 === 2 ? 255 : v)),
    orm: fill(n, 3, 0).map((v, i) => [255, 100, 40][i % 3]),
  };
};
const flatScan = (n) => ({
  colour: fill(n, 3, 90),
  normal: fill(n, 3, 128).map((v, i) => (i % 3 === 2 ? 255 : v)),
  rough: fill(n, 1, 70),
  ao: null,
});

describe("laying a scan into his painted surface", () => {
  it("a scan with no variation leaves his surface as it is", () => {
    const n = 4;
    const out = composite({
      n,
      his: his(n),
      scan: flatScan(n),
      mix: { colour: 1, rough: 1, normal: 1 },
    });
    expect([...out.color.slice(0, 6)]).toEqual([200, 180, 160, 120, 120, 120]);
    expect([...out.arm.slice(0, 3)]).toEqual([255, 100, 40]);
    expect(Math.abs(out.normal[0] - 128)).toBeLessThanOrEqual(1);
    expect(out.normal[2]).toBe(255);
  });

  it("a darker grain in the scan darkens his colour there, by the mix", () => {
    const n = 4;
    const scan = flatScan(n);
    scan.colour.set([30, 30, 30], 3); // (texel 1 a third of the scan's mean, near enough)
    const full = composite({
      n,
      his: his(n),
      scan,
      mix: { colour: 1, rough: 0, normal: 0 },
    });
    const none = composite({
      n,
      his: his(n),
      scan,
      mix: { colour: 0, rough: 0, normal: 0 },
    });
    expect(full.color[3]).toBeLessThan(100);
    expect(none.color[3]).toBe(120);
  });

  it("the scan’s roughness varies his about his own", () => {
    const n = 2;
    const scan = flatScan(n);
    scan.rough.set([140], 0); // (twice the scan's mean, near enough)
    const out = composite({
      n,
      his: his(n),
      scan,
      mix: { colour: 0, rough: 1, normal: 0 },
    });
    expect(out.arm[1]).toBeGreaterThan(130);
    expect(out.arm[4]).toBeLessThan(100);
  });

  it("a scan’s slope is added to his", () => {
    const n = 2;
    const scan = flatScan(n);
    scan.normal.set([200, 128, 220], 0);
    const out = composite({
      n,
      his: his(n),
      scan,
      mix: { colour: 0, rough: 0, normal: 1 },
    });
    expect(out.normal[0]).toBeGreaterThan(150);
  });

  it("softening blurs, wrapping, and keeps the mean", () => {
    const n = 4;
    const c = fill(n, 3, 0);
    c.set([255, 255, 255], 0);
    const s = softenRGB(c, n, 1);
    expect(s[0]).toBeLessThan(255);
    expect(s[(n - 1) * 3]).toBeGreaterThan(0); // (wrapped across the edge)
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    expect(Math.abs(mean(s) - mean(c))).toBeLessThan(2);
  });

  it("a scan is laid a whole number of times across the tile", () => {
    const src = {
      width: 2,
      height: 2,
      channels: 1,
      data: new Uint8Array([1, 2, 3, 4]),
    };
    const t = tileScan(src, 4, 2);
    expect([...t]).toEqual([1, 2, 1, 2, 3, 4, 3, 4, 1, 2, 1, 2, 3, 4, 3, 4]);
  });

  it("a box blur is each texel’s neighbourhood mean, wrapping", () => {
    const d = new Uint8Array([0, 0, 0, 90]);
    const b = boxBlur(d, 4, 1, 1, 1);
    expect([...b].map((v) => Math.round(v))).toEqual([30, 0, 30, 30]);
  });

  it("dividing out the scan’s broad tone keeps only its grain", () => {
    const n = 2;
    const scan = flatScan(n);
    scan.colour.fill(30); // (a dark blotch the whole tile over)
    scan.colourLow = new Float32Array(n * n * 3).fill(30);
    const out = composite({
      n,
      his: his(n),
      scan,
      mix: { colour: 1, rough: 0, normal: 0 },
    });
    expect(out.color[3]).toBe(120);
  });
});
