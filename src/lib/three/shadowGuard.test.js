import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { guardShadowNodes } from './shadowGuard';

// a frame as three's NodeFrame hands it to updateBefore
const frame = () => ({ renderer: { shadowMap: { type: THREE.PCFShadowMap } }, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), frameId: 1 });
const castingNode = () => {
  const light = new THREE.DirectionalLight();
  light.castShadow = true;
  return new THREE.ShadowNode(light);
};

describe('a shadow node whose map is gone', () => {
  it('threw from inside the frame as three has it, and is passed by once guarded', () => {
    // (a node three has freed, or not yet set up: no map)
    const freed = castingNode();
    expect(freed.shadowMap).toBe(null);
    expect(() => freed.updateBefore(frame())).toThrow(/depthTexture/);
    guardShadowNodes(THREE.ShadowNode);
    expect(() => castingNode().updateBefore(frame())).not.toThrow();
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
