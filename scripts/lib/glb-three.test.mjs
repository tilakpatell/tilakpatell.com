import { describe, expect, it } from 'vitest';
import { parseGlb } from './glb-three.mjs';

describe('a GLB read as three reads it, in Node', () => {
  it('builds a figure’s bones and skinned mesh, its maps left out', async () => {
    const g = await parseGlb('public/models/seven-forms/vader.glb');
    const bones = [];
    const skeletons = new Set();
    g.scene.traverse((o) => {
      if (o.isBone) bones.push(o.name);
      if (o.isSkinnedMesh) skeletons.add(o.skeleton.bones.length);
    });
    // (its one mesh's five materials, a skinned part each, on the one rig)
    expect([...skeletons]).toEqual([66]);
    expect(bones).toContain('mixamorigRightHand');
    expect(bones).toContain('mixamorigLeftHandIndex4');
  });
  it('reads a meshopt-compressed file, its empty nodes kept', async () => {
    const g = await parseGlb('public/models/seven-forms/hilt-vader.glb');
    expect(g.scene.getObjectByName('emitter')).toBeTruthy();
  });
});
