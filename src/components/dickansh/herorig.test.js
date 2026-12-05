import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createHeroRig, skirtTarget, swingIn, turnRate } from './herorig';

const DOWN = new THREE.Vector3(0, -1, 0);
const FRONT = new THREE.Vector3(0, 0, 1);
const BACK = new THREE.Vector3(0, 0, -1);
const tilt = (a) => new THREE.Vector3(0, -Math.cos(a), Math.sin(a)); // down, swung `a` to the front

describe('the hero’s coat on springs', () => {
  it('measures a swing out from straight down', () => {
    expect(swingIn(DOWN, DOWN, FRONT)).toBeCloseTo(0);
    expect(swingIn(tilt(0.5), DOWN, FRONT)).toBeCloseTo(0.5);
    expect(swingIn(tilt(0.5), DOWN, BACK)).toBeCloseTo(-0.5);
  });

  it('is pushed out by the thigh swinging its way, not the other', () => {
    const rests = [DOWN, DOWN];
    const still = { rests, down: DOWN, rest: DOWN };
    expect(skirtTarget({ ...still, thighs: [DOWN, DOWN], out: FRONT })).toBeCloseTo(0);
    const kick = skirtTarget({ ...still, thighs: [tilt(1), DOWN], out: FRONT });
    expect(kick).toBeGreaterThan(0.8);
    // (the back of the coat isn't pulled in by a knee going forward)
    expect(skirtTarget({ ...still, thighs: [tilt(1), DOWN], out: BACK })).toBeCloseTo(0);
  });

  it('hangs to the ground when he leans, flares when he spins and lags when he sets off', () => {
    const base = { thighs: [DOWN, DOWN], rests: [DOWN, DOWN], rest: DOWN, out: FRONT };
    // leaning forward, the ground's down is forward of his
    expect(skirtTarget({ ...base, down: tilt(0.4) })).toBeGreaterThan(0.15);
    expect(skirtTarget({ ...base, down: DOWN, spin: 4 })).toBeGreaterThan(0.4);
    expect(skirtTarget({ ...base, down: DOWN, spin: 40 })).toBeLessThanOrEqual(0.5);
    // setting off forward: the front swings in a little, the back out
    expect(skirtTarget({ ...base, down: DOWN, push: 4 })).toBeLessThan(0);
    expect(skirtTarget({ ...base, out: BACK, down: DOWN, push: -4 })).toBeGreaterThan(0);
  });

  it('turns the short way round', () => {
    expect(turnRate(0, 0.1, 0.1)).toBeCloseTo(1);
    expect(turnRate(Math.PI - 0.05, -Math.PI + 0.05, 0.1)).toBeCloseTo(1);
    expect(turnRate(NaN, 1, 0.1)).toBe(0);
    expect(turnRate(0, 1, 0)).toBe(0);
  });

  it('leaves a model without the ring alone', () => {
    const rig = createHeroRig(new THREE.Group());
    expect(rig.bones).toBe(0);
    expect(() => rig.update(0.016)).not.toThrow();
  });

  it('swings the ring out when a thigh kicks forward', () => {
    const model = new THREE.Group();
    const hips = new THREE.Bone();
    hips.name = 'Hips';
    model.add(hips);
    const leg = (name, x) => {
      const up = new THREE.Bone();
      up.name = `${name}UpLeg`;
      up.position.set(x, -0.1, 0);
      const knee = new THREE.Bone();
      knee.name = `${name}Leg`;
      knee.position.set(0, -0.4, 0);
      up.add(knee);
      hips.add(up);
      return up;
    };
    const left = leg('Left', 0.1);
    leg('Right', -0.1);
    const front = new THREE.Bone();
    // (as scripts/hero-rig.mjs makes them: the axis is out × up)
    front.userData.skirt = { out: [0, 0, 1], axis: [-1, 0, 0] };
    hips.add(front);
    const rig = createHeroRig(model);
    expect(rig.bones).toBe(1);
    left.rotation.x = -1; // (the knee up and forward)
    for (let i = 0; i < 60; i++) rig.update(1 / 60);
    // (the front of the coat goes forward and up: toward +z)
    const hem = new THREE.Vector3(0, -0.5, 0).applyQuaternion(front.quaternion);
    expect(hem.z).toBeGreaterThan(0.25);
  });
});
