import { describe, expect, it } from 'vitest';
import { dockStep, docking, onMap, walkable } from './dockStates';

const HOME = { id: 'projects', size: 'middle', type: 'home', home: 'projects' };

describe('a station that lands its ships in its own hangar', () => {
  const station = { ...HOME, hangar: true };
  it('is inside as the ship stops, with no doors shut on it and no lift', () => {
    let s = docking(station, 0);
    s = dockStep(s, { type: 'field', now: 2 });
    s = dockStep(s, { type: 'ready', now: 2.5 });
    s = dockStep(s, { type: 'arrived', now: 6 });
    expect(s.phase).toBe('inside');
    expect(s.since).toBe(6);
    expect(walkable(s)).toBe(true);
    expect(onMap(s)).toBe(false);
  });
  it('launches as you board, and is flying again once clear', () => {
    let s = dockStep(dockStep(docking(station, 0), { type: 'field', now: 1 }), { type: 'arrived', now: 4 });
    for (const type of ['board', 'leave']) {
      const out = dockStep(s, { type, now: 30 });
      expect(out.phase).toBe('launch');
      expect(out.since).toBe(30);
      expect(dockStep(out, { type: 'clear', now: 33 })).toBeNull();
    }
    // (its page from inside, as any home station's)
    expect(dockStep(s, { type: 'page', now: 9 }).phase).toBe('page');
  });
  it('leaves every other home station its doors and its lift', () => {
    const s = dockStep(dockStep(docking(HOME, 0), { type: 'field', now: 1 }), { type: 'arrived', now: 4 });
    expect(s.phase).toBe('seal');
  });
});
