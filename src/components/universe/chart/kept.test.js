import { describe, expect, it } from 'vitest';
import { KEPT_KEY, keptTurn, parseKept, withTurn } from './kept';
import { navOpen } from './marks';
import { CAMERA } from './camera';

const ship = { x: 120, y: 0, z: -40, heading: 0 };

describe('the chart’s turn and tilt, kept between openings', () => {
  it('keeps the turn and the tilt, and nothing of where it looked or how far out it was', () => {
    expect(KEPT_KEY).toBe('tp-universe-chart');
    expect(keptTurn({ focus: [1, 2, 3], range: 9000, yaw: 0.7, pitch: 0.4, follow: false })).toEqual({ yaw: 0.7, pitch: 0.4 });
    expect(keptTurn(null)).toBeNull();
    expect(keptTurn({ yaw: NaN, pitch: 0 })).toBeNull();
  });

  it('reads back only a turn and a tilt, and takes anything else stored for none', () => {
    expect(parseKept({ yaw: 1, pitch: 0.2, range: 5 })).toEqual({ yaw: 1, pitch: 0.2 });
    for (const bad of [null, undefined, 'x', 3, [], [1, 2], {}, { yaw: 1 }, { yaw: '1', pitch: 0 }, { yaw: Infinity, pitch: 0 }]) expect(parseKept(bad), JSON.stringify(bad)).toBeNull();
  });

  it('still opens close in on the ship, turned and tilted as it was left, the tilt held to the view’s own', () => {
    const open = navOpen(ship);
    const turned = withTurn(open, { yaw: 1.2, pitch: 0.3 });
    expect(turned).toMatchObject({ focus: open.focus, range: open.range, follow: open.follow, yaw: 1.2, pitch: 0.3 });
    expect(turned.lens).toBe(open.lens);
    // (looking straight down, kept)
    expect(withTurn(open, { yaw: 0, pitch: 0 }).pitch).toBe(0);
    // (a tilt past what the chart allows is held to it; a turn past a whole one wrapped)
    expect(withTurn(open, { yaw: 0, pitch: 9 }).pitch).toBe(CAMERA.pitchMax);
    expect(Math.abs(withTurn(open, { yaw: 7 * Math.PI, pitch: 0.3 }).yaw)).toBeLessThanOrEqual(Math.PI + 1e-9);
    // (nothing kept, or garbage: as it opens)
    expect(withTurn(open, null)).toBe(open);
    expect(withTurn(open, 'garbage')).toBe(open);
  });
});
