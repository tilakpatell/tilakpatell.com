import { SITES } from './layout';
import { VILLAGE } from '../../rules/hogsmeade';
import { describe, expect, it } from 'vitest';
import { REACH, nearRoad, roadDoor, farVillage } from './road';
import { placeById } from '../../rules/places';

describe('the road to Hogsmeade', () => {
  it('is a door on the grounds with the walk’s prompt, key first, onto the village’s set', () => {
    const d = roadDoor();
    expect(`${d.key} ${d.verb} · ${d.label}`).toBe('E Walk · The road to Hogsmeade');
    expect(d.room).toBe('hogsmeade');
    expect(d.at).toEqual(placeById('road').at);
  });

  it('is found by standing at the post, not from across the glen', () => {
    const [x, z] = roadDoor().at;
    expect(nearRoad(x + 1, z - 1)).toBe(true);
    expect(nearRoad(x + REACH + 0.5, z)).toBe(false);
    expect(nearRoad(0, 0)).toBe(false);
  });
});

describe('the village from far off', () => {
  const parts = farVillage((x, z) => 2 + x * 0 + z * 0);
  it('stands every house: a ground floor, an upper floor and a roof each, and chimneys', () => {
    expect(parts.filter((b) => b.roof)).toHaveLength(SITES.length);
    expect(parts.filter((b) => b.part === 'plaster')).toHaveLength(SITES.length);
    expect(parts.length).toBeGreaterThan(SITES.length * 3);
  });
  it('puts them on the land, round the street’s middle', () => {
    for (const b of parts) {
      expect(b.at[1]).toBeGreaterThanOrEqual(2);
      expect(Math.hypot(b.at[0] - VILLAGE.at[0], b.at[2] - VILLAGE.at[1])).toBeLessThan(160);
      expect(b.h).toBeGreaterThan(0);
    }
  });
});
