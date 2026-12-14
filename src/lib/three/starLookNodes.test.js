import { describe, expect, it } from 'vitest';
import { starUniforms } from './starLook';
import { starNodeUniforms, starNodes } from './starLookNodes';

describe('starLookNodes, the twin of starLook', () => {
  it('has the same uniforms by name, at the same values', () => {
    const a = starUniforms();
    const n = starNodeUniforms();
    expect(Object.keys(n).sort()).toEqual(Object.keys(a).sort());
    for (const k of Object.keys(a)) expect(n[k].value, k).toBe(a[k].value);
    // (fresh each time, as starUniforms is: one sky's aim is not another's)
    expect(starNodeUniforms().uFocus).not.toBe(n.uFocus);
  });

  it('gives a material its vertex and its colour, as nodes', () => {
    const { vertexNode, colorNode } = starNodes(5096, starNodeUniforms());
    expect(vertexNode.isNode).toBe(true);
    expect(colorNode.isNode).toBe(true);
    // (with a fade of its own, as the universe map's sky passes one)
    const faded = starNodes(5096, starNodeUniforms(), { fade: 0.5 });
    expect([faded.vertexNode.isNode, faded.colorNode.isNode]).toEqual([true, true]);
  });
});
