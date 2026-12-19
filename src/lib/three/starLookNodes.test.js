import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { starUniforms } from './starLook';
import { NYQUIST_SIGMA_PX, starNodeUniforms, starNodes } from './starLookNodes';

describe('starLookNodes, the twin of starLook', () => {
  it('has the same uniforms by name, at the same values', () => {
    const a = starUniforms();
    const n = starNodeUniforms();
    expect(Object.keys(n).sort()).toEqual(Object.keys(a).sort());
    for (const k of Object.keys(a)) expect(n[k].value, k).toBe(a[k].value);
    // (fresh each time, as starUniforms is: one sky's aim is not another's)
    expect(starNodeUniforms().uFocus).not.toBe(n.uFocus);
  });

  it('gives a material its vertex and its colour, as nodes, across reversed-Z and standard-Z', () => {
    const { vertexNode, colorNode } = starNodes(5096, starNodeUniforms());
    expect(vertexNode.isNode).toBe(true);
    expect(colorNode.isNode).toBe(true);
    // (with a fade of its own, as the universe map's sky passes one)
    const faded = starNodes(5096, starNodeUniforms(), { fade: 0.5, reversedDepth: true });
    expect([faded.vertexNode.isNode, faded.colorNode.isNode]).toEqual([true, true]);
    const std = starNodes(5096, starNodeUniforms(), { reversedDepth: false });
    expect([std.vertexNode.isNode, std.colorNode.isNode]).toEqual([true, true]);
  });

  it('eliminates reversed-Z near-plane clip bug, +0.4 linear floor inflation, and synthetic diffraction spikes', () => {
    expect(NYQUIST_SIGMA_PX).toBeGreaterThanOrEqual(0.58);
    const src = readFileSync(new URL('./starLookNodes.js', import.meta.url), 'utf8');
    expect(src).toContain('starClipZ(');
    expect(src).not.toContain('p.w.mul(0.99999)');
    expect(src).not.toContain('.add(0.4)');
    expect(src).not.toContain('const spikes');
  });
});
