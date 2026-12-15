import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../lib/rooms/layout';
import { DECK, HANGAR_DOOR, LIFT_DOOR, SOLIDS } from './destroyer';
import { createDeckWalk, deckExit } from './deckWalk';

describe('the first-person command deck', () => {
  it('offers the right lift at either end, only while facing the door', () => {
    expect(deckExit(LIFT_DOOR, Math.PI)).toBe('corridor');
    expect(deckExit(LIFT_DOOR, 0)).toBeNull();
    expect(deckExit(HANGAR_DOOR, 0)).toBe('hangar');
    expect(deckExit(HANGAR_DOOR, Math.PI)).toBeNull();
    expect(deckExit(DECK.starts.imperial, Math.PI)).toBeNull();
  });

  it('can guide the visitor from the lift through the correct doorway to every room', () => {
    const walk = createDeckWalk(buildLayout(DECK), SOLIDS);
    expect(walk.destinations).toHaveLength(8);
    for (const { id } of walk.destinations) {
      const path = walk.guide(id);
      expect(path.at(-1).room).toBe(id);
      expect(path[0].room).toBe('lift');
      expect(path.some((p) => p.door?.endsWith('-' + id))).toBe(true);
    }
    expect(walk.guide('unknown')).toEqual([]);
  });

  it('walks from one lift to the other and back through real sliding doors', () => {
    const walk = createDeckWalk(buildLayout(DECK), SOLIDS);
    const go = (z) => {
      for (let i = 0; i < 100; i++) walk.step({ x: 0, z }, true, 0.05);
    };
    expect(walk.body.room).toBe('lift');
    go(-1);
    expect(walk.body.room).toBe('spur');
    expect(deckExit(walk.body, 0)).toBe('hangar');
    go(1);
    expect(deckExit(walk.body, Math.PI)).toBe('corridor');
    expect(walk.body.falls).toBe(0);
    expect(walk.settled()).toBe(true);
  });
});
