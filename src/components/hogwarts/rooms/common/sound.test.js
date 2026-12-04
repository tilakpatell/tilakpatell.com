import { describe, expect, it } from 'vitest';
import { SOUNDS, createRoomSound, eventTimes } from './sound';

describe('the common rooms’ sound', () => {
  it('gives each house’s room its own beds and its own sounds over them', () => {
    const kinds = Object.fromEntries(Object.entries(SOUNDS).map(([room, s]) => [room, s.events.map((e) => e.kind).join()]));
    expect(Object.keys(SOUNDS).sort()).toEqual(['gryffindor', 'hufflepuff', 'ravenclaw', 'slytherin']);
    expect(new Set(Object.values(kinds)).size).toBe(4);
    for (const s of Object.values(SOUNDS)) for (const b of s.beds) expect(b.level).toBeLessThan(0.1);
  });

  it('times its sounds the same way from the same seed, never all at once', () => {
    const a = eventTimes('gryffindor', 3, 60);
    expect(eventTimes('gryffindor', 3, 60)).toEqual(a);
    expect(a.length).toBeGreaterThan(30);
    const lake = eventTimes('slytherin', 3, 120);
    expect(lake.filter((e) => e.kind === 'drip').length).toBeGreaterThan(8);
    expect(lake.filter((e) => e.kind === 'creak').length).toBeLessThan(8);
  });

  it('is silent and harmless with no sound to play on', () => {
    const s = createRoomSound(null, 'ravenclaw');
    expect(() => (s.step(0.1), s.dispose())).not.toThrow();
  });
});
