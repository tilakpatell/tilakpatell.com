import { describe, expect, it } from 'vitest';
import { CAPE, FLOOR, LIMBS, LIMB_MOST, ROBE, capeColliders, legOf, pinShares, pinWeights, shareOf } from './capeRig.js';

// the 2017 Vader's joints as he stands at rest (metres, facing +z, his left on +x), to the millimetre
const LEFT = {
  Shoulder: [0.056, 1.604, 0.065],
  Arm: [0.172, 1.561, 0.035],
  ForeArm: [0.386, 1.355, 0.073],
  Hand: [0.533, 1.229, 0.283],
  UpLeg: [0.104, 1.024, 0.081],
  Leg: [0.148, 0.553, 0.058],
  Foot: [0.186, 0.106, -0.004],
  ToeBase: [0.209, 0.033, 0.142],
};
const standing = () => {
  const at = { Hips: [0, 1.024, 0.081], Spine2: [0, 1.377, 0.075], Neck: [0, 1.643, 0.053], Head: [0, 1.79, 0.097] };
  for (const [name, [x, y, z]] of Object.entries(LEFT)) {
    at[`Left${name}`] = [x, y, z];
    at[`Right${name}`] = [-x, y, z];
  }
  return at;
};
const from = (joints) => (name) => joints[name] ?? null;
const limb = (c, i) => ({ a: [...c.capsules.slice(i * 7, i * 7 + 3)], b: [...c.capsules.slice(i * 7 + 3, i * 7 + 6)], r: c.capsules[i * 7 + 6] });
const LEG = Math.hypot(0.044, 0.471, 0.023) + Math.hypot(0.038, 0.447, 0.062);

describe('what a cape is sewn to', () => {
  it('counts the upper body whole, an upper arm and the waist in part, the rest not at all', () => {
    for (const bone of ['Spine1', 'Spine2', 'Neck', 'Neck1', 'Head', 'LeftShoulder', 'RightShoulder']) expect(shareOf(bone), bone).toBe(1);
    for (const bone of ['Spine', 'LeftArm', 'RightArm', 'LeftArmRoll', 'RightArmRoll']) expect(shareOf(bone), bone).toBe(CAPE.arm);
    for (const bone of ['Hips', 'LeftUpLeg', 'LeftUpLegRoll', 'RightLeg', 'LeftFoot', 'RightToeBase', 'LeftForeArm', 'RightForeArmRoll1', 'LeftHand', 'Wep_Root', 'Reference']) expect(shareOf(bone), bone).toBe(0);
  });
  it('gives a corner the share of its skin on what holds it', () => {
    const names = ['Hips', 'Spine2', 'LeftLeg', 'LeftArmRoll'];
    //                 collar       waist              hem           over the arm      on nothing   by half its weight
    const skinIndex = [1, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 3, 1, 0, 0, 0, 0, 0, 0, 1, 2, 0, 0];
    const skinWeight = [1, 0, 0, 0, 0.5, 0.5, 0, 0, 0.7, 0.3, 0, 0, 0.5, 0.5, 0, 0, 0, 0, 0, 0, 0.2, 0.2, 0, 0];
    const shares = pinShares(names, skinIndex, skinWeight, 6);
    expect([...shares].map((v) => Math.round(v * 1000) / 1000)).toEqual([1, 0.5, 0, (1 + CAPE.arm) / 2, 0, 0.5]);
  });
  it('eases the share into a pin: free under the low mark, sewn fast over the high one', () => {
    const pins = pinWeights(Float32Array.from([0, CAPE.lo, (CAPE.lo + CAPE.hi) / 2, CAPE.hi, 1]), [], { passes: 0 });
    [0, 0, 0.5, 1, 1].forEach((v, i) => expect(pins[i]).toBeCloseTo(v, 6));
  });
  it('spreads the pins along the cloth, so the sewn part ends in a slope and not a crease', () => {
    // a strip from the collar down: sewn, then all at once not
    const shares = Float32Array.from([1, 1, 1, 0, 0, 0, 0, 0]);
    const edges = [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7];
    const hard = pinWeights(shares, edges, { passes: 0 });
    expect([...hard]).toEqual([1, 1, 1, 0, 0, 0, 0, 0]);
    const pins = pinWeights(shares, edges);
    // (what was sewn fast is still)
    expect([...pins.slice(0, 3)]).toEqual([1, 1, 1]);
    expect(pins[3]).toBeGreaterThan(0.2);
    expect(pins[3]).toBeLessThan(0.8);
    expect(pins[4]).toBeGreaterThan(0);
    expect(pins[4]).toBeLessThan(pins[3]);
    // (and no further than the passes reach: the hem is free)
    expect([...pins.slice(5)]).toEqual([0, 0, 0]);
    for (const v of pins) expect(v === 0 || v === 1 || (v >= 0.02 && v <= 0.995)).toBe(true);
  });
});

describe('what a cape lies against', () => {
  it('measures a leg from hip to knee to ankle, whatever the pose', () => {
    const joints = standing();
    expect(legOf(from(joints))).toBeCloseTo(LEG, 6);
    // (a knee bent: the same leg)
    const bent = { ...joints, LeftFoot: [0.148, 0.553, 0.058 - Math.hypot(0.038, 0.447, 0.062)] };
    expect(legOf(from(bent))).toBeCloseTo(LEG, 6);
    expect(legOf(from({ Hips: [0, 1, 0] }))).toBeNull();
  });
  it('lays a capsule on every limb, as thick as its share of the leg', () => {
    const c = capeColliders(from(standing()));
    expect(c.count).toBe(LIMB_MOST);
    expect(c.leg).toBeCloseTo(LEG, 6);
    LIMBS.forEach(([a, b, r], i) => {
      const got = limb(c, i);
      expect(got.r).toBeCloseTo(r * LEG, 9);
      for (const [end, names] of [
        [got.a, a],
        [got.b, b],
      ])
        for (let k = 0; k < 3; k++) expect(end[k]).toBeCloseTo(names.reduce((s, n) => s + standing()[n][k], 0) / names.length, 9);
    });
    // (the trunk as thick as he is: a fifth of a metre about the spine)
    expect(limb(c, 0).r).toBeCloseTo(0.2, 1);
  });
  it('puts the robe behind each leg, on its own side, off the leg toward the back', () => {
    const joints = standing();
    const c = capeColliders(from(joints));
    const left = limb(c, LIMBS.length);
    const right = limb(c, LIMBS.length + 1);
    expect(left.r).toBeCloseTo(ROBE.r * LEG, 9);
    // (he faces +z: behind is −z)
    expect(left.a[2]).toBeLessThan(joints.LeftUpLeg[2] - 0.08);
    expect(left.b[2]).toBeLessThan(joints.LeftFoot[2] - 0.05);
    expect(left.a[0]).toBeGreaterThan(joints.LeftUpLeg[0]);
    expect(right.a[0]).toBeLessThan(joints.RightUpLeg[0]);
    expect(right.a[2]).toBeCloseTo(left.a[2], 9);
    // (and it holds the robe's back corner, 0.27 m out and 0.15 m back at the hem, which no leg's capsule does)
    const corner = [0.27, 0.25, -0.15];
    const t = (corner[1] - left.a[1]) / (left.b[1] - left.a[1]);
    const on = left.a.map((v, k) => v + (left.b[k] - v) * t);
    expect(Math.hypot(on[0] - corner[0], on[2] - corner[2])).toBeLessThan(left.r + 0.012);
  });
  it('turns the robe with the body, and takes it with a leg swung forward', () => {
    // (turned to face +x: every joint a quarter turn about the vertical)
    const turned = Object.fromEntries(Object.entries(standing()).map(([n, [x, y, z]]) => [n, [z, y, -x]]));
    const c = capeColliders(from(turned));
    const left = limb(c, LIMBS.length);
    expect(left.a[0]).toBeLessThan(turned.LeftUpLeg[0] - 0.08);
    // a leg straight out ahead: its robe is under it, square to the leg, not behind the hips
    const joints = standing();
    joints.LeftLeg = [0.104, 1.024, 0.081 + 0.47];
    joints.LeftFoot = [0.104, 1.024, 0.081 + 0.92];
    const k = capeColliders(from(joints));
    const robe = limb(k, LIMBS.length);
    expect(robe.a[1]).toBeLessThan(1.024 - 0.05);
    expect(robe.b[1]).toBeLessThan(1.024 - 0.05);
    expect(robe.a[2]).toBeCloseTo(0.081, 6);
  });
  it('leaves out a limb whose joint is not there, and has none without legs', () => {
    const joints = standing();
    for (const n of ['LeftHand', 'RightToeBase']) delete joints[n];
    expect(capeColliders(from(joints)).count).toBe(LIMB_MOST - 2);
    const none = capeColliders(from({ Hips: [0, 1, 0], Spine2: [0, 1.4, 0] }));
    expect(none.count).toBe(0);
    expect(none.floor).toBeNull();
  });
  it('is the same body at any size', () => {
    const k = 0.027;
    const small = Object.fromEntries(Object.entries(standing()).map(([n, p]) => [n, p.map((v) => v * k)]));
    const a = capeColliders(from(standing()));
    const b = capeColliders(from(small));
    expect(b.count).toBe(a.count);
    for (let i = 0; i < a.count * 7; i++) expect(b.capsules[i]).toBeCloseTo(a.capsules[i] * k, 9);
    expect(b.floor).toBeCloseTo(a.floor * k, 9);
  });
  it('lays the floor under the soles: under whichever joint is lowest, by what it stands off the ground', () => {
    const joints = standing();
    const off = (name) => FLOOR.find(([n]) => n === name)[1] * LEG;
    // (the toes' joint 33 mm up and the ankle 106: each says where the sole is, and the lower is taken)
    const soles = Math.min(0.033 - off('LeftToeBase'), 0.106 - off('LeftFoot'));
    expect(capeColliders(from(joints)).floor).toBeCloseTo(soles, 6);
    // (his soles are at nought, give or take a centimetre)
    expect(Math.abs(capeColliders(from(joints)).floor)).toBeLessThan(0.01);
    // a foot lifted: the other one's
    joints.LeftToeBase = [0.209, 0.4, 0.3];
    joints.LeftFoot = [0.186, 0.5, 0.2];
    // (to the centimetre: the lifted leg is drawn here a little long, and the limbs are sized by the legs)
    expect(Math.abs(capeColliders(from(joints)).floor - soles)).toBeLessThan(0.01);
    // on his back (his front up, his head toward −z): under all of him, his hips and his head as well as his feet
    const lying = Object.fromEntries(Object.entries(standing()).map(([n, [x, y, z]]) => [n, [x, z, -y]]));
    const under = capeColliders(from(lying)).floor;
    expect(under).toBeLessThanOrEqual(lying.Hips[1] - off('Hips') + 1e-9);
    expect(under).toBeLessThanOrEqual(lying.Head[1] - off('Head') + 1e-9);
    expect(under).toBeGreaterThan(-0.15);
    // and along whatever way is up
    const side = Object.fromEntries(Object.entries(standing()).map(([n, [x, y, z]]) => [n, [y, -x, z]]));
    expect(capeColliders(from(side), { up: [1, 0, 0] }).floor).toBeCloseTo(soles, 6);
  });
  it('writes into what it is handed, and makes nothing new', () => {
    const out = new Float64Array(LIMB_MOST * 7);
    const into = {};
    expect(capeColliders(from(standing()), { out, into })).toBe(into);
    expect(into.capsules).toBe(out);
    expect(into.count).toBe(LIMB_MOST);
  });
});
