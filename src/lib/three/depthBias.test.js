import { describe, expect, it } from 'vitest';
import { flipDepthBias } from './depthBias';

// a backend's pipeline maker that keeps what it read from the material, as three's does
const webgpu = () => {
  const seen = [];
  return {
    seen,
    renderer: {
      backend: {
        pipelineUtils: {
          createRenderPipeline(renderObject) {
            const m = renderObject.material;
            seen.push(m.polygonOffset ? [m.polygonOffsetFactor, m.polygonOffsetUnits] : null);
            return 'made';
          },
        },
      },
    },
  };
};

describe('flipDepthBias', () => {
  it('turns a decal’s offset round while its pipeline is made under a reversed buffer, and back after', () => {
    const { renderer, seen } = webgpu();
    flipDepthBias(renderer, true);
    const decal = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };
    expect(renderer.backend.pipelineUtils.createRenderPipeline({ material: decal }, null)).toBe('made');
    expect(seen[0]).toEqual([2, 4]);
    expect(decal.polygonOffsetFactor).toBe(-2);
    expect(decal.polygonOffsetUnits).toBe(-4);
  });

  it('leaves a material with no offset, and a standard buffer, alone', () => {
    const a = webgpu();
    flipDepthBias(a.renderer, true);
    a.renderer.backend.pipelineUtils.createRenderPipeline({ material: { polygonOffset: false, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } }, null);
    expect(a.seen[0]).toBeNull();
    const b = webgpu();
    flipDepthBias(b.renderer, false);
    b.renderer.backend.pipelineUtils.createRenderPipeline({ material: { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } }, null);
    expect(b.seen[0]).toEqual([-2, -2]);
  });

  it('puts the material back even when the pipeline fails', () => {
    const renderer = { backend: { pipelineUtils: { createRenderPipeline() { throw new Error('no'); } } } };
    flipDepthBias(renderer, true);
    const m = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 };
    expect(() => renderer.backend.pipelineUtils.createRenderPipeline({ material: m }, null)).toThrow('no');
    expect([m.polygonOffsetFactor, m.polygonOffsetUnits]).toEqual([-1, -3]);
  });

  it('flips the offset a WebGL 2 draw sets under a reversed buffer, and undoes itself', () => {
    const calls = [];
    const state = { setPolygonOffset: (on, f, u) => calls.push([on, f, u]) };
    const renderer = { backend: { isWebGLBackend: true, state } };
    const undo = flipDepthBias(renderer, true);
    state.setPolygonOffset(true, -2, -2);
    undo();
    state.setPolygonOffset(true, -2, -2);
    expect(calls).toEqual([[true, 2, 2], [true, -2, -2]]);
  });
});
