import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { clearanceOf, handFrame, wrapAngle } from "./rig-hilt-grip.mjs";

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const Z = v(0, 0, 1);

describe("wrapAngle", () => {
  it("turns a joint until the next lands on the handle’s circle", () => {
    // a handle along z through (0, 0, 0), radius 0.03; a finger joint at (0, 0.05, 0), its next 0.03 on along +x
    const pivot = v(0, 0.05, 0),
      next = v(0.03, 0.05, 0);
    const ang = wrapAngle(pivot, next, v(0, 0, 0), Z, 0.03, -1);
    const landed = next.clone().sub(pivot).applyAxisAngle(Z, ang).add(pivot);
    expect(Math.hypot(landed.x, landed.y)).toBeCloseTo(0.03, 4);
    expect(ang).toBeLessThan(0);
  });
  it("gives the closest turn when the circle is out of reach", () => {
    const ang = wrapAngle(
      v(0, 0.2, 0),
      v(0.01, 0.2, 0),
      v(0, 0, 0),
      Z,
      0.03,
      -1,
    );
    expect(Math.abs(ang)).toBeGreaterThan(1);
  });
});

describe("clearanceOf", () => {
  it("reads skin off, on and in a handle 0.04 across, within the span", () => {
    const c = clearanceOf(
      [v(0.025, 0, 0), v(0, 0.02, 0.01), v(0, -0.015, 0), v(0.5, 0, 0.5)],
      v(0, 0, 0),
      Z,
      0.02,
      0.1,
    );
    expect(c.n).toBe(3);
    expect(c.min).toBeCloseTo(-0.005, 9);
  });
});

describe("handFrame", () => {
  it("lays the palm’s axes: along the fingers, across from pinky to index, out toward the thumb", () => {
    const f = handFrame({
      wrist: v(0, 0, 0),
      index: v(0.1, 0, 0.04),
      middle: v(0.1, 0, 0.015),
      ring: v(0.1, 0, -0.01),
      pinky: v(0.1, 0, -0.035),
      thumbTip: v(0.06, -0.04, 0.05),
    });
    expect(f.d.x).toBeCloseTo(1, 3);
    expect(f.a.z).toBeCloseTo(1, 3);
    expect(f.n.y).toBeCloseTo(-1, 3);
  });
});
