import { describe, expect, it } from 'vitest';
import { LAYERS } from './layers';
import { WILDS, ringOf, wildGround, wildsOf } from './wilds';

describe('wildsOf', () => {
  it('reads the kind of far land off what a world’s ground is made of', () => {
    expect(wildsOf({ water: 'swamp' })).toBe('mire');
    expect(wildsOf({ water: 'lava', biome: 'dry' })).toBe('calderas');
    expect(wildsOf({ biome: 'ash' })).toBe('calderas');
    expect(wildsOf({ water: 'sea', biome: 'tropical' })).toBe('isles');
    expect(wildsOf({ biome: 'dry', layers: [{ type: 'mesas' }] })).toBe('canyons');
    expect(wildsOf({ biome: 'tundra' })).toBe('glacier');
    expect(wildsOf({ detail: 'sand' })).toBe('dunesea');
    expect(wildsOf({ biome: 'jungle' })).toBe('karst');
    expect(wildsOf({ biome: 'conifer' })).toBe('highland');
    expect(wildsOf({ biome: 'plains' })).toBe('prairie');
    expect(wildsOf()).toBe('highland');
  });
});

describe('WILDS', () => {
  it('builds every kind from layers the land knows', () => {
    for (const [kind, wild] of Object.entries(WILDS)) {
      const layers = wild.layers(0.4);
      expect(layers.length, kind).toBeGreaterThan(1);
      for (const l of layers) {
        expect(LAYERS[l.type], `${kind}: ${l.type}`).toBeTypeOf('function');
        expect(Number.isFinite(LAYERS[l.type](5120.5, -3077.25, l, 3)), `${kind}: ${l.type}`).toBe(true);
      }
    }
  });

  it('keeps a mound inside its square', () => {
    for (const wild of Object.values(WILDS)) for (const l of wild.layers(0)) if (l.type === 'mounds') expect(l.r[1] * 2).toBeLessThanOrEqual(l.cell);
  });
});

describe('wildGround', () => {
  const ground = { seed: 4, wind: 0.6, layers: [{ type: 'swell', scale: 600, height: 8 }, { type: 'mountains', from: 700, to: 3000, height: 360, scale: 1100, ranges: 4200 }] };

  it('finds the ring, or stands one in past the reach', () => {
    expect(ringOf(ground)).toEqual({ from: 700, to: 3000 });
    expect(ringOf({ layers: [] }, 590)).toEqual({ from: 650, to: 2650 });
  });

  it('opens the ring into the kind’s ranges and lays its layers past the ring’s foot', () => {
    const wild = wildGround(ground, 'dunesea');
    expect(wild.layers[0]).toBe(ground.layers[0]);
    expect(wild.layers[1]).toEqual({ ...ground.layers[1], ranges: 6400, lowland: 0.2, open: 700 + 2300 * 0.3 });
    const far = wild.layers.slice(2);
    expect(far.map((l) => l.type)).toEqual(['beyond', 'beyond', 'beyond']);
    expect(far.every((l) => l.from === 800 && l.to === 1900)).toBe(true);
    // (the dunes along the world's own wind)
    expect(far[0].of).toMatchObject({ type: 'dunes', wind: 0.6 });
    expect(ground.layers).toHaveLength(2);
  });

  it('leaves a ring alone where the kind has no ranges, and the ground where the kind is unknown', () => {
    expect(wildGround(ground, 'mire').layers[1]).toBe(ground.layers[1]);
    expect(wildGround(ground, 'nowhere')).toBe(ground);
  });
});
