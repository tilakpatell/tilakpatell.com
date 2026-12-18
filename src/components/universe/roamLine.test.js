import { describe, expect, it } from 'vitest';
import { HULLS, MAP_METRE } from '../../data/hulls';
import { gapOf } from '../../lib/capital/line';
import { frameToward, lineAgainst, placeIn } from './roamLine';

const ships = (kinds) => kinds.map((kind) => ({ kind, metres: HULLS[kind].metres }));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe('the side that comes for a flown capital, laid by the line at true sizes', () => {
  it('its guide stands at the line’s place: no offset', () => {
    const laid = lineAgainst(ships(['destroyer', 'interdictor', 'lightcruiser']), { seed: 'x' });
    const guide = laid.find((s) => s.guide);
    expect(guide.kind).toBe('destroyer');
    expect(guide.offset).toEqual([0, 0, 0]);
  });

  it('offsets are in the line’s own frame, in map units by MAP_METRE: no two hulls within GAP', () => {
    const laid = lineAgainst(ships(['destroyer', 'destroyer', 'interdictor']), { seed: 'y' });
    for (let i = 0; i < laid.length; i++)
      for (let j = i + 1; j < laid.length; j++) {
        const a = laid[i], b = laid[j];
        const gap = gapOf(a.metres, b.metres) * MAP_METRE;
        const half = (s) => (s.lying ? [s.metres / 2, s.beam / 2, s.height / 2] : [s.beam / 2, s.metres / 2, s.height / 2]).map((v) => v * MAP_METRE);
        const ha = half(a), hb = half(b);
        const apart = [0, 1].some((k) => Math.abs(a.offset[k] - b.offset[k]) - ha[k] - hb[k] >= gap - 1e-9) || Math.abs(a.offset[2] - b.offset[2]) - ha[2] - hb[2] >= -1e-9;
        expect(apart, `${a.kind} ${b.kind}`).toBe(true);
      }
  });

  it('the line’s frame faces the flown ship, level', () => {
    const f = frameToward([0, 0, 0], [100, 0, 0]);
    expect(f.toward).toEqual([1, 0, 0]);
    expect(dot(f.across, f.toward)).toBeCloseTo(0, 12);
    expect(f.up).toEqual([0, 1, 0]);
  });

  it('a ship placed in the frame: the guide’s place plus its offset, its heading the map’s yaw', () => {
    const laid = lineAgainst(ships(['destroyer', 'interdictor']), { seed: 'z' });
    const f = frameToward([0, 0, 0], [0, 0, -100]);
    for (const s of laid) {
      const p = placeIn(s, f, [10, 0, 10]);
      const back = [p.at[0] - 10, p.at[1], p.at[2] - 10];
      expect(dot(back, f.across)).toBeCloseTo(s.offset[0], 9);
      expect(dot(back, f.toward)).toBeCloseTo(s.offset[1], 9);
      // (the map's yaw: forward is [−sin, −cos]; a ship lying across faces ±across, one bow-on faces toward)
      const fwd = [-Math.sin(p.yaw), 0, -Math.cos(p.yaw)];
      expect(Math.abs(dot(fwd, s.lying ? f.across : f.toward))).toBeCloseTo(1, 9);
    }
  });

  it('a kind with no parts row does not come: left out, nothing in its place', () => {
    const laid = lineAgainst([...ships(['destroyer']), { kind: 'fedcruiser', metres: 1200 }], { seed: 'm' });
    expect(laid.map((s) => s.kind)).toEqual(['destroyer']);
  });
});
