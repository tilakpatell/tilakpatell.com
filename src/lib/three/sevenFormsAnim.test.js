import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { readAnim, rootAt, sampleAnim, toClip } from './sevenFormsAnim';
import { MOVES } from '../combat/sevenForms';

const load = (name) => readAnim(readFileSync(new URL(`../../../public/models/seven-forms/${name}`, import.meta.url)));
const glbJson = (name = 'vader') => {
  const b = readFileSync(new URL(`../../../public/models/seven-forms/${name}.glb`, import.meta.url));
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
};

describe('the Seven Forms clips', () => {
  for (const who of ['vader', 'duelist']) {
    it(`gives ${who} every clip the rules' moves name, as three clips that play`, () => {
      const anim = load(`${who}.anim`);
      expect(anim.fps).toBe(30);
      expect(anim.bones).toHaveLength(22);
      const names = [...new Set(Object.values(MOVES).map((m) => m.clip))];
      expect(names.length).toBeGreaterThan(10);
      for (const name of names) {
        const clip = anim.clips[name];
        expect(clip, name).toBeTruthy();
        const move = Object.values(MOVES).find((m) => m.clip === name);
        expect(move.t1).toBeLessThanOrEqual(clip.dur + 1e-3);
        const three = toClip(anim, name);
        expect(three.tracks).toHaveLength(23);
        expect(three.validate()).toBe(true);
        // the mixer plays it: a bone moves between the clip's start and its live edge
        const root = new THREE.Object3D();
        const bone = new THREE.Bone();
        bone.name = THREE.PropertyBinding.sanitizeNodeName('mixamorig:RightArm');
        root.add(bone);
        const mixer = new THREE.AnimationMixer(root);
        mixer.clipAction(three).play();
        mixer.setTime(move.t0);
        const a = bone.quaternion.clone();
        mixer.setTime(move.h0);
        expect(bone.quaternion.angleTo(a)).toBeGreaterThan(0.01);
      }
    });
  }
  it('samples as the game samples: unit rotations, the hips at standing height, travel from the root', () => {
    const anim = load('vader.anim');
    const pose = sampleAnim(anim, anim.clips.Sword_Parry, 0.4);
    for (let k = 0; k < pose.q.length; k += 4) expect(Math.hypot(...pose.q.subarray(k, k + 4))).toBeCloseTo(1, 5);
    expect(pose.hip[1]).toBeGreaterThan(0.6);
    expect(pose.hip[1]).toBeLessThan(1.3);
    // the strides are in place (the rules move a fighter); a jump carries its own travel
    const jump = anim.clips.Back_Jump;
    const [x0, z0] = rootAt(anim, jump, 0), [x1, z1] = rootAt(anim, jump, jump.dur);
    expect(Math.hypot(x1 - x0, z1 - z0)).toBeGreaterThan(2);
  });
});

describe('the Seven Forms Vader model', () => {
  it('is one skinned figure in its own five materials, on the rig the clips drive, and holds no gun', () => {
    const json = glbJson();
    expect(json.meshes).toHaveLength(1);
    expect(json.skins).toHaveLength(1);
    expect(json.materials.map((m) => m.name).sort()).toEqual(['cape', 'gloves', 'helmet', 'robe', 'suit']);
    const joints = new Set(json.skins[0].joints.map((i) => json.nodes[i].name));
    for (const bone of load('vader.anim').bones) expect(joints.has(`mixamorig:${bone}`), bone).toBe(true);
    // no rifle arms: nothing on the model is a weapon, and no second arm set
    const names = [...json.nodes, ...json.meshes, ...json.materials].map((n) => n.name ?? '').join(' ');
    expect(names).not.toMatch(/rifle|gun|blaster|weapon|E-?11/i);
    expect([...joints].filter((n) => /RightForeArm$/.test(n))).toHaveLength(1);
  });
});

describe('the Seven Forms duelist model', () => {
  it('is the game’s own duelist, one skinned figure on the rig its clips drive, with no weapon', () => {
    const json = glbJson('duelist');
    expect(json.meshes).toHaveLength(1);
    expect(json.materials.map((m) => m.name)).toEqual(['duelist']);
    const joints = new Set(json.skins[0].joints.map((i) => json.nodes[i].name));
    for (const bone of load('duelist.anim').bones) expect(joints.has(`mixamorig:${bone}`), bone).toBe(true);
    const names = [...json.nodes, ...json.meshes].map((n) => n.name ?? '').join(' ');
    expect(names).not.toMatch(/rifle|gun|blaster|weapon/i);
  });
});
