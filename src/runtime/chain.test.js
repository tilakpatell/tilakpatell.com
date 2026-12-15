import { describe, expect, it } from 'vitest';
import { CLASSIC, chainLook, checkChain } from './chain';

const scene = {};
const camera = {};

describe('the classic chain’s vocabulary', () => {
  it('takes render, ao, bloom, shader, output and smaa', () => {
    expect(CLASSIC).toEqual(['render', 'ao', 'bloom', 'shader', 'output', 'smaa']);
    expect(() => checkChain([{ kind: 'render', scene, camera }, { kind: 'ao', scene, camera }, { kind: 'bloom' }, { kind: 'output' }, { kind: 'smaa' }])).not.toThrow();
    expect(() => checkChain([{ kind: 'render', scene, camera }, { kind: 'bloom' }, { kind: 'output' }, { kind: 'shader', material: {} }])).not.toThrow();
  });

  it('refuses a node pass by name, and a kind it has never heard of', () => {
    for (const kind of ['ssgi', 'ssr', 'godrays', 'lensflare', 'lut', 'traa', 'denoise']) {
      expect(() => checkChain([{ kind: 'render', scene, camera }, { kind }])).toThrow(`a ${kind} pass needs the node renderer`);
    }
    expect(() => checkChain([{ kind: 'vignette' }])).toThrow('unknown pass vignette');
  });

  it('wants occlusion after a render and before the light is spread or the picture finished', () => {
    expect(() => checkChain([{ kind: 'ao', scene, camera }, { kind: 'render', scene, camera }])).toThrow('an ao pass follows a render');
    expect(() => checkChain([{ kind: 'render', scene, camera }, { kind: 'bloom' }, { kind: 'ao', scene, camera }])).toThrow('an ao pass comes before bloom');
    expect(() => checkChain([{ kind: 'render', scene, camera }, { kind: 'output' }, { kind: 'ao', scene, camera }])).toThrow('an ao pass comes before output');
    expect(() => checkChain([{ kind: 'render', scene, camera }, { kind: 'ao' }])).toThrow('an ao pass needs its scene and camera');
  });

  it('takes an output that develops its frame, and no bloom beside it: the veil is the bloom', () => {
    expect(() => checkChain([{ kind: 'render', scene, camera }, { kind: 'ao', scene, camera }, { kind: 'output', develop: { level: 'low' } }, { kind: 'smaa' }])).not.toThrow();
    expect(() => checkChain([{ kind: 'render', scene, camera }, { kind: 'bloom' }, { kind: 'output', develop: { level: 'high' } }])).toThrow('a developed output is its own bloom');
  });

  it('wants SMAA after the output, on the encoded picture its edges are found in', () => {
    expect(() => checkChain([{ kind: 'render', scene, camera }, { kind: 'smaa' }, { kind: 'output' }])).toThrow('an smaa pass follows output');
    expect(() => checkChain([{ kind: 'render', scene, camera }, { kind: 'output' }, { kind: 'smaa' }, { kind: 'smaa' }])).toThrow('one smaa pass');
  });
});

describe('what the chain draws at a level', () => {
  const high = { tier: 'high', samples: 4 };
  const ultra = { tier: 'high', samples: 8 };
  const mid = { tier: 'mid', samples: 2 };
  const low = { tier: 'low', samples: 0 };

  it('multisamples High and Ultra under a sharp screen, and gives a retina one SMAA instead', () => {
    expect(chainLook({ row: high, ratio: 1.25 })).toMatchObject({ samples: 2, smaa: false });
    expect(chainLook({ row: ultra, ratio: 1 })).toMatchObject({ samples: 4, smaa: false });
    expect(chainLook({ row: ultra, ratio: 2 })).toMatchObject({ samples: 0, smaa: true });
    expect(chainLook({ row: high, ratio: 1.75 })).toMatchObject({ samples: 0, smaa: true });
    // (the visitor’s anti-aliasing turned off: none)
    expect(chainLook({ row: { tier: 'high', samples: 0 }, ratio: 2 })).toMatchObject({ samples: 0, smaa: false });
  });

  it('gives Mid and Low the same things by a cheaper means: SMAA at every ratio in place of samples, and the occlusion', () => {
    for (const row of [mid, low]) {
      for (const ratio of [1, 1.5, 2]) expect(chainLook({ row, ratio, ao: true })).toMatchObject({ samples: 0, smaa: true, ao: true });
    }
    // (a row with no anti-aliasing at all, Low's on a software renderer, lib/device's rowOf: none, on any tier)
    for (const tier of ['low', 'mid', 'high']) expect(chainLook({ row: { tier, samples: 2, antialias: false }, ratio: 1 })).toMatchObject({ samples: 0, smaa: false });
    // (Mid with the visitor’s anti-aliasing turned off: none)
    expect(chainLook({ row: { tier: 'mid', samples: 0 }, ratio: 1.5 })).toMatchObject({ samples: 0, smaa: false });
    // (no row, nothing)
    expect(chainLook({ ao: true })).toEqual({ samples: 0, smaa: false, ao: false, dither: false });
  });

  it('draws occlusion only where asked, on every level, at the sharpest step: the first thing shed', () => {
    expect(chainLook({ row: high, ratio: 2, ao: true }).ao).toBe(true);
    expect(chainLook({ row: ultra, ratio: 2, ao: true, level: 0 }).ao).toBe(true);
    expect(chainLook({ row: ultra, ratio: 2, ao: true, level: 1 }).ao).toBe(false);
    expect(chainLook({ row: high, ratio: 2, ao: false }).ao).toBe(false);
    expect(chainLook({ row: low, ratio: 1, ao: true, level: 1 }).ao).toBe(false);
  });

  it('dithers the output on every level', () => {
    expect(chainLook({ row: ultra, ratio: 2 }).dither).toBe(true);
    expect(chainLook({ row: mid, ratio: 1.5 }).dither).toBe(true);
    expect(chainLook({ row: low, ratio: 1 }).dither).toBe(true);
  });
});
