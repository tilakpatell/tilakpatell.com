import * as THREE from 'three/webgpu';
import * as tsl from 'three/tsl';
import { describe, expect, it } from 'vitest';
import { CONTACT, createContactShadowNode, grazingFade, isSky, occludes, stepDistance, viewZOf } from './contactShadowNode.js';

describe('contact shadows on the screen', () => {
  it('builds a node from a depth texture, a normal, a light and a camera', () => {
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    const depthNode = tsl.texture(new THREE.DepthTexture(4, 4));
    for (const reversedZ of [true, false]) {
      const node = createContactShadowNode({ depthNode, normalNode: tsl.vec3(0, 1, 0), lightDir: new THREE.Vector3(1, 1, 0), camera, reversedZ, steps: 500 });
      expect(node?.isNode).toBe(true);
    }
  });

  it('six steps over 65 cm by default, the jitter held inside its step', () => {
    expect(CONTACT).toEqual({ steps: 6, maxDistance: 0.65, thickness: 0.08 });
    for (let i = 0; i < 6; i++) {
      for (const j of [-1, 0, 0.5, 1, 2]) {
        const d = stepDistance(i, 6, j, 0.65);
        expect(d).toBeGreaterThanOrEqual((i / 6) * 0.65);
        expect(d).toBeLessThanOrEqual(((i + 1) / 6) * 0.65 + 1e-12);
      }
    }
  });

  it('reversed and standard depth read to the same distances, the sky at its own end', () => {
    const near = 0.1, far = 1000;
    for (const z of [-0.1, -1, -37, -1000]) {
      // a perspective projection's depth in [0, 1], near at 0
      const standard = (far / (far - near)) * (1 + near / z);
      expect(viewZOf(standard, near, far, false)).toBeCloseTo(z, 6);
      expect(viewZOf(1 - standard, near, far, true)).toBeCloseTo(z, 6);
    }
    expect(isSky(0, true)).toBe(true);
    expect(isSky(1, true)).toBe(false);
    expect(isSky(1, false)).toBe(true);
    expect(isSky(0, false)).toBe(false);
  });

  it('a surface within its thickness in front occludes; itself and far in front do not', () => {
    expect(occludes(0.03, 0.08)).toBe(true);
    expect(occludes(0.001, 0.08)).toBe(false);
    expect(occludes(0.2, 0.08)).toBe(false);
    expect(occludes(-0.03, 0.08)).toBe(false);
  });

  it('fades out where the light grazes', () => {
    expect(grazingFade(-0.1)).toBe(0);
    expect(grazingFade(0.1)).toBeCloseTo(0.5);
    expect(grazingFade(0.5)).toBe(1);
  });
});
