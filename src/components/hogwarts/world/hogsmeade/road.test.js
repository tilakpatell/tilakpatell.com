import { describe, expect, it } from 'vitest';
import { REACH, nearRoad, roadDoor } from './road';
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
