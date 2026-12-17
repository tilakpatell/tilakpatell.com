import { describe, expect, it } from 'vitest';
import { groupOf, isMeshySkeleton, refsOf, rowOf } from './rig-census.mjs';
import { averageInfluences, idleOf, keepShare, matchInOrder, nearest, topFour, weldGroups } from './rig-weights.mjs';

const MESHY = 'Hips,Spine02,Spine01,Spine,neck,Head,head_end,headfront,LeftShoulder,LeftArm,LeftForeArm,LeftHand,RightShoulder,RightArm,RightForeArm,RightHand,LeftUpLeg,LeftLeg,LeftFoot,LeftToeBase,RightUpLeg,RightLeg,RightFoot,RightToeBase'.split(',');
const row = (over) => ({ path: 'models/galaxy/crew/x.glb', skin: false, anims: 0, tris: 100, meshy: false, figure: true, refs: 'path', ...over });

describe('the rig census', () => {
  it('knows Meshy’s skeleton by its names', () => {
    expect(isMeshySkeleton(MESHY)).toBe(true);
    expect(isMeshySkeleton(MESHY.filter((n) => n !== 'LeftForeArm'))).toBe(false);
  });

  it('reads a file’s skin, joints and clips from its JSON', () => {
    const json = {
      nodes: MESHY.map((name) => ({ name })),
      skins: [{ joints: MESHY.map((_, i) => i) }],
      animations: [{}, {}],
      meshes: [{ primitives: [{ indices: 0, attributes: { POSITION: 1 } }] }],
      accessors: [{ count: 30 }, { count: 12 }],
    };
    const r = rowOf('models/galaxy/crew/luke.glb', json);
    expect(r).toMatchObject({ skin: true, joints: 24, meshy: true, anims: 2, tris: 10, figure: true });
  });

  it('sorts a figure with no skin that the code names into needs-rig, and one nothing names apart', () => {
    expect(groupOf(row())).toBe('needs-rig');
    expect(groupOf(row({ refs: 'none' }))).toBe('unused-figure');
  });

  it('leaves far levels, clip-only files, clip cuts and the crowd’s still copies unrigged on purpose', () => {
    expect(groupOf(row({ path: 'models/galaxy/bf2017/crew/rebel.far.glb' }))).toBe('deliberate');
    expect(groupOf(row({ anims: 3, tris: 0 }))).toBe('deliberate');
    expect(groupOf(row({ path: 'games/meshy/rick-idle.glb' }))).toBe('deliberate');
    expect(groupOf(row({ path: 'games/meshy/crowd/rick.glb' }))).toBe('deliberate');
  });

  it('calls a skinned file with no clips and a skeleton of its own posed only, and leaves props out', () => {
    expect(groupOf(row({ skin: true }))).toBe('posed-only');
    expect(groupOf(row({ skin: true, meshy: true }))).toBe('rigged');
    expect(groupOf(row({ skin: true, anims: 2 }))).toBe('rigged');
    expect(groupOf(row({ figure: false }))).toBe(null);
  });

  it('finds how the code names a file', () => {
    expect(refsOf('models/galaxy/crew/dex.glb', "load('/models/galaxy/crew/dex.glb')")).toBe('path');
    expect(refsOf('games/meshy/crowd/chefrick.glb', "const RICKS = ['chefrick'];")).toBe('name');
    expect(refsOf('models/x/y.glb', 'nothing')).toBe('none');
  });
});

describe('the rigger’s weights on the site’s file', () => {
  it('finds each query’s nearest point', () => {
    const pts = new Float32Array([0, 0, 0, 1, 0, 0, 0, 5, 0, 10, 10, 10]);
    expect([...nearest(pts, new Float32Array([0.9, 0.1, 0, 0, 4, 0, 9, 9, 9, -3, 0, 0]))]).toEqual([1, 2, 3, 0]);
  });

  it('keeps the four strongest influences, summing to one', () => {
    const w = topFour([0, 1, 2, 3, 4], [0.1, 0.4, 0.05, 0.3, 0.15]);
    expect(w.map(([j]) => j)).toEqual([1, 3, 4, 0]);
    expect(w.reduce((s, [, x]) => s + x, 0)).toBeCloseTo(1, 6);
    expect(topFour([5], [0])).toEqual([[0, 1], [0, 0], [0, 0], [0, 0]]);
  });

  it('makes an idle that loops and moves the root more than the tips', () => {
    const { times, rot } = idleOf([{ name: 'root', depth: 0 }, { name: 'tip', depth: 6 }], 2, 10);
    expect(times.at(-1)).toBeCloseTo(2);
    const q = rot.root, last = q.length - 4;
    for (let k = 0; k < 4; k++) expect(q[last + k]).toBeCloseTo(q[k], 6);
    const swing = (r) => Math.max(...r.filter((_, i) => i % 4 === 0).map(Math.abs));
    expect(swing(rot.root)).toBeGreaterThan(swing(rot.tip));
  });

  it('matches the rigger’s joints to the file’s in order, stepping over a leaf it dropped', () => {
    const site = [[0, 0, 0], [0, 1, 0], [0, 2, 0], [0, 1.5, 0.3], [1, 1, 0]];
    expect(matchInOrder(site, site, 0.05)).toEqual([0, 1, 2, 3, 4]);
    // Rick's: the head's end (index 2) gone, the rest in order
    expect(matchInOrder(site, [site[0], site[1], site[3], site[4]], 0.05)).toEqual([0, 1, 3, 4]);
    // a joint out of place, or the rigger's order not the file's, is refused
    expect(matchInOrder(site, [site[0], [5, 5, 5], site[2], site[3], site[4]], 0.05)).toBe(null);
    expect(matchInOrder(site, [site[1], site[0], site[2], site[3], site[4]], 0.05)).toBe(null);
    expect(matchInOrder(site.slice(0, 2), site, 0.05)).toBe(null);
  });

  it('finds the vertices that stand together, and gives them one weighting', () => {
    const pts = new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1e-7, 5, 5, 5]);
    expect(weldGroups(pts, 1e-5)).toEqual([[0, 2], [1, 3]]);
    const one = averageInfluences([[[1, 2, 0, 0], [0.5, 0.5, 0, 0]], [[1, 3, 0, 0], [1, 0, 0, 0]]]);
    expect(one[0]).toEqual([1, 0.75]);
    expect(one.reduce((s, [, w]) => s + w, 0)).toBeCloseTo(1, 6);
  });

  it('eases from the file’s own weights to the rigger’s across the band', () => {
    expect(keepShare(0.1, 0.5, 0.05)).toBe(1);
    expect(keepShare(0.5, 0.1, 0.05)).toBe(0);
    expect(keepShare(0.3, 0.3, 0.05)).toBeCloseTo(0.5);
    expect(keepShare(Infinity, 0.1, 0.05)).toBe(0);
    expect(keepShare(0.1, Infinity, 0.05)).toBe(1);
    expect(keepShare(0.29, 0.31, 0.05)).toBeGreaterThan(0.5);
  });
});
