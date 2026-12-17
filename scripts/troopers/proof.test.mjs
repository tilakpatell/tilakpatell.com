import { describe, expect, it } from "vitest";
import { LIMIT, diagonal, kindOf, percentile, stretchOf } from "./proof.mjs";

describe("the plates’ proof", () => {
  it("reads stretch as how far an edge strays from its length, either way", () => {
    expect(stretchOf(2, 2)).toBe(0);
    expect(stretchOf(2, 2.02)).toBeCloseTo(0.01, 12);
    expect(stretchOf(2, 1.98)).toBeCloseTo(0.01, 12);
    expect(stretchOf(0, 1)).toBe(0); // (an edge of no length has nothing to stretch)
  });

  it("reads from a material’s name whether it is a plate, and whether that plate bends", () => {
    expect(kindOf("M_body_Plastic")).toEqual({ plastic: true, bend: false });
    expect(kindOf("M_body_Plastic_Bend")).toEqual({
      plastic: true,
      bend: true,
    });
    expect(kindOf("M_body")).toEqual({ plastic: false, bend: false });
    expect(kindOf("Lens_Glass")).toEqual({ plastic: false, bend: false });
  });

  it("measures a part by its box’s diagonal", () => {
    expect(diagonal([0, 0, 0, 3, 4, 0, 1, 1, 12])).toBe(13);
  });

  it("holds a plate to one part in a hundred", () => {
    expect(LIMIT).toBe(0.01);
  });

  it("reads a percentile as the nearest rank of a sorted list", () => {
    const xs = Array.from({ length: 1001 }, (_, i) => i);
    expect(percentile(xs, 0)).toBe(0);
    expect(percentile(xs, 50)).toBe(500);
    expect(percentile(xs, 99.9)).toBe(999);
    expect(percentile(xs, 100)).toBe(1000);
    expect(percentile([], 50)).toBe(0);
  });
});
