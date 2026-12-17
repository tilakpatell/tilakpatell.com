import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  alignOf,
  carryFrame,
  hipsOffset,
  reflectX,
  sideSwap,
  sourceOf,
} from "./rig-carry.mjs";

const BONES = ["Hips", "Spine", "LeftArm"];
const PARENT = { Hips: null, Spine: "Hips", LeftArm: "Spine" };
const I = () => new THREE.Quaternion();
const turn = (x, y, z, deg) =>
  new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(x, y, z).normalize(),
    THREE.MathUtils.degToRad(deg),
  );
// a target whose bones are the source's, each at rest at the identity, under its own parent
const target = {
  bones: BONES.map((b) => ({
    name: b,
    src: b,
    parent: PARENT[b],
    between: I(),
  })),
  rest: Object.fromEntries(BONES.map((b) => [b, I()])),
};

describe("rig-carry", () => {
  it("chains the rest from the hips under the hips’ parent", () => {
    const w = sourceOf(
      BONES,
      PARENT,
      (b) => (b === "Spine" ? turn(1, 0, 0, 30) : I()),
      turn(0, 1, 0, 90),
    );
    expect(
      w.LeftArm.angleTo(turn(0, 1, 0, 90).multiply(turn(1, 0, 0, 30))),
    ).toBeLessThan(1e-6);
  });

  it("gives each bone the source’s local turn when both rigs rest alike", () => {
    const posed = {
      Hips: turn(0, 1, 0, 20),
      Spine: turn(1, 0, 0, 15),
      LeftArm: turn(0, 0, 1, -40),
    };
    const rest = sourceOf(BONES, PARENT, () => I());
    const out = carryFrame(
      BONES,
      PARENT,
      (b) => posed[b].clone(),
      rest,
      I(),
      target,
    );
    for (const b of BONES) expect(out[b].angleTo(posed[b])).toBeLessThan(1e-6);
  });

  it("lays a limb that rests another way onto the source’s direction", () => {
    // (the source's arm out along x, the target's hanging down -y: the turn lays -y on x)
    const at = {
      src: {
        LeftArm: new THREE.Vector3(0, 1, 0),
        LeftForeArm: new THREE.Vector3(1, 1, 0),
      },
      tgt: {
        LeftArm: new THREE.Vector3(0, 1, 0),
        LeftForeArm: new THREE.Vector3(0, 0, 0),
      },
    };
    const a = alignOf(
      (b) => at.src[b] ?? null,
      (b) => at.tgt[b] ?? null,
      { LeftArm: "LeftArm", LeftForeArm: "LeftForeArm" },
    );
    expect(
      new THREE.Vector3(0, -1, 0)
        .applyQuaternion(a.LeftArm)
        .distanceTo(new THREE.Vector3(1, 0, 0)),
    ).toBeLessThan(1e-6);
    expect(Object.keys(a)).toEqual(["LeftArm"]);
  });

  it("mirrors: the left arm's raise becomes the right arm's, reflected", () => {
    const B = ["Hips", "Spine", "LeftArm", "RightArm"];
    const P = {
      Hips: null,
      Spine: "Hips",
      LeftArm: "Spine",
      RightArm: "Spine",
    };
    const t = {
      bones: B.map((b) => ({ name: b, src: b, parent: P[b], between: I() })),
      rest: Object.fromEntries(B.map((b) => [b, I()])),
    };
    const posed = {
      Hips: I(),
      Spine: I(),
      LeftArm: turn(0, 0, 1, 70),
      RightArm: I(),
    };
    const out = carryFrame(
      B,
      P,
      (b) => posed[b].clone(),
      sourceOf(B, P, () => I()),
      I(),
      t,
      {},
      true,
    );
    // (a left arm raised out along +x turns about +z; its mirror, the right arm out along -x, about -z)
    expect(out.RightArm.angleTo(turn(0, 0, 1, -70))).toBeLessThan(1e-6);
    expect(out.LeftArm.angleTo(I())).toBeLessThan(1e-6);
    expect(sideSwap("LeftForeArm")).toBe("RightForeArm");
    expect(sideSwap("Spine")).toBe("Spine");
    expect(
      reflectX(turn(0, 1, 0, 30)).angleTo(turn(0, 1, 0, -30)),
    ).toBeLessThan(1e-6);
  });

  it("moves the hips in the parent’s frame and out of its scale", () => {
    const o = hipsOffset(
      new THREE.Vector3(0, 0.1, 0),
      turn(1, 0, 0, 90),
      0.01,
      2,
    );
    // (0.2 up in the model, under a parent turned 90° about x at 1 cm a unit: 20 units along -z)
    expect(o.distanceTo(new THREE.Vector3(0, 0, -20))).toBeLessThan(1e-6);
  });
});
