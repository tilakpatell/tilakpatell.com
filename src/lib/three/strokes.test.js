import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GAME_NAMES, MESHY_NAMES, SOURCES, bindRestOf, SOURCE_PARENT, SOURCE_REST, STROKE_BONES, parseStrokes, retargetFrame, rigNames, rigTarget, sampleLocal, strokeClip } from './strokes';

const file = (name) => {
  const b = readFileSync(`public/models/duel/strokes-${name}.bin`);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

// a skeleton of bones by name, each at rest at `restOf(bone)`
function skeleton(restOf, names = MESHY_NAMES, { roll = null, armature = null } = {}) {
  const map = new Map();
  const top = new THREE.Group();
  if (armature) top.quaternion.copy(armature);
  for (const b of STROKE_BONES) {
    const bone = new THREE.Bone();
    bone.name = names[b];
    bone.quaternion.copy(restOf(b));
    if (b === 'Hips') bone.position.set(0, 0.95, 0);
    map.set(b, bone);
    const up = SOURCE_PARENT[b] ? map.get(SOURCE_PARENT[b]) : top;
    // (a roll bone between, as the 2017 game's rig has: unmapped, with a rest of its own)
    if (roll && SOURCE_PARENT[b]) {
      const r = new THREE.Bone();
      r.name = `${b}Roll`;
      r.quaternion.copy(roll);
      up.add(r);
      r.add(bone);
    } else up.add(bone);
  }
  const byName = new Map([...map.values()].map((x) => [x.name, x]));
  return (n) => byName.get(n) ?? null;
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

// each file's model, as glTF holds it: its bones' local rotations at rest, and its hips
const modelRest = (who) => {
  const b = readFileSync(`public/models/seven-forms/${who}.glb`);
  const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  const node = (bone) => json.nodes.find((n) => n.name === `mixamorig:${bone}`);
  return { rest: Object.fromEntries(STROKE_BONES.map((bone) => [bone, new THREE.Quaternion(...(node(bone).rotation ?? [0, 0, 0, 1]))])), hipsY: node('Hips').translation[1] };
};

describe('the two files, each from the rig it was recorded on', () => {
  it('takes each set’s rest and hips from its own model: the duelist’s, Vader’s', () => {
    for (const who of ['duelist', 'vader']) {
      const own = modelRest(who);
      expect(SOURCES[who].hipsY, who).toBeCloseTo(own.hipsY, 3);
      for (const bone of STROKE_BONES) expect(new THREE.Quaternion(...SOURCES[who].rest[bone]).angleTo(own.rest[bone]), `${who} ${bone}`).toBeLessThan(0.01);
    }
    // (the two rigs stand apart: Vader's rest for the duelist's set had every stroke up to a quarter turn off)
    const most = Math.max(...STROKE_BONES.map((b) => new THREE.Quaternion(...SOURCES.duelist.rest[b]).angleTo(new THREE.Quaternion(...SOURCES.vader.rest[b]))));
    expect(most).toBeGreaterThan(0.4);
    expect(SOURCE_REST).toBe(SOURCES.vader.rest);
  });
  it('plays a duelist’s stroke on the duelist’s own rig as recorded, every bone, every clip', () => {
    const strokes = parseStrokes(file('duelist'));
    const target = rigTarget(skeleton((b) => new THREE.Quaternion(...SOURCES.duelist.rest[b]).normalize(), GAME_NAMES), { names: GAME_NAMES });
    let worst = 0;
    for (const clip of Object.values(strokes.clips))
      for (const f of [0, clip.n >> 1, clip.n - 1]) {
        const local = sampleLocal(strokes, clip, f);
        const out = retargetFrame(local, target, SOURCES.duelist);
        STROKE_BONES.forEach((b, i) => {
          worst = Math.max(worst, out[b].angleTo(new THREE.Quaternion(local[i * 4], local[i * 4 + 1], local[i * 4 + 2], local[i * 4 + 3])));
        });
      }
    expect(worst).toBeLessThan(0.02);
    // and its hips stand where the duelist's do, a stroke's rise and drop on top
    const clip = strokeClip(strokes, 'Sword_Parry', target, { source: SOURCES.duelist });
    const hips = clip.tracks.find((t) => t.name === 'Hips.position');
    expect(hips.values[1]).toBeCloseTo(0.95 + (strokes.clips.Sword_Parry.hp[1] - SOURCES.duelist.hipsY) * (0.95 / SOURCES.duelist.hipsY), 4);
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
  it('turns each bone from its own rest as the game’s turns from the game’s, through roll bones and an armature’s turn', () => {
    // (each target bone's rest given a twist of its own, a roll bone between each and its parent, the armature turned)
    const twist = (b) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0.3, 1, -0.2).normalize(), 0.1 + STROKE_BONES.indexOf(b) * 0.07);
    const tRest = Object.fromEntries(STROKE_BONES.map((b) => [b, new THREE.Quaternion(...SOURCE_REST[b]).normalize().multiply(twist(b))]));
    const roll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.4);
    const armature = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    const byName = skeleton((b) => tRest[b], GAME_NAMES, { roll, armature });
    const worldNow = (n) => byName(n).getWorldQuaternion(new THREE.Quaternion());
    byName('Hips').parent.updateMatrixWorld(true);
    const restW = Object.fromEntries(STROKE_BONES.map((b) => [b, worldNow(b)]));
    const target = rigTarget(byName, { names: GAME_NAMES });
    const out = retargetFrame(local, target);
    for (const b of STROKE_BONES) byName(b).quaternion.copy(out[b]);
    byName('Hips').parent.updateMatrixWorld(true);
    const sPosed = worldOf(srcLocal);
    const sRestW = worldOf(srcRest);
    for (const b of STROKE_BONES) {
      const dT = worldNow(b).multiply(restW[b].clone().invert());
      const dS = sPosed[b].clone().multiply(sRestW[b].clone().invert());
      // (the armature's turn is the model's own: in the world each bone turns as the source's does)
      expect(Math.abs(dT.dot(dS)), b).toBeCloseTo(1, 4);
    }
  });
  it('knows which rig a figure stands on', () => {
    expect(rigNames(skeleton((b) => new THREE.Quaternion(...SOURCE_REST[b]).normalize()))).toBe(MESHY_NAMES);
    expect(rigNames(skeleton((b) => new THREE.Quaternion(...SOURCE_REST[b]).normalize(), GAME_NAMES))).toBe(GAME_NAMES);
    expect(rigNames(() => null)).toBeNull();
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

describe('a rig’s rest, from its skin', () => {
  it('is the pose the skin was bound in, however the bones stand now', () => {
    const byName = skeleton((b) => new THREE.Quaternion(...SOURCE_REST[b]).normalize());
    const hips = byName('Hips');
    const model = hips.parent;
    const bones = [];
    model.traverse((o) => o.isBone && bones.push(o));
    model.updateMatrixWorld(true);
    const mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    model.add(mesh);
    mesh.bind(new THREE.Skeleton(bones));
    const at = new Map(bones.map((b) => [b, b.quaternion.clone()]));
    // (then walked: every bone turned off its rest)
    for (const b of bones) b.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.5));
    const rest = bindRestOf(model);
    for (const b of bones) expect(Math.abs(rest.get(b).dot(at.get(b))), b.name).toBeCloseTo(1, 5);
    const target = rigTarget(byName, { rest });
    expect(Math.abs(target.local.Spine02.dot(at.get(byName('Spine02'))))).toBeCloseTo(1, 5);
  });
});
