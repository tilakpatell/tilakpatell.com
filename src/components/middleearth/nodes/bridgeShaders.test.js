import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as nodes from './bridgeShaders';

// the values the GLSL original had when it was deleted (2026-12-05)
describe('nodes/bridgeShaders, the twin of the bridge’s ward', () => {
  it('exports what the original exported', () => {
    expect(Object.keys(nodes).sort()).toEqual(['wardMaterial']);
  });

  it('makes a node material whose uniforms carry the GLSL’s names and values', () => {
    const n = nodes.wardMaterial();
    expect(n.isNodeMaterial).toBe(true);
    expect(Object.keys(n.uniforms)).toEqual(['opacity']);
    expect(n.uniforms.opacity.value).toBe(0);
    expect([n.transparent, n.depthWrite, n.blending, n.side, n.fog]).toEqual([true, false, THREE.AdditiveBlending, THREE.FrontSide, false]);
    // the bridge’s write lands on the node
    n.uniforms.opacity.value = 0.7;
    expect(n.opacityNode.value).toBe(0.7);
  });
});
