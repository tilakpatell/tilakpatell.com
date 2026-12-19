import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { guardShadowNodes } from './shadowGuard';

// a frame as three's NodeFrame hands it to updateBefore (not precompiling: three r187 draws no shadow while it does)
const frame = () => ({ renderer: { shadowMap: { type: THREE.PCFShadowMap }, _precompilationState: null }, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), frameId: 1 });
const castingNode = () => {
  const light = new THREE.DirectionalLight();
  light.castShadow = true;
  return new THREE.ShadowNode(light);
};

describe('a shadow node whose map is gone', () => {
  it('went on to draw its pass with no map to draw into, as three r187 has it, and is passed by once guarded', () => {
    // (a node three has freed, or not yet set up: no map)
    const freed = castingNode();
    expect(freed.shadowMap).toBe(null);
    let drew = 0;
    freed.updateShadow = () => drew++;
    freed.updateBefore(frame());
    expect(drew).toBe(1);
    // (three's own pass: drawn into the node's map, which null makes the canvas, and VSM's blur reads its depth)
    const pass = THREE.ShadowNode.prototype.updateShadow.toString();
    expect(pass).toContain('renderer.setRenderTarget( shadowMap );');
    expect(THREE.ShadowNode.prototype.vsmPass.toString()).toContain('this.shadowMap.depth');
    guardShadowNodes(THREE.ShadowNode);
    const guarded = castingNode();
    let after = 0;
    guarded.updateShadow = () => after++;
    expect(() => guarded.updateBefore(frame())).not.toThrow();
    expect(after).toBe(0);
  });

  it('one with its map is updated as before, and guarding twice wraps once', () => {
    guardShadowNodes(THREE.ShadowNode);
    const wrapped = THREE.ShadowNode.prototype.updateBefore;
    guardShadowNodes(THREE.ShadowNode);
    expect(THREE.ShadowNode.prototype.updateBefore).toBe(wrapped);
    const node = castingNode();
    let asked = 0;
    node.shadowMap = { depthTexture: { version: 3 } };
    node.updateShadow = () => asked++;
    node.updateBefore(frame());
    expect(asked).toBe(1);
  });

  it('is nothing without a class to guard', () => {
    expect(() => guardShadowNodes(undefined)).not.toThrow();
  });
});
