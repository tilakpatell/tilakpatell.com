import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { MESHY_NAMES, SOURCE_PARENT, SOURCE_REST, STROKE_BONES, parseStrokes, retargetFrame, rigTarget, sampleLocal, strokeClip } from './strokes';

const file = (name) => {
  const b = readFileSync(`public/models/duel/strokes-${name}.bin`);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

// a skeleton of bones by name, each at rest at `restOf(bone)`
function skeleton(restOf, names = MESHY_NAMES) {
  const map = new Map();
  for (const b of STROKE_BONES) {
    const bone = new THREE.Bone();
    bone.name = names[b];
    bone.quaternion.copy(restOf(b));
    if (b === 'Hips') bone.position.set(0, 0.95, 0);
    map.set(bone.name, bone);
  }
  return (n) => map.get(n) ?? null;
}
const worldOf = (locals) => {
  const w = {};
  for (const b of STROKE_BONES) w[b] = SOURCE_PARENT[b] ? w[SOURCE_PARENT[b]].clone().multiply(locals[b]) : locals[b].clone();
  return w;
};

describe('the owner’s strokes, read', () => {
  it('holds the duelist’s and Vader’s 36 clips on 22 bones, 30 a second', () => {
    for (const who of ['duelist', 'vader']) {
      const s = parseStrokes(file(who));
      expect(s.fps).toBe(30);
      expect(s.bones).toEqual(STROKE_BONES);
      expect(Object.keys(s.clips)).toHaveLength(36);
      for (const name of ['Left_Slash', 'Thrust_Slash', 'Sword_Parry', 'Stand_Dodge', 'Hit_Reaction_1', 'dying_backwards']) expect(s.clips[name], name).toBeTruthy();
      const q = sampleLocal(s, s.clips.Left_Slash, 10);
      for (let i = 0; i < q.length; i += 4) expect(Math.hypot(q[i], q[i + 1], q[i + 2], q[i + 3])).toBeCloseTo(1, 4);
    }
  });
  it('refuses a file that is not one', () => {
    expect(() => parseStrokes(new Uint8Array([1, 2, 3, 4, 0, 0, 0, 0]).buffer)).toThrow();
  });
});

describe('a stroke moved onto another rig', () => {
  const strokes = parseStrokes(file('duelist'));
  const local = sampleLocal(strokes, strokes.clips.Left_Slash, 30);
  const srcLocal = Object.fromEntries(STROKE_BONES.map((b, i) => [b, new THREE.Quaternion(local[i * 4], local[i * 4 + 1], local[i * 4 + 2], local[i * 4 + 3])]));
  const srcRest = Object.fromEntries(STROKE_BONES.map((b) => [b, new THREE.Quaternion(...SOURCE_REST[b]).normalize()]));

  it('is the same pose on a rig that stands as the game’s does', () => {
    const target = rigTarget(skeleton((b) => new THREE.Quaternion(...SOURCE_REST[b]).normalize()));
    const out = retargetFrame(local, target);
    for (const b of STROKE_BONES) expect(Math.abs(out[MESHY_NAMES[b]].dot(srcLocal[b]))).toBeCloseTo(1, 4);
  });
  it('turns each bone from its own rest as the game’s turns from the game’s, on a rig whose bones lie otherwise at rest', () => {
    // (each target bone's rest given a twist of its own)
    const twist = (b) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0.3, 1, -0.2).normalize(), 0.1 + STROKE_BONES.indexOf(b) * 0.07);
    const tRest = Object.fromEntries(STROKE_BONES.map((b) => [b, new THREE.Quaternion(...SOURCE_REST[b]).normalize().multiply(twist(b))]));
    const target = rigTarget(skeleton((b) => tRest[b]));
    const out = retargetFrame(local, target);
    const tPosed = worldOf(Object.fromEntries(STROKE_BONES.map((b) => [b, out[MESHY_NAMES[b]]])));
    const tRestW = worldOf(tRest);
    const sPosed = worldOf(srcLocal);
    const sRestW = worldOf(srcRest);
    for (const b of STROKE_BONES) {
      const dT = tPosed[b].clone().multiply(tRestW[b].clone().invert());
      const dS = sPosed[b].clone().multiply(sRestW[b].clone().invert());
      expect(Math.abs(dT.dot(dS)), b).toBeCloseTo(1, 4);
    }
  });
  it('makes a clip on the target’s own names, as long as the stroke, its hips rising and dropping', () => {
    const target = rigTarget(skeleton((b) => new THREE.Quaternion(...SOURCE_REST[b]).normalize()));
    const clip = strokeClip(strokes, 'Thrust_Slash', target, { hipScale: 0.8 });
    expect(clip.duration).toBeCloseTo(strokes.clips.Thrust_Slash.dur ?? strokes.clips.Thrust_Slash.n / 30, 5);
    const names = clip.tracks.map((t) => t.name);
    expect(names).toContain('Spine02.quaternion');
    expect(names).toContain('neck.quaternion');
    expect(names).toContain('Hips.position');
    expect(strokeClip(strokes, 'no such stroke', target)).toBeNull();
  });
});
