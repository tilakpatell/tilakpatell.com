import { describe, expect, it, vi } from 'vitest';
import * as tsl from 'three/tsl';
import {
  ChainBloomNode,
  bloomLevels,
  bloomWeights,
  chainBloom,
  karisWeight,
  softThresholdShare,
} from './bloomChainNode';

describe('ChainBloomNode — pure-TSL Jimenez 13-tap + Karis firefly guard mip pyramid', () => {
  it('computes resolution-invariant mip count and normalized energy-conserving weights', () => {
    expect(bloomLevels(1080)).toBe(7);
    expect(bloomLevels(256)).toBe(7);
    expect(bloomLevels(64)).toBe(5);
    expect(bloomLevels(8)).toBe(3);

    for (const sharpness of [0.1, 0.5, 0.9]) {
      const w = bloomWeights(6, sharpness);
      expect(w).toHaveLength(6);
      const total = w.reduce((a, b) => a + b, 0);
      expect(total).toBeCloseTo(1, 10);
      for (const v of w) expect(v).toBeGreaterThan(0);
    }
  });

  it('suppresses isolated single-pixel HDR fireflies via Karis inverse-luminance weighting', () => {
    const normalW = karisWeight(0.2, 0.2, 0.2, 0.25);
    const fireflyW = karisWeight(50, 50, 50, 0.25);
    expect(fireflyW).toBeLessThan(normalW * 0.05);
  });

  it('computes smooth soft-knee threshold plus physical lens veil', () => {
    const below = softThresholdShare(0.1, { threshold: 1.2, knee: 0.4, strength: 0.5, veil: 0.02 });
    expect(below).toBeCloseTo(0.02, 6);
    const bright = softThresholdShare(10.0, { threshold: 1.2, knee: 0.4, strength: 0.5, veil: 0.02 });
    expect(bright).toBeGreaterThan(0.4);
  });

  it('constructs ChainBloomNode with live uniforms, mip render targets and clean dispose', () => {
    const input = tsl.vec4(2, 2, 2, 1);
    const node = chainBloom(input, { threshold: 1.4, knee: 0.5, strength: 0.4, veil: 0.025, levels: 6 });
    expect(node).toBeInstanceOf(ChainBloomNode);
    expect(node.isNode).toBe(true);
    expect(node.threshold.value).toBeCloseTo(1.4, 6);
    expect(node.veil.value).toBeCloseTo(0.025, 6);
    expect(node._downs).toHaveLength(6);
    expect(node._ups).toHaveLength(5);

    node.setSize(1920, 1080);
    expect(node._downs[0].width).toBe(960);
    expect(node._downs[0].height).toBe(540);
    expect(node._downs[1].width).toBe(480);

    node.radius = 0.7;
    expect(node.sharpness).toBeCloseTo(0.3, 6);
    expect(node.getTextureNode().isNode).toBe(true);
    node.dispose();
  });

  it('is a Node, as three r187’s own BloomNode is, and says nothing of TempNode’s deprecation as it is made', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const node = chainBloom(tsl.vec4(1, 1, 1, 1));
      expect(node.isTempNode).toBeUndefined();
      expect(warn.mock.calls.flat().join(' ')).not.toContain('TempNode');
      node.dispose();
    } finally {
      warn.mockRestore();
    }
  });
});
