import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { BLEND, createDuelFigure } from './duelFigure';
import { MESHY_NAMES, SOURCE_PARENT, SOURCE_REST, STROKE_BONES, parseStrokes, retargetFrame, rigTarget, sampleLocal } from '../../../lib/three/strokes';

const strokes = (() => {
  const b = readFileSync('public/models/duel/strokes-duelist.bin');
  return parseStrokes(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
})();
function figure() {
  const bones = {};
  const map = {};
  for (const b of STROKE_BONES) {
    const bone = new THREE.Bone();
    bone.name = MESHY_NAMES[b];
    bone.quaternion.set(...SOURCE_REST[b]).normalize();
    if (b === 'Hips') bone.position.set(0, 0.95, 0);
    (SOURCE_PARENT[b] ? map[SOURCE_PARENT[b]] : new THREE.Group()).add(bone);
    map[b] = bone;
    bones[bone.name] = bone;
  }
  return { bones };
}

describe('a figure posed by the duel', () => {
  it('stands each bone where the game’s clip has it at the fight’s second', () => {
    const fig = figure();
    // (the rig at rest, read before anything poses it)
    const want = retargetFrame(sampleLocal(strokes, strokes.clips.Thrust_Slash, 20), rigTarget((n) => fig.bones[n] ?? null));
    const d = createDuelFigure(fig, strokes);
    expect(d.pose({ clip: 'Thrust_Slash', t: 20 / 30, loop: false })).toBe(true);
    for (const name of Object.keys(want)) expect(Math.abs(fig.bones[name].quaternion.dot(want[name])), name).toBeCloseTo(1, 4);
    expect(d.clips()).toBe(1);
  });
  it('blends into a new clip over BLEND seconds, from where the bones were', () => {
    const fig = figure();
    const d = createDuelFigure(fig, strokes);
    d.pose({ clip: 'Sword_Parry', t: 0.3, loop: true }, 0);
    const before = fig.bones.RightArm.quaternion.clone();
    d.pose({ clip: 'Charged_Slash', t: 1.0, loop: false }, BLEND / 2);
    const mid = fig.bones.RightArm.quaternion.clone();
    d.pose({ clip: 'Charged_Slash', t: 1.0, loop: false }, BLEND);
    const after = fig.bones.RightArm.quaternion.clone();
    expect(Math.abs(mid.dot(before))).toBeLessThan(1 - 1e-6);
    expect(Math.abs(mid.dot(after))).toBeLessThan(1 - 1e-6);
    expect(before.angleTo(mid) + mid.angleTo(after)).toBeCloseTo(before.angleTo(after), 3);
  });
  it('is nothing for a figure on no rig it knows, and poses nothing for a clip that is not there', () => {
    expect(createDuelFigure({ bones: {} }, strokes)).toBeNull();
    expect(createDuelFigure(figure(), null)).toBeNull();
    expect(createDuelFigure(figure(), strokes).pose({ clip: 'nope', t: 0 })).toBe(false);
  });
});
