import { describe, expect, it } from 'vitest';
import { waySpots } from './bank';
import { ANCHORS_A } from './shots';

describe('the lanterns down to the boats', () => {
  it('stand either side of the way from up the bank to the jetty, on any shore', () => {
    for (const anchors of [ANCHORS_A, { shore: { jetty: [38, 446], bank: [46, 470] } }]) {
      const [jx, jz] = anchors.shore.jetty;
      const [bx, bz] = anchors.shore.bank;
      const spots = waySpots(anchors, 7);
      expect(spots).toHaveLength(7);
      const l = Math.hypot(jx - bx, jz - bz);
      const d = [(jx - bx) / l, (jz - bz) / l];
      let last = -Infinity;
      let sides = 0;
      for (const [x, z] of spots) {
        const along = (x - bx) * d[0] + (z - bz) * d[1];
        const across = (x - bx) * -d[1] + (z - bz) * d[0];
        // (each further down the way than the last, a little off it, none past the jetty’s head)
        expect(along).toBeGreaterThan(last);
        last = along;
        expect(Math.abs(across)).toBeCloseTo(2.6, 5);
        expect(along).toBeLessThan(l);
        sides += Math.sign(across);
      }
      expect(Math.abs(sides)).toBeLessThanOrEqual(1);
    }
  });
});
