import { describe, expect, it } from 'vitest';
import { BLOOM } from '../../../lib/three/bloom';
import { chainFor } from './hooks';

describe('the post chain', () => {
  it('is the house bloom on every tier, tone-mapped out at the end', () => {
    for (const tier of ['low', 'mid', 'high', 'ultra']) {
      const kinds = chainFor(tier, 'webgpu').map((p) => p.kind);
      expect(kinds[0]).toBe('render');
      expect(kinds.at(-1)).toBe('output');
      expect(chainFor(tier, 'webgpu').find((p) => p.kind === 'bloom')).toMatchObject({ threshold: BLOOM.threshold, strength: BLOOM.strength, radius: BLOOM.radius });
    }
  });

  it('smooths edges from mid up, SMAA standing in for TRAA where the backend can’t build it', () => {
    expect(chainFor('low', 'webgpu').map((p) => p.kind)).not.toContain('smaa');
    expect(chainFor('mid', 'webgpu').map((p) => p.kind)).toContain('smaa');
    expect(chainFor('high', 'webgpu').map((p) => p.kind)).toContain('traa');
    expect(chainFor('high', 'nodes-webgl').map((p) => p.kind)).toEqual(['render', 'ao', 'bloom', 'smaa', 'output']);
  });

  it('grades the picture from mid up, so night reads as moonlight on mid as on high', () => {
    const grade = () => null;
    for (const tier of ['mid', 'high', 'ultra']) expect(chainFor(tier, 'nodes-webgl', { grade }).map((p) => p.kind), tier).toContain('grade');
    expect(chainFor('mid', 'nodes-webgl', { grade }).map((p) => p.kind)).toEqual(['render', 'bloom', 'grade', 'smaa', 'output']);
    expect(chainFor('low', 'nodes-webgl', { grade }).map((p) => p.kind)).not.toContain('grade');
  });

  it('puts the occlusion under what stands on high and ultra, before the bloom, Mid and Low as they were', () => {
    for (const tier of ['high', 'ultra'])
      for (const backend of ['webgpu', 'nodes-webgl']) {
        const kinds = chainFor(tier, backend).map((p) => p.kind);
        expect(kinds.indexOf('ao'), `${tier} ${backend}`).toBe(1);
        expect(kinds.indexOf('ao')).toBeLessThan(kinds.indexOf('bloom'));
      }
    for (const tier of ['low', 'mid']) expect(chainFor(tier, 'webgpu').map((p) => p.kind)).not.toContain('ao');
    expect(chainFor('high', 'webgpu').find((p) => p.kind === 'ao')).toMatchObject({ radius: 0.5, scale: 0.75, denoise: true });
  });
});
