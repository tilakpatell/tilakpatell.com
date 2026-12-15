import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { weaponClassOf } from '../../lib/three/walrusSets/stance';
import { GUNS, createGunplay } from './gunplay';

describe('the guns’ classes', () => {
  it('names every gun but the saber a class the stances know', () => {
    for (const kind of Object.keys(GUNS)) expect(weaponClassOf(kind), kind).toBe(kind === 'saber' ? null : weaponClassOf(kind) ?? 'none');
  });
});

// A body on the game's skeleton, stood the way its pistol stance stands it:
// side-on, the chest a quarter turn off the way it faces, the gun arm
// straight out along that way with the socket at the end of it.
function duelist() {
  const bone = (name, parent, at = [0, 0, 0]) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(...at);
    parent.add(b);
    return b;
  };
  const model = new THREE.Group();
  const hips = bone('Hips', model, [0, 0.95, 0]);
  const spine = bone('Spine', hips, [0, 0.12, 0]);
  const spine1 = bone('Spine1', spine, [0, 0.12, 0]);
  const chest = bone('Spine2', spine1, [0, 0.12, 0]);
  bone('Head', bone('Neck', chest, [0, 0.2, 0]), [0, 0.1, 0]);
  const arm = (side, x) => bone(`${side}Hand`, bone(`${side}ForeArm`, bone(`${side}Arm`, chest, [x * 0.18, 0.12, 0]), [x * 0.28, 0, 0]), [x * 0.26, 0, 0]);
  arm('Left', 1);
  const hand = arm('Right', -1);
  // (the socket's +z out along the arm, as the game's Wep_Root lies in a hand)
  const weapon = bone('Wep_Root', hand);
  weapon.rotation.y = -Math.PI / 2;
  model.updateMatrixWorld(true);
  // the stance, laid afresh as the mixer lays it each frame: the chest
  // turned so the gun arm points the way the body faces, +z
  const stand = () => {
    for (const b of [spine, spine1]) b.quaternion.identity();
    chest.rotation.set(0, Math.PI / 2, 0);
    model.updateMatrixWorld(true);
  };
  return { model, sockets: { weapon }, stand };
}

describe('a 2017 figure’s gun at ease', () => {
  const forward = new THREE.Vector3(0, 0, 1);
  const up = new THREE.Vector3(0, 1, 0);
  const lineOf = (fig) => {
    const gun = fig.sockets.weapon.children.find((c) => c.name.startsWith('gun:'));
    gun.updateWorldMatrix(true, false);
    return new THREE.Vector3(0, 0, 1).transformDirection(gun.matrixWorld);
  };

  it('is left pointing the way the figure faces, though its chest stands side-on', () => {
    const fig = duelist();
    const gp = createGunplay(fig, 'blaster');
    for (let i = 0; i < 30; i++) {
      fig.stand();
      gp.set(1 / 60, { aim: 0, look: 0, dir: forward, forward, up, move: 0 });
    }
    // (the chest squared to the front swung the arm a quarter turn out to the side)
    expect(lineOf(fig).angleTo(forward)).toBeLessThan(0.05);
  });

  it('is turned onto what it aims at by the chest, the whole way', () => {
    const fig = duelist();
    const gp = createGunplay(fig, 'blaster');
    const dir = new THREE.Vector3(Math.sin(0.7), 0, Math.cos(0.7));
    for (let i = 0; i < 240; i++) {
      fig.stand();
      gp.set(1 / 60, { aim: 1, look: 1, dir, forward, up, move: 0 });
    }
    expect(lineOf(fig).angleTo(dir)).toBeLessThan(0.08);
  });
});

// (lane FL6: a figure drawn by lib/three/gpuFigures hangs what it holds
// through its attach; any other, on the bone as ever)
describe('where the gun hangs', () => {
  it('goes on the socket itself for a figure with no attach', () => {
    const fig = duelist();
    const gp = createGunplay(fig, 'blaster');
    expect(gp.gun.parent).toBe(fig.sockets.weapon);
    expect(gp.holder).toBe(fig.sockets.weapon);
  });

  it('goes through attach for a figure that has one, on the bone it would have gone on', () => {
    const fig = duelist();
    const hung = [];
    fig.attach = (bone, object) => {
      const carrier = new THREE.Group();
      carrier.add(object);
      hung.push([bone, object]);
    };
    const gp = createGunplay(fig, 'blaster');
    expect(hung).toHaveLength(1);
    expect(hung[0][0]).toBe(fig.sockets.weapon);
    expect(hung[0][1]).toBe(gp.gun);
    expect(gp.gun.parent).not.toBe(fig.sockets.weapon);
    expect(gp.holder).toBe(gp.gun.parent);
  });
});

// the stance for what it carries (lib/arms/stance.js), asked of the figure as the weapon's taken up
describe('the stance a weapon stands a figure in', () => {
  const guard = () => ({ on: vi.fn(() => false), take: vi.fn(async () => true), leave: vi.fn() });
  const asked = (fig) => (fig.stance = vi.fn(async (k) => k));

  it('stands a saber on a figure that does not fence in the duel’s guard, and leaves a fencer in its own', () => {
    const g = guard();
    const plain = duelist();
    asked(plain);
    plain.anim = { has: () => false };
    createGunplay(plain, 'saber', { guard: g });
    expect(g.take).toHaveBeenCalledWith(plain);
    expect(plain.stance).toHaveBeenCalledWith('humanoid');
    const fencer = duelist();
    asked(fencer);
    fencer.anim = { has: (n) => n === 'sword.block' };
    createGunplay(fencer, 'saber', { guard: g });
    expect(g.take).not.toHaveBeenCalledWith(fencer);
    expect(g.leave).toHaveBeenCalledWith(fencer);
    expect(fencer.stance).toHaveBeenCalledWith('humanoid');
  });

  it('takes a gun’s stance on a fencer and leaves the guard, never keeping its own set under the gun', () => {
    const g = guard();
    const fencer = duelist();
    asked(fencer);
    fencer.anim = { has: (n) => n === 'sword.block' };
    createGunplay(fencer, 'blaster', { guard: g });
    expect(fencer.stance).toHaveBeenCalledWith('p');
    createGunplay(fencer, 'rifle', { guard: g });
    expect(fencer.stance).toHaveBeenLastCalledWith('t');
    expect(g.leave).toHaveBeenCalledTimes(2);
  });

  it('leaves a guarded blade’s wrist as the clip has it at ease, where a carried one is turned to hang', () => {
    const wristAfter = (on) => {
      const fig = duelist();
      delete fig.sockets; // (in the hand, not a 2017 socket)
      const g = guard();
      g.on.mockReturnValue(on);
      const gp = createGunplay(fig, 'saber', { guard: g });
      const hand = fig.model.getObjectByName('RightHand');
      const forward = new THREE.Vector3(0, 0, 1);
      const up = new THREE.Vector3(0, 1, 0);
      fig.stand();
      const clip = hand.quaternion.clone();
      gp.set(1 / 60, { aim: 0, look: 0, dir: forward, forward, up, move: 0 });
      return hand.quaternion.angleTo(clip);
    };
    expect(wristAfter(true)).toBeLessThan(1e-6);
    expect(wristAfter(false)).toBeGreaterThan(0.05);
  });
});
