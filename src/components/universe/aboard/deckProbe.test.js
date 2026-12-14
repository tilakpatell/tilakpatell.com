import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../lib/rooms/layout';
import { DECK, H, LEVELS, levelOf } from './destroyer';
import { PROBE, createDeckProbe, probeBox, wantsTake } from './deckProbe';

const layout = buildLayout(DECK);

describe('the deck’s reflections', () => {
  it('box each room by its walls, its deck and its roof', () => {
    for (const r of layout.rooms.values()) {
      const b = probeBox(r);
      expect(b.half[0] * 2).toBeCloseTo(r.box.x1 - r.box.x0);
      expect(b.half[2] * 2).toBeCloseTo(r.box.z1 - r.box.z0);
      expect(b.centre[1] - b.half[1]).toBeCloseTo(0);
      expect(b.centre[1] + b.half[1]).toBeCloseTo(H);
      // (the cube is taken inside its box, at head height)
      expect(PROBE.eye).toBeGreaterThan(b.centre[1] - b.half[1]);
      expect(PROBE.eye).toBeLessThan(b.centre[1] + b.half[1]);
    }
    expect(probeBox(null)).toBeNull();
  });

  it('are taken again for another room or a door that has moved, and not while nothing has', () => {
    expect(wantsTake(null, { room: 'mid', doors: 0 })).toBe(true);
    expect(wantsTake({ room: 'mid', doors: 0 }, { room: 'mid', doors: 0 })).toBe(false);
    expect(wantsTake({ room: 'mid', doors: 0 }, { room: 'cross', doors: 0 })).toBe(true);
    expect(wantsTake({ room: 'mid', doors: 0 }, { room: 'mid', doors: 4 })).toBe(true);
  });

  it('are not made with no renderer, nor on the node renderer', () => {
    expect(createDeckProbe({ renderer: null, scene: {}, layout, size: 256 })).toBeNull();
    expect(createDeckProbe({ renderer: { isWebGPURenderer: true }, scene: {}, layout, size: 256 })).toBeNull();
    expect(createDeckProbe({ renderer: {}, scene: null, layout, size: 256 })).toBeNull();
  });

  it('have a cube on every level, the lamps a shadow, smaller where the level is', () => {
    for (const tier of ['low', 'mid', 'high', 'ultra']) {
      const l = levelOf(tier);
      expect(l.cube).toBeGreaterThan(0);
      expect(l.shadow).toBeGreaterThan(0);
      expect(l.spots).toBeGreaterThanOrEqual(1);
    }
    expect(LEVELS.low.cube).toBeLessThan(LEVELS.high.cube);
    expect(LEVELS.low.shadow).toBeLessThan(LEVELS.ultra.shadow);
    expect(levelOf('nonsense')).toBe(LEVELS.high);
  });
});
