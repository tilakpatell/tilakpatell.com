import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { holdWand } from './hold';

// a body on Meshy's skeleton (as play/ride.test.js has it): facing +z, its left +x, stood at `at`
function body(at = [0, 0, 0]) {
  const group = new THREE.Group();
  group.position.set(...at);
  const bones = {};
  const bone = (name, parent, p) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(...p);
    (parent ? bones[parent] : group).add(b);
    bones[name] = b;
  };
  bone('Hips', null, [0, 0.63, 0]);
  bone('Spine02', 'Hips', [0, 0.06, 0]);
  bone('Spine01', 'Spine02', [0, 0.07, 0]);
  bone('Spine', 'Spine01', [0, 0.07, 0]);
  bone('neck', 'Spine', [0, 0.07, 0]);
  bone('Head', 'neck', [0, 0.06, 0]);
  for (const [s, x] of [
    ['Left', 1],
    ['Right', -1],
  ]) {
    bone(`${s}Arm`, 'Spine', [x * 0.09, 0.05, 0]);
    bone(`${s}ForeArm`, `${s}Arm`, [0, -0.154, 0]);
    bone(`${s}Hand`, `${s}ForeArm`, [0, -0.153, 0]);
    bone(`${s}UpLeg`, 'Hips', [x * 0.08, -0.03, 0]);
    bone(`${s}Leg`, `${s}UpLeg`, [0, -0.262, 0]);
    bone(`${s}Foot`, `${s}Leg`, [0, -0.219, 0]);
    bone(`${s}ToeBase`, `${s}Foot`, [0, -0.06, 0.09]);
  }
  group.updateMatrixWorld(true);
  return { group, bones, bone: (n) => bones[n] ?? null };
}

const world = (o) => o.getWorldPosition(new THREE.Vector3());
// the wand as the play holds it: a grip low and right in front of the eye, the orb at its tip
function carried(eye) {
  const grip = new THREE.Group();
  grip.position.copy(eye).add(new THREE.Vector3(-0.22, -0.2, 0.42));
  const orb = new THREE.Group();
  orb.position.copy(grip.position).add(new THREE.Vector3(0, 0.05, 0.3));
  const light = new THREE.PointLight();
  light.position.copy(orb.position);
  return [grip, orb, light];
}

describe('the wand in your hand, from behind', () => {
  it('leaves things be with nothing to carry or nowhere it was held from', () => {
    const fig = body();
    const eye = new THREE.Vector3(0, 1.6, 0);
    const things = carried(eye);
    const was = things.map((o) => o.position.clone());
    holdWand(fig, null, { eye })();
    holdWand(fig, [], { eye })();
    holdWand(fig, things, {})();
    things.forEach((o, i) => expect(o.position.distanceTo(was[i])).toBe(0));
  });

  it('brings it from your eye to your figure’s right shoulder, held out as you hold it, the right hand on its grip', () => {
    const fig = body([5, 0, -3]);
    const eye = new THREE.Vector3(5, 1.6, -3);
    const things = carried(eye);
    const [grip, orb] = things;
    const offset = grip.position.clone().sub(eye);
    const tip = orb.position.clone().sub(grip.position);
    const was = things.map((o) => o.position.clone());
    const put = holdWand(fig, things, { eye });
    const moved = grip.position.clone().sub(world(fig.bones.RightArm));
    // (the same way out from the shoulder as from the eye, a shorter arm’s length)
    expect(moved.clone().normalize().dot(offset.clone().normalize())).toBeCloseTo(1, 6);
    expect(moved.length()).toBeLessThan(offset.length());
    expect(orb.position.clone().sub(grip.position).normalize().dot(tip.normalize())).toBeCloseTo(1, 6);
    // (the hand a palm back from the grip, toward the shoulder)
    expect(world(fig.bones.RightHand).distanceTo(grip.position)).toBeLessThan(0.08);
    expect(grip.visible).toBe(true);
    put();
    things.forEach((o, i) => expect(o.position.distanceTo(was[i])).toBeLessThan(1e-9));
  });

  it('on the broom puts the wand away but brings its light, and shows it again after', () => {
    const fig = body();
    const eye = new THREE.Vector3(0, 1.6, 0);
    const things = carried(eye);
    const [grip, orb] = things;
    const hand = world(fig.bones.RightHand);
    const orbWas = orb.position.clone();
    const put = holdWand(fig, things, { eye, riding: true });
    expect(grip.visible).toBe(false);
    expect(orb.position.distanceTo(orbWas)).toBeGreaterThan(0.05);
    expect(world(fig.bones.RightHand).distanceTo(hand)).toBeLessThan(1e-9);
    put();
    expect(grip.visible).toBe(true);
    expect(orb.position.distanceTo(orbWas)).toBeLessThan(1e-9);
  });

  it('holds it from where a shoulder would be on a figure not yet loaded', () => {
    const fig = { group: new THREE.Group(), bone: () => null };
    fig.group.position.set(2, 0, 2);
    fig.group.updateMatrixWorld(true);
    const eye = new THREE.Vector3(2, 1.6, 2);
    const things = carried(eye);
    const offset = things[0].position.clone().sub(eye);
    holdWand(fig, things, { eye });
    expect(things[0].position.y).toBeLessThan(1.6 + offset.y);
    expect(things[0].position.clone().sub(new THREE.Vector3(2, 1.1, 2)).normalize().dot(offset.normalize())).toBeCloseTo(1, 6);
  });
});
