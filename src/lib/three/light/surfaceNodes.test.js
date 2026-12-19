import { describe, expect, it } from 'vitest';
import { MeshLambertNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import * as THREE from 'three';
import { surfaceTerms } from './surfaceNodes';

describe('lighting engine v2’s surface terms on a node material', () => {
  it('hooks a standard node material once, its program keyed apart, and leaves anything else', () => {
    const m = new MeshStandardNodeMaterial();
    const key = m.customProgramCacheKey();
    expect(surfaceTerms(m)).toBe(m);
    expect(m.customProgramCacheKey()).not.toBe(key);
    expect(m.customProgramCacheKey()).toContain('v2:specAA');
    expect(m.customProgramCacheKey()).toContain('v2:indirect');
    // (no occlusion map: no micro-shadow, no bounce)
    expect(m.customProgramCacheKey()).not.toContain('v2:micro');
    const once = m.customProgramCacheKey();
    surfaceTerms(m);
    expect(m.customProgramCacheKey()).toBe(once);
    const lambert = new MeshLambertNodeMaterial();
    const lk = lambert.customProgramCacheKey();
    surfaceTerms(lambert);
    expect(lambert.customProgramCacheKey()).toBe(lk);
  });

  it('micro-shadows and bounces a material with an occlusion map, the bounce left out where asked', () => {
    const m = new MeshStandardNodeMaterial({ aoMap: new THREE.Texture() });
    surfaceTerms(m);
    expect(m.customProgramCacheKey()).toContain('v2:micro');
    expect(m.customProgramCacheKey()).toContain('v2:indirect:bounce');
    const own = new MeshStandardNodeMaterial({ aoMap: new THREE.Texture() });
    surfaceTerms(own, { bounce: false });
    expect(own.customProgramCacheKey()).not.toContain(':bounce');
  });
});
