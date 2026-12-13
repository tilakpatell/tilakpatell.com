import { describe, expect, it } from 'vitest';
import { KEEP, keptNear, near, solidsOf } from './solids';

// a castle's worth of walls on a grid, and a gate across the path at x = 40
const WALLS = solidsOf(
  Array.from({ length: 30 }, (_, i) => ({ kind: 'box', at: [(i % 6) * 22 - 40, Math.floor(i / 6) * 22 - 40], w: 14, d: 3, turn: i * 0.3 })).concat([{ kind: 'circle', at: [3, 4], r: 2 }]),
);
const GATE = solidsOf([{ id: 'gate', kind: 'box', at: [40, 0], w: 6, d: 0.6, turn: Math.PI / 2 }]);

describe('the walls near you, kept a few metres', () => {
  it('is asked for again only once you are over KEEP metres from where it was looked at', () => {
    const kept = keptNear();
    let asked = 0;
    const all = () => {
      asked += 1;
      return WALLS;
    };
    const first = kept(0, 0, '', all);
    expect(kept(KEEP - 0.01, 0, '', all)).toBe(first);
    expect(kept(0, -(KEEP - 0.01), '', all)).toBe(first);
    expect(asked).toBe(1);
    expect(kept(KEEP + 0.01, 0, '', all)).not.toBe(first);
    expect(asked).toBe(2);
    expect(kept.runs).toBe(2);
  });

  it('is asked for again when what stands has changed: a gate opened, a ship come down', () => {
    const kept = keptNear();
    const shut = kept(38, 0, 'gate', () => [...WALLS, ...GATE]);
    expect(shut).toEqual(expect.arrayContaining(GATE));
    const open = kept(38, 0, '', () => WALLS);
    expect(open.some((s) => GATE.includes(s))).toBe(false);
    expect(kept(38, 0, '', () => WALLS)).toBe(open);
    expect(kept.runs).toBe(2);
  });

  it('holds exactly the circles a fresh look finds within reach, along a walk through a gate that opens', () => {
    const kept = keptNear();
    let frames = 0;
    // (east along z = 0 at a run, a frame at a time, through the gate, which opens as you reach it; then
    // a jump away, as the development hook or a landing puts you)
    for (let x = -60; x <= 90; x += 5.2 / 60) {
      const open = x > 36;
      const all = open ? WALLS : [...WALLS, ...GATE];
      const z = Math.sin(x / 7) * 6;
      const list = kept(x, z, open ? '' : 'gate', () => all);
      expect(near(list, x, z)).toEqual(near(all, x, z));
      frames += 1;
    }
    expect(near(kept(-300, 200, '', () => WALLS), -300, 200)).toEqual(near(WALLS, -300, 200));
    // (looked at every 4 m and at the gate, not every frame)
    expect(kept.runs).toBeLessThan(frames / 20);
    expect(kept.runs).toBeGreaterThan(150 / (2 * KEEP));
  });
});
