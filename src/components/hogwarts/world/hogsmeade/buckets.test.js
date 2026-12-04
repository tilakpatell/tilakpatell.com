import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createBuckets } from './buckets';

const mat = (name) => ({ name, userData: {}, transparent: false });

describe('the village’s buckets', () => {
  it('merges a material a zone, and says where each zone is', () => {
    const bk = createBuckets();
    const wood = mat('wood');
    const F = bk.frame(new THREE.Matrix4().makeTranslation(10, 0, 0), { fine: 'near:0' });
    F.box(wood, 0, 0, 0, 1, 1, 1);
    F.fine().box(wood, 0, 0, 0, 1, 1, 1);
    F.local({ at: [2, 0, 0] }).fine().box(wood, 0, 0, 0, 1, 1, 1);
    const g = new THREE.Group();
    const { draws } = bk.build(g, {});
    expect(draws).toBe(2);
    expect(bk.zones).toHaveLength(1);
    const [z] = bk.zones;
    expect(z.zone).toBe('near:0');
    expect(z.meshes).toHaveLength(1);
    expect(z.centre.x).toBeCloseTo(11, 5);
  });
  it('keeps a frame with no zone of its own as it was', () => {
    const bk = createBuckets();
    const F = bk.frame();
    expect(F.fine()).toBe(F);
    F.fine().box(mat('stone'), 0, 0, 0, 1, 1, 1);
    bk.build(new THREE.Group(), {});
    expect(bk.zones).toHaveLength(0);
  });
});
