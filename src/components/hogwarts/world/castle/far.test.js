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

  it('keeps its windows, each on its own threshold, to light one at a time at dusk', () => {
    const lit = g.attributes.aLit.array;
    const glass = new Set();
    for (const v of lit) if (v < 1.5) glass.add(Math.round(v * 1000));
    expect(glass.size).toBeGreaterThan(200);
  });
});
