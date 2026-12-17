import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { rollForearms, rollsOf, twistAngle } from "./forearmRoll";

const X = new THREE.Vector3(1, 0, 0);
const about = (axis, deg) =>
  new THREE.Quaternion().setFromAxisAngle(axis, THREE.MathUtils.degToRad(deg));

// a forearm along +x, its hand 0.27 m on, a roll half way with extras as the file carries them
function arm(share = 0.5, bind = new THREE.Quaternion()) {
  const fore = new THREE.Bone();
  const hand = new THREE.Bone();
  hand.name = "mixamorig:RightHand";
  hand.position.set(0.27, 0, 0);
  hand.quaternion.copy(bind);
  const roll = new THREE.Bone();
  roll.position.set(0.135, 0, 0);
  roll.userData.roll = {
    hand: "mixamorig:RightHand",
    share,
    bind: bind.toArray(),
  };
  fore.add(hand, roll);
  return { fore, hand, roll };
}

describe("twistAngle", () => {
  it("reads a turn about the axis, either way", () => {
    expect(THREE.MathUtils.radToDeg(twistAngle(about(X, 120), X))).toBeCloseTo(
      120,
      6,
    );
    expect(THREE.MathUtils.radToDeg(twistAngle(about(X, -150), X))).toBeCloseTo(
      -150,
      6,
    );
  });
  it("leaves out the swing across it", () => {
    const q = about(X, 70).premultiply(about(new THREE.Vector3(0, 0, 1), 40));
    const swingFree = THREE.MathUtils.radToDeg(
      twistAngle(about(new THREE.Vector3(0, 0, 1), 40), X),
    );
    expect(swingFree).toBeCloseTo(0, 6);
    expect(
      Math.abs(THREE.MathUtils.radToDeg(twistAngle(q, X))),
    ).toBeGreaterThan(50);
  });
  it("is the same for q and -q", () => {
    const q = about(X, 100);
    const n = new THREE.Quaternion(-q.x, -q.y, -q.z, -q.w);
    expect(twistAngle(n, X)).toBeCloseTo(twistAngle(q, X), 9);
  });
});

describe("rollForearms", () => {
  it("finds a roll beside its hand, and turns it by its share of the hand’s turn since the bind", () => {
    const bind = about(new THREE.Vector3(0, 1, 0), 30);
    const { fore, hand, roll } = arm(0.4, bind);
    const rolls = rollsOf(fore);
    expect(rolls).toHaveLength(1);
    hand.quaternion.copy(about(X, 150)).multiply(bind);
    rollForearms(rolls);
    expect(
      THREE.MathUtils.radToDeg(twistAngle(roll.quaternion, X)),
    ).toBeCloseTo(60, 4);
  });
  it("leaves a roll at rest while the hand is at its bind", () => {
    const { fore, roll } = arm(0.5, about(new THREE.Vector3(0, 0, 1), 20));
    rollForearms(rollsOf(fore));
    expect(roll.quaternion.angleTo(new THREE.Quaternion())).toBeCloseTo(0, 6);
  });
  it("finds nothing in a body without rolls", () => {
    expect(rollsOf(new THREE.Bone())).toEqual([]);
  });
});
