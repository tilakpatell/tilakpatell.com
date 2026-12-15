import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createBladeGuard } from './bladeGuard';
import { GUARD } from '../arms/stance';
import { MESHY_NAMES, SOURCES, SOURCE_PARENT, STROKE_BONES, parseStrokes, sampleLocal } from './strokes';

const bin = () => {
  const b = readFileSync('public/models/duel/strokes-duelist.bin');
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
// a figure on the Meshy rig standing as the duelist does, its animator a record of the clips it stands in
function figure() {
  const bones = {};
  const model = new THREE.Group();
  for (const b of STROKE_BONES) {
    const bone = new THREE.Bone();
    bone.name = MESHY_NAMES[b];
    bone.quaternion.set(...SOURCES.duelist.rest[b]).normalize();
    bones[bone.name] = bone;
    (SOURCE_PARENT[b] ? bones[MESHY_NAMES[SOURCE_PARENT[b]]] : model).add(bone);
  }
  bones.Hips.position.set(0, 0.95, 0);
  const own = Object.fromEntries(['idle', 'walk', 'run'].map((n) => [n, new THREE.AnimationClip(`own.${n}`, 1, [])]));
  const actions = {};
  const anim = {
    actions,
    restance: vi.fn((set) => {
      for (const [n, c] of Object.entries(set)) actions[n] = { getClip: () => c };
    }),
  };
  anim.restance(own);
  anim.restance.mockClear();
  return { model, bones, anim, act: {}, own };
}

describe('a blade’s guard on a figure with none of its own', () => {
  it('stands it in the duel’s guard, moved from the duelist’s rest, and puts its own back as it leaves', async () => {
    const fetch = vi.fn(async () => bin());
    const guard = createBladeGuard({ fetch });
    const fig = figure();
    expect(await guard.take(fig)).toBe(true);
    expect(guard.on(fig)).toBe(true);
    expect(fetch).toHaveBeenCalledWith('/models/duel/strokes-duelist.bin');
    const laid = fig.anim.restance.mock.calls[0][0];
    expect(Object.keys(laid).sort()).toEqual(Object.keys(GUARD).sort());
    for (const [n, c] of Object.entries(laid)) {
      expect(c.userData.from, n).toBe(GUARD[n]);
      expect(fig.act[n].getClip()).toBe(c);
    }
    // (the idle is the duelist's parry as recorded, on a rig that stands as the duelist does)
    const strokes = parseStrokes(bin());
    const local = sampleLocal(strokes, strokes.clips.Sword_Parry, 10);
    const arm = STROKE_BONES.indexOf('RightArm');
    const got = new THREE.Quaternion().fromArray(laid.idle.tracks.find((t) => t.name === 'RightArm.quaternion').values, 10 * 4);
    expect(got.angleTo(new THREE.Quaternion(...local.slice(arm * 4, arm * 4 + 4)))).toBeLessThan(0.02);
    // taken twice is once; left, its own come back
    expect(await guard.take(fig)).toBe(true);
    expect(fig.anim.restance).toHaveBeenCalledTimes(1);
    guard.leave(fig);
    expect(guard.on(fig)).toBe(false);
    for (const n of ['idle', 'walk', 'run']) expect(fig.anim.actions[n].getClip()).toBe(fig.own[n]);
  });
  it('fetches its file once for every figure, and a leave while it comes wins', async () => {
    const fetch = vi.fn(async () => bin());
    const guard = createBladeGuard({ fetch });
    const a = figure();
    const b = figure();
    const taking = guard.take(a);
    guard.leave(a);
    expect(await taking).toBe(false);
    expect(a.anim.restance).not.toHaveBeenCalled();
    expect(await guard.take(b)).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('leaves a figure off both rigs as it is, and says so loudly when the file does not come', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const guard = createBladeGuard({ fetch: async () => bin() });
    const built = { bones: { Hips: new THREE.Bone() }, model: new THREE.Group(), anim: { restance: vi.fn(), actions: {} } };
    expect(await guard.take(built)).toBe(false);
    expect(built.anim.restance).not.toHaveBeenCalled();
    const none = createBladeGuard({ fetch: async () => Promise.reject(new Error('404')) });
    const fig = figure();
    expect(await none.take(fig)).toBe(false);
    expect(fig.anim.restance).not.toHaveBeenCalled();
    expect(err).toHaveBeenCalledWith(expect.stringContaining('the blade’s guard did not arrive'));
    err.mockRestore();
  });
});
