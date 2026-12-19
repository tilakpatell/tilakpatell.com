import { describe, expect, it } from 'vitest';
import { FAR, buildFarGeometry } from './far';

describe('the far castle', () => {
  const g = buildFarGeometry();
  const triangles = g.attributes.position.count / 3;

  it('is one geometry, no dearer than it was: on low it is the castle at every distance', () => {
    expect(g.groups?.length ?? 0).toBeLessThanOrEqual(1);
    // (12,268 before the skyline was re-massed: what it gained in towers and wings it paid for in its
    // windows’ heads, the covered bridge’s posts and the courtyard fountain, which no one sees from afar)
    expect(triangles).toBeLessThanOrEqual(12268);
    expect(triangles).toBeGreaterThan(8000);
    expect(FAR.low).toBe(0);
  });

  it('assigns masonry, rubble and slate only to their own surfaces in the merged draw', () => {
    const surface = g.getAttribute('aSurface');
    expect(surface.count).toBe(g.getAttribute('position').count);
    expect(surface.array).toBeInstanceOf(Float32Array); // (WebGPU has no one-component 8-bit vertex format)
    expect(new Set(Array.from(surface.array, (v) => Math.round(v * 3)))).toEqual(new Set([0, 1, 2, 3]));
    const lit = g.getAttribute('aLit');
    for (let i = 0; i < lit.count; i++) {
      if (lit.getX(i) < 1.5 && surface.getX(i) !== 0) throw new Error('A window received masonry');
    }
  });

  it('draws lit panes after the masonry when the depth buffer rounds them to the same depth', () => {
    const lit = g.attributes.aLit.array;
    const firstPane = lit.findIndex((value) => value < 1.5);
    expect(firstPane).toBeGreaterThan(0);
    expect(lit.subarray(firstPane).every((value) => value < 1.5)).toBe(true);
  });

  it('keeps its windows, each on its own threshold, to light one at a time at dusk', () => {
    const lit = g.attributes.aLit.array;
    const glass = new Set();
    for (const v of lit) if (v < 1.5) glass.add(Math.round(v * 1000));
    expect(glass.size).toBeGreaterThan(200);
  });
});
