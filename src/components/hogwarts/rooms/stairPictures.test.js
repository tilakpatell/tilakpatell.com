import { describe, expect, it } from 'vitest';
import { stairPictures, stairSpots } from './stairPictures';
import { createRoomKit, countOf } from './kit';
import { hangs } from '../rules/portraits';
import { SHAFT, landingAt } from './plan/staircase';
import { LANDINGS } from '../rules/staircases';

const H = SHAFT.half;

describe('the Grand Staircase’s pictures', () => {
  it('hangs the walls crowded on high, fewer on low', () => {
    const high = stairSpots({ tier: 'high' });
    const low = stairSpots({ tier: 'low' });
    expect(high.length).toBeGreaterThan(300);
    expect(low.length).toBeLessThan(high.length / 2);
  });

  it('keeps every picture on a wall, inside the shaft, clear of the windows, the great doors and the landings’ doors', () => {
    for (const s of stairSpots()) {
      const [x, y, z] = s.at;
      expect(Math.max(Math.abs(x), Math.abs(z))).toBeCloseTo(H - 0.08, 6);
      expect(y - s.h / 2).toBeGreaterThanOrEqual(0.5);
      expect(y + s.h / 2).toBeLessThan(SHAFT.floor * SHAFT.floors);
      // (the great doors in the south wall)
      if (z > H - 1 && Math.abs(x) < 2.6) expect(y - s.h / 2).toBeGreaterThan(7.5);
      // (the high windows: none of them covered)
      for (const [wx, wy, wz] of [[-6, 12, -H], [-2, 21, -H], [2, 12, -H], [6, 21, -H], [-6, 16, H], [-2, 25, H], [2, 16, H], [6, 25, H]])
        if (Math.abs(z - wz) < 0.5) {
          const clear = Math.abs(x - wx) - s.w / 2 > 1.0 || y + s.h / 2 < wy - 0.3 || y - s.h / 2 > wy + 7;
          expect(clear, `${s.id} over the window at ${wx}, ${wy}`).toBe(true);
        }
      // (a landing’s door and torches: nothing hung across them on its floor)
      for (const l of LANDINGS) {
        const p = landingAt(l.id);
        const wallX = l.side === 'w' ? -H : H;
        if (Math.abs(x - wallX) > 0.5) continue;
        const onFloor = y - s.h / 2 < p.at[1] + 4.4 && y + s.h / 2 > p.at[1];
        if (onFloor) expect(Math.abs(z - p.at[2]) - s.w / 2, `${s.id} at the door of ${l.id}`).toBeGreaterThan(4.3);
      }
    }
  });

  it('puts the lot up in a few draws, the named sitters among them', () => {
    for (const tier of ['high', 'low']) {
      const kit = createRoomKit({ tier });
      const p = stairPictures({ kit, tier, pstate: hangs() });
      const { draws } = countOf(p.gallery.group);
      expect(draws, tier).toBeLessThanOrEqual(tier === 'low' ? 1 : 8);
      expect(p.frameSpots.map((f) => f.subject)).toContain('cadogan');
      expect(p.show('0w-a', null)).toBe(true);
      expect(p.show('0w-a', 'cadogan')).toBe(true);
      expect(p.show('fatlady', 'fatladyBack')).toBe(true);
      p.gallery.dispose();
      kit.dispose();
    }
  });
});
