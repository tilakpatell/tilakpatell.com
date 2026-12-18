import { describe, expect, it } from "vitest";
import { nearest, TIPS, verdict } from "./grip.mjs";

describe("a soldier’s grip", () => {
  it("names the five fingertips of a hand by the game’s bones", () => {
    expect(TIPS("Right")).toEqual([
      "RightHandThumb4",
      "RightHandIndex4",
      "RightHandMiddle4",
      "RightHandRing4",
      "RightHandPinky4",
    ]);
  });

  it("finds how near a point comes to a cloud of points", () => {
    const cloud = new Float32Array([0, 0, 0, 1, 0, 0, 0, 2, 0]);
    expect(nearest(cloud, [1, 0.5, 0])).toBeCloseTo(0.5, 9);
    expect(nearest(cloud, [0, 0, -3])).toBeCloseTo(3, 9);
  });

  it("holds when every fingertip of the hand on the grip is within reach of the gun", () => {
    expect(verdict({ right: [0.01, 0.02, 0.012, 0.018, 0.025] }, 0.03)).toEqual(
      { held: true, worst: 0.025 },
    );
    expect(verdict({ right: [0.01, 0.02, 0.09, 0.018, 0.025] }, 0.03)).toEqual({
      held: false,
      worst: 0.09,
    });
  });
});
