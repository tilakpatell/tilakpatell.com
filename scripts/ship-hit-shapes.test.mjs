import { describe, expect, it } from 'vitest';
import { galaxyModels, measure, partsReport } from './ship-hit-shapes.mjs';
import { partsOf } from '../src/lib/combat/shipParts.js';

// a box one long, its middle at the origin: 12 triangles
const cube = () => {
  const positions = new Float32Array([-0.3, -0.2, -0.5, 0.3, -0.2, -0.5, 0.3, 0.2, -0.5, -0.3, 0.2, -0.5, -0.3, -0.2, 0.5, 0.3, -0.2, 0.5, 0.3, 0.2, 0.5, -0.3, 0.2, 0.5]);
  const indices = new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5]);
  return { positions, indices };
};

describe('how far a hit shape is from the ship as drawn', () => {
  it('a hull with every triangle agrees with the model on every ray, and misses by nothing', () => {
    const { positions, indices } = cube();
    const m = measure(positions, indices, { tris: 100, rays: 300 });
    expect(m.disagree).toBe(0);
    expect(m.worst).toBeCloseTo(0, 6);
    expect(m.us).toBeGreaterThan(0);
  });

  it('counts each gun, engine, bridge, shield and turret, and the ones placed by hand', () => {
    const r = partsReport(partsOf('falcon'));
    expect(r.own).toBeGreaterThan(5);
    expect(r.byHand).toBe(r.list.filter((p) => ['gun-port', 'gun-starboard', 'shield'].includes(p.id)).length);
    expect(partsReport(null)).toEqual({ own: 0, byHand: 0, list: [] });
  });

  it('reads the galaxy’s model table, its noses turned to numbers', async () => {
    const m = await galaxyModels();
    expect(m.moncal).toEqual({ url: '/models/galaxy/moncal.glb', nose: 0 });
    expect(m.houndstooth.nose).toBeCloseTo(Math.PI / 2, 9);
  });
});
