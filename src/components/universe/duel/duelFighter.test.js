import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { FIGURES, applyPose, bakedGrip, handPlan, turnToward, TURN_HALF_LIFE } from './duelFighter';
import { HILTS } from '../../../lib/three/saberHilt';

const near = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe('a fighter drawn', () => {
  it('turns round over a few frames, never snapped, the short way', () => {
    let yaw = 0, spin = 0, most = 0;
    const target = Math.PI - 0.01; // half a turn, as the rules can step in a frame
    for (let k = 0; k < 60; k++) {
      const [y, s] = turnToward(yaw, spin, target, 1 / 60);
      most = Math.max(most, near(y, yaw));
      yaw = y;
      spin = s;
    }
    // (at most e⁻¹·2ln2/h of the gap a second: under 0.2 rad a frame for half a turn)
    expect(most).toBeLessThan(((2 * Math.LN2) / TURN_HALF_LIFE / Math.E) * Math.PI / 60 + 1e-6);
    expect(near(yaw, target)).toBeLessThan(0.01);
    // across ±π it goes the short way: from 3.0 to −3.0 is 0.28 rad, not 6
    const [y] = turnToward(3.0, 0, -3.0, 1 / 60);
    expect(y > 3.0 || y < -3.0).toBe(true);
  });

  it('stays still on a still frame', () => {
    expect(turnToward(0.4, 2, 1.2, 0)).toEqual([0.4, 2]);
  });

  it('sets each bone and lifts only the hips', () => {
    const bone = () => ({ quaternion: { set(...q) { this.q = q; } }, position: { set(...p) { this.p = p; } } });
    const bones = [bone(), null, bone()];
    const hips = bone();
    applyPose(bones, { q: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0.5, 0.5, 0.5, 0.5]), hip: Float32Array.from([0.3, 0.98, -0.2]) }, hips);
    expect(bones[2].quaternion.q).toEqual([0.5, 0.5, 0.5, 0.5]);
    expect(hips.position.p).toEqual([0, Math.fround(0.98), 0]);
  });

  it('adds to the hands only what the files do not hold', () => {
    const roll = (name) => ({ roll: { name } });
    const game = Array.from({ length: 22 }, (_, i) => `Bone${i}`);
    // (the game's files as they are: an open hand, 22 bones keyed, no rolls)
    expect(handPlan({ grip: false, bones: game, rolls: [] })).toEqual({ right: true, left: true, rolls: [] });
    // (a file closed round its grip, a pack keying the left hand's fingers and two of four rolls)
    const fingers = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap((f) => [1, 2, 3].map((k) => `LeftHand${f}${k}`));
    const rolls = ['mixamorig:LeftForeArmRoll1', 'mixamorig:LeftForeArmRoll2', 'mixamorig:RightForeArmRoll1', 'mixamorig:RightForeArmRoll2'].map(roll);
    const plan = handPlan({ grip: true, bones: [...game, ...fingers, 'LeftForeArmRoll1', 'LeftForeArmRoll2'], rolls });
    expect(plan.right).toBe(false);
    expect(plan.left).toBe(false);
    expect(plan.rolls.map((r) => r.roll.name)).toEqual(['mixamorig:RightForeArmRoll1', 'mixamorig:RightForeArmRoll2']);
  });

  it('reads the hilt off a grip node: its middle, +y toward the blade, +z out of the palm', () => {
    const hand = new T.Object3D();
    hand.position.set(0.3, 1.2, 0.1);
    hand.rotation.z = Math.PI / 2;
    const grip = new T.Object3D();
    grip.position.set(0, 0.05, 0);
    hand.add(grip);
    hand.updateMatrixWorld(true);
    const g = bakedGrip(grip);
    expect(g.at.x).toBeCloseTo(0.25, 6);
    expect(g.at.y).toBeCloseTo(1.2, 6);
    expect(g.dir.x).toBeCloseTo(-1, 6);
    expect(g.palm.z).toBeCloseTo(1, 6);
  });

  it('names each figure’s hilt file', () => {
    expect(FIGURES.vader.hilt).toBe(HILTS.vader);
    expect(FIGURES.duelist.hilt).toBe(HILTS.duelist);
  });
});
