import { describe, expect, it } from 'vitest';
import { BLEND, CUTS, SETS } from './arrival';
import { routeOf, shotFor } from './arrival/shots';
import { BEATS } from '../rules/arrival';
import { ANCHORS_C } from '../module';

// (how far an ease may carry the eye in its second and a half, and how far turn it: past that it is a whip)
const EASE_M = 8;
const EASE_TURN = 30; // degrees

describe('the arrival’s cuts', () => {
  it('eases only between shots that stand near each other; the rest cut', () => {
    const route = routeOf(ANCHORS_C.route);
    for (let i = 1; i < BEATS.length; i++) {
      const next = BEATS[i].id;
      if (CUTS.has(next)) continue;
      const a = shotFor(BEATS[i - 1].id, 1, { anchors: ANCHORS_C, route, sets: SETS });
      const b = shotFor(next, 0, { anchors: ANCHORS_C, route, sets: SETS });
      const moved = Math.hypot(...a.at.map((v, j) => v - b.at[j]));
      const da = a.look.map((v, j) => v - a.at[j]);
      const db = b.look.map((v, j) => v - b.at[j]);
      const turn = (Math.acos(Math.min(1, da.reduce((s, v, j) => s + v * db[j], 0) / Math.hypot(...da) / Math.hypot(...db))) * 180) / Math.PI;
      expect(moved / BLEND, `${BEATS[i - 1].id} → ${next}`).toBeLessThan(EASE_M / BLEND);
      expect(turn, `${BEATS[i - 1].id} → ${next}`).toBeLessThan(EASE_TURN);
    }
  });
});
