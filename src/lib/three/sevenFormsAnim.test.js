import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { STAND, leftHolds, readAnim, rootAt, sampleAnim, standClip, standFrames, toClip } from './sevenFormsAnim';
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
      // the game's 22, or a pack with the left hand's fingers and the forearm rolls after them
      expect([22, 41]).toContain(anim.bones.length);
      if (anim.bones.length === 41) {
        expect(anim.bones.slice(22, 37).every((b) => /^LeftHand(Thumb|Index|Middle|Ring|Pinky)[123]$/.test(b))).toBe(true);
        expect(anim.bones.slice(37)).toEqual(['LeftForeArmRoll1', 'LeftForeArmRoll2', 'RightForeArmRoll1', 'RightForeArmRoll2']);
      }
      const names = [...new Set(Object.values(MOVES).map((m) => m.clip))];
      expect(names.length).toBeGreaterThan(10);
      for (const name of names) {
        const clip = anim.clips[name];
        expect(clip, name).toBeTruthy();
        const move = Object.values(MOVES).find((m) => m.clip === name);
        expect(move.t1).toBeLessThanOrEqual(clip.dur + 1e-3);
        const three = toClip(anim, name);
        expect(three.tracks).toHaveLength(anim.bones.length + 1);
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

// a pack as scripts/saber-hands.mjs writes one: any number of bones, and a clip's `left` spans
function pack({ bones, clips }) {
  const parts = [];
  let at = 0;
  const head = { fps: 30, bones, clips: clips.map((c) => {
    const hp = new Float32Array(c.n * 3).fill(1);
    const root = new Float32Array(c.n * 2);
    const q = new Int16Array(c.n * bones.length * 4);
    for (let k = 3; k < q.length; k += 4) q[k] = 32767;
    const row = { name: c.name, dur: (c.n - 1) / 30, n: c.n, end: c.n - 1, hp: at, root: at + hp.byteLength, q: at + hp.byteLength + root.byteLength, left: c.left };
    parts.push(hp, root, q);
    at += hp.byteLength + root.byteLength + q.byteLength;
    return row;
  }) };
  const json = new TextEncoder().encode(JSON.stringify(head));
  const out = new Uint8Array(8 + json.length + at);
  out.set([65, 78, 73, 77]);
  new DataView(out.buffer).setUint32(4, json.length, true);
  out.set(json, 8);
  let o = 8 + json.length;
  for (const p of parts) { out.set(new Uint8Array(p.buffer), o); o += p.byteLength; }
  return out.buffer;
}

describe('a 41-bone pack', () => {
  const fingers = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap((f) => [1, 2, 3].map((k) => `LeftHand${f}${k}`));
  const bones = [...Array.from({ length: 22 }, (_, i) => `Bone${i}`), ...fingers, 'LeftForeArmRoll1', 'LeftForeArmRoll2', 'RightForeArmRoll1', 'RightForeArmRoll2'];
  const anim = readAnim(pack({ bones, clips: [{ name: 'Walk_Fight_Forward', n: 12, left: [[0, 11]] }, { name: 'Sword_Parry', n: 30, left: [[4, 9], [20, 25], [9, 3]] }, { name: 'Back_Jump', n: 8 }] }));
  it('reads every bone the header names, and a track a bone', () => {
    expect(anim.bones).toHaveLength(41);
    expect(toClip(anim, 'Sword_Parry').tracks).toHaveLength(42);
    expect(sampleAnim(anim, anim.clips.Sword_Parry, 0.2).q).toHaveLength(41 * 4);
  });
  it('reads the spans the left hand holds, dropping a span that runs backwards', () => {
    expect(anim.clips.Walk_Fight_Forward.left).toEqual([[0, 11]]);
    expect(anim.clips.Sword_Parry.left).toEqual([[4, 9], [20, 25]]);
    expect(anim.clips.Back_Jump.left).toEqual([]);
    expect(leftHolds(anim.clips.Sword_Parry, 5 / 30)).toBe(true);
    expect(leftHolds(anim.clips.Sword_Parry, 15 / 30)).toBe(false);
    expect(leftHolds(anim.clips.Back_Jump, 0)).toBe(false);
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

describe('a figure’s stand at ease', () => {
  const angle = (q, a, b) => {
    const dot = Math.abs(q[a] * q[b] + q[a + 1] * q[b + 1] + q[a + 2] * q[b + 2] + q[a + 3] * q[b + 3]) / (Math.hypot(q[a], q[a + 1], q[a + 2], q[a + 3]) * Math.hypot(q[b], q[b + 1], q[b + 2], q[b + 3]));
    return 2 * Math.acos(Math.min(1, dot));
  };
  for (const who of ['vader', 'duelist']) {
    it(`${who}: is the file’s own keys, still, upright and closed on itself`, () => {
      const anim = load(`${who}.anim`);
      const clip = anim.clips[STAND.from];
      const nb = anim.bones.length;
      const frames = standFrames();
      expect(frames[0]).toBe(frames.at(-1));
      expect(frames.every((f) => Number.isInteger(f) && f >= 0 && f < clip.n)).toBe(true);
      // forth and back: no key is held twice running, and the turn-round is a single key
      expect(frames.slice(1).every((f, i) => f !== frames[i])).toBe(true);
      // still: no bone turns more than a degree between two keys, across the clip’s seam as well
      let most = 0;
      for (let i = 1; i < frames.length; i++) for (let b = 0; b < nb; b++) most = Math.max(most, angle(clip.q, (frames[i - 1] * nb + b) * 4, (frames[i] * nb + b) * 4));
      expect(most).toBeLessThan(Math.PI / 180);
      // upright on its feet: the hips stay at their standing height, within a centimetre and a half
      const heights = frames.map((f) => clip.hp[f * 3 + 1]);
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.015);
      expect(Math.min(...heights)).toBeGreaterThan(0.9);
      const three = standClip(anim);
      expect(three.validate()).toBe(true);
      expect(three.tracks).toHaveLength(nb + 1);
      expect(three.duration).toBeCloseTo((frames.length - 1) / 30, 5);
      expect(three.duration).toBeGreaterThan(3.5);
      // the first and the last key are one: it loops with no seam
      for (const track of three.tracks) {
        const size = track.getValueSize();
        expect([...track.values.slice(0, size)]).toEqual([...track.values.slice(-size)]);
      }
    });
  }
  it('refuses a stand outside its clip', () => {
    const anim = load('vader.anim');
    expect(() => standClip(anim, { spans: [[0, 9999]] })).toThrow();
    expect(() => standClip(anim, { from: 'nothing' })).toThrow();
  });
});
