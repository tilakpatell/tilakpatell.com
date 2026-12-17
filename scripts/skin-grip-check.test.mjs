import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  DEPTH,
  GAP,
  clearance,
  fingerOf,
  hiltSurface,
  tally,
} from "./skin-grip-check.mjs";

// a closed cylinder round +y, radius r, from y0 to y1, of n sides (its triangles, flat)
function cylinder(r, y0, y1, n = 32) {
  const t = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI,
      b = ((i + 1) / n) * 2 * Math.PI;
    const p = (th, y) => [r * Math.cos(th), y, r * Math.sin(th)];
    t.push(
      ...p(a, y0),
      ...p(b, y0),
      ...p(b, y1),
      ...p(a, y0),
      ...p(b, y1),
      ...p(a, y1),
    );
  }
  return t;
}

describe("the hilt surface and a point’s clearance from it", () => {
  const surf = hiltSurface(cylinder(0.02, -0.1, 0.1), { dy: 0.002, bins: 32 });
  it("reads a point outside by its distance from the surface", () => {
    expect(clearance(0.03, 0, 0, surf)).toBeCloseTo(0.01, 3);
  });
  it("reads a point inside as negative, by its depth", () => {
    expect(clearance(0.015, 0, 0, surf)).toBeCloseTo(-0.005, 3);
  });
  it("reads a point past an end from the end", () => {
    expect(clearance(0, 0.13, 0, surf)).toBeCloseTo(0.03, 3);
  });
  it("reads a point inside a hollow (between two walls) as outside", () => {
    const tube = hiltSurface(
      [...cylinder(0.02, -0.1, 0.1), ...cylinder(0.012, -0.1, 0.1)],
      { dy: 0.002, bins: 32 },
    );
    expect(clearance(0.005, 0, 0, tube)).toBeGreaterThan(0);
    expect(clearance(0.016, 0, 0, tube)).toBeLessThan(0);
  });
});

describe("fingerOf", () => {
  it("names the side and finger of a hand bone on the game’s rig", () => {
    expect(fingerOf("RightHandIndex2")).toEqual({
      side: "Right",
      finger: "Index",
    });
    expect(fingerOf("LeftHand")).toEqual({ side: "Left", finger: "palm" });
    expect(fingerOf("RightForeArm")).toBeNull();
    expect(fingerOf("IK_Joint_RightHand")).toBeNull();
  });
});

describe("tally", () => {
  it("counts the frames past each line among those the hand is on", () => {
    const on = (g, d) => ({ on: true, gap: { Index: g }, depth: { Index: d } });
    const t = tally([
      on(GAP * 2, 0),
      on(0, DEPTH * 2),
      on(0, 0),
      { on: false, gap: { Index: 1 }, depth: { Index: 1 } },
    ]);
    expect(t.on).toBeCloseTo(0.75);
    expect(t.gap.Index).toBeCloseTo(1 / 3);
    expect(t.depth.Index).toBeCloseTo(1 / 3);
    expect(t.gap.Thumb).toBe(0);
  });
});

describe("meshClearance", () => {
  it("reads a box 0.1 across from outside, inside and on, whatever way its faces are wound", async () => {
    const { meshClearance } = await import("./skin-grip-check.mjs");
    const g = new THREE.BoxGeometry(0.1, 0.1, 0.1).toNonIndexed();
    const tris = Array.from(g.attributes.position.array);
    // turn half the faces the wrong way round
    for (let t = 0; t < tris.length / 9; t += 2)
      for (let k = 0; k < 3; k++)
        [tris[t * 9 + 3 + k], tris[t * 9 + 6 + k]] = [
          tris[t * 9 + 6 + k],
          tris[t * 9 + 3 + k],
        ];
    const c = meshClearance(tris);
    expect(c(0.08, 0.01, 0.02)).toBeCloseTo(0.03, 6);
    expect(c(0.03, 0.01, 0.02)).toBeCloseTo(-0.02, 6);
    expect(c(1, 0.01, 0.02)).toBeCloseTo(0.95, 6);
  });
});
