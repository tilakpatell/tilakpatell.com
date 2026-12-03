import { describe, expect, it } from 'vitest';
import { createStands, spectatorGeometry } from './stands';
import { PITCH } from '../rules/quidditch';

describe('the match’s crowd', () => {
  it('is people with a body, a head, a scarf, an arm and a hat, each part told apart', () => {
    const g = spectatorGeometry();
    const parts = new Set(g.attributes.part.array);
    expect([...parts].sort()).toEqual([0, 1, 2, 3, 4]);
    g.computeBoundingBox();
    // (sat on a bench: head and shoulders over the rail, a hat’s point the tallest)
    expect(g.boundingBox.min.y).toBeGreaterThan(-1e-6);
    expect(g.boundingBox.max.y).toBeGreaterThan(1.1);
    expect(g.boundingBox.max.y).toBeLessThan(1.5);
    const tris = g.attributes.position.count / 3;
    expect(tris).toBeGreaterThan(60);
    expect(tris).toBeLessThan(220);
    expect(spectatorGeometry({ spare: true }).attributes.position.count).toBeLessThan(g.attributes.position.count);
  });

  it('fills the stand-ins’ tiers by the tier, inside the outside budget', () => {
    const high = createStands({ tier: 'high' });
    const low = createStands({ tier: 'low' });
    expect(low.count).toBeLessThan(high.count);
    let tris = 0;
    let draws = 0;
    high.group.traverse((o) => {
      if (!o.isMesh) return;
      draws++;
      tris += (o.geometry.attributes.position.count / 3) * (o.isInstancedMesh ? o.count : 1);
    });
    // (six stands, the turf, the hoops, the crowd)
    expect(draws).toBeLessThanOrEqual(9);
    expect(tris).toBeLessThan(260000);
    // the commentator’s box is over the first long stand, off the pitch
    expect(Math.abs(high.box.z)).toBeGreaterThan(PITCH.width / 2);
    high.dispose();
    low.dispose();
  });
});
