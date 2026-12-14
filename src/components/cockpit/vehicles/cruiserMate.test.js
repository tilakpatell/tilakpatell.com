import { Bone, Group } from 'three';
import { describe, expect, it } from 'vitest';
import { MATES, cruiserCrew, mateIds, seatMate } from './cruiserMate';

describe('who rides in the cruiser', () => {
  it('Rick drives and Morty sits beside him when nothing is said', () => {
    expect(cruiserCrew()).toEqual({ driver: 'rick', mate: 'morty' });
    expect(cruiserCrew({})).toEqual({ driver: 'rick', mate: 'morty' });
  });

  it('Morty at the wheel has Rick beside him', () => {
    expect(cruiserCrew({ driver: 'morty' })).toEqual({ driver: 'morty', mate: 'rick' });
  });

  it('two Ricks, when the mate is named', () => {
    expect(cruiserCrew({ driver: 'rick', mate: 'rick' })).toEqual({ driver: 'rick', mate: 'rick' });
  });

  it('an empty seat when the mate is null, and an unknown one falls back to the other', () => {
    expect(cruiserCrew({ driver: 'rick', mate: null })).toEqual({ driver: 'rick', mate: null });
    expect(cruiserCrew({ driver: 'morty', mate: 'jerry' })).toEqual({ driver: 'morty', mate: 'rick' });
    expect(cruiserCrew({ driver: 'jerry' })).toEqual({ driver: 'rick', mate: 'morty' });
  });

  it('loads the cast for a mate, and nothing for no one', () => {
    expect(mateIds('rick')).toEqual(['rick']);
    expect(mateIds('morty')).toEqual(['morty']);
    expect(mateIds(null)).toEqual([]);
    expect(mateIds('jerry')).toEqual([]);
  });

  it('every mate has a height and a palette of hex colours', () => {
    for (const m of Object.values(MATES)) {
      expect(m.tall).toBeGreaterThan(1);
      for (const c of m.palette) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

// A seat clip with a neutral torso and head. Check the extra poses without
// a model download, an animation clock, or an active GPU.
function passenger() {
  const group = new Group();
  const bones = {};
  for (const name of ['Head', 'Spine01', 'LeftArm', 'RightArm']) {
    bones[name] = new Bone();
    bones[name].name = name;
    group.add(bones[name]);
  }
  const cast = { make: () => ({ group, height: 1.5 }) };
  const ride = seatMate({ ship: new Group(), cast, id: 'morty' });
  return { bones, update: ride.update };
}

describe('the passenger’s reactions', () => {
  it('braces against steering and boost, then settles without accumulating rotation', () => {
    const { bones, update } = passenger();
    const dt = 1 / 60;
    update(0, { dt });
    const start = bones.Spine01.quaternion.clone();
    for (let i = 1; i < 60; i++) update(0, { dt, fly: { turn: 1, boost: 1 } });
    expect(bones.Spine01.quaternion.angleTo(start)).toBeGreaterThan(0.05);
    for (let i = 0; i < 150; i++) update(0, { dt });
    expect(bones.Spine01.quaternion.angleTo(start)).toBeLessThan(0.001);
  });

  it('stages the two arms at launch and avoids secondary motion when reduced', () => {
    const { bones, update } = passenger();
    update(0, { launching: true, lt: 420 });
    expect(bones.LeftArm.rotation.x).toBeLessThan(bones.RightArm.rotation.x);
    update(0, { reduced: true });
    const atRest = bones.Head.quaternion.clone();
    update(3, { reduced: true, fly: { turn: 1, roll: 1, boost: 1 } });
    expect(bones.Head.quaternion.angleTo(atRest)).toBeLessThan(0.001);
  });
});

it('keeps hands on their own side of the body as the passenger braces', () => {
  const group = new Group();
  const joint = (name, parent, x, y, z) => {
    const bone = new Bone();
    bone.name = name;
    parent.add(bone);
    bone.position.set(x, y, z);
    return bone;
  };
  const hips = joint('Hips', group, 0, 0, 0);
  const head = joint('Head', hips, 0, 0.59, 0);
  const hands = [];
  for (const [side, dir] of [['Left', 1], ['Right', -1]]) {
    const arm = joint(side + 'Arm', hips, dir * 0.14, 0.39, 0);
    const forearm = joint(side + 'ForeArm', arm, 0, -0.29, 0);
    hands.push(joint(side + 'Hand', forearm, 0, -0.27, 0));
    const thigh = joint(side + 'UpLeg', hips, dir * 0.09, 0, 0);
    joint(side + 'Leg', thigh, 0, 0, 0.33);
  }
  const cast = { make: () => ({ group, height: 1.5 }) };
  const rider = seatMate({ ship: new Group(), cast, id: 'morty' });
  rider.update(0, { launching: true, lt: 750 });
  const centre = head.getWorldPosition(head.position.clone());
  const [left, right] = hands.map((b) => b.getWorldPosition(b.position.clone()));
  expect(left.x).toBeLessThan(centre.x);
  expect(right.x).toBeGreaterThan(centre.x);
  for (const hand of [left, right]) {
    expect(hand.z).toBeLessThan(centre.z);
    expect(hand.y).toBeGreaterThan(centre.y);
  }
});
