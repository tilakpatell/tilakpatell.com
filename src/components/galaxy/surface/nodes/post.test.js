import { describe, expect, it } from 'vitest';
import { bloomSize as glslBloomSize } from '../../../universe/post';
import { UNREAL, bloomSize } from './post';
import { chainPasses } from './chain';

// (the post builds a PostProcessing on a renderer: drawn and compared in a
// browser, against universe/post.js through the same scene, at 52.8 dB)
describe('the surface’s post as nodes', () => {
  it('keeps the grade on the software desert while dropping bloom and multisampling', () => {
    const grade = () => {};
    const standard = chainPasses('low', null, 'nodes-webgl', {}, { grade });
    const limited = chainPasses('low', null, 'nodes-webgl', {}, { grade, softwareRaster: true });
    expect(standard.map((p) => p.kind)).toEqual(['render', 'ssgi', 'denoise', 'ao', 'bloom', 'lensflare', 'grade', 'smaa', 'output']);
    expect(standard.find((p) => p.kind === 'ssgi')).toMatchObject({ preset: 'least', slices: 1, steps: 6 });
    expect(standard.find((p) => p.kind === 'ao').resolutionScale).toBe(0.25);
    expect(standard[0].antialias).toBeUndefined();
    expect(limited.map((p) => p.kind)).toEqual(['render', 'ssgi', 'denoise', 'ao', 'grade', 'smaa', 'output']);
    expect(limited[0].antialias).toBe(false);
    expect(limited.find((p) => p.kind === 'grade').node).toBe(grade);
  });

  it('sizes its bloom as the GLSL post does', () => {
    for (const [w, h, small] of [[1280, 800, false], [390, 844, true], [4000, 2000, false]]) expect(bloomSize(w, h, { small })).toEqual(glslBloomSize(w, h, { small }));
  });

  it('glows as UnrealBloomPass does: its composite is three times the strength', () => {
    expect(UNREAL).toBe(3);
  });
});
