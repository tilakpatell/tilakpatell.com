import { describe, expect, it } from 'vitest';
import { FACING, HOTSPOTS, LINKS, newMorty, nextTarget, targetScore, targets } from './rules';

const spot = (id) => HOTSPOTS.find((h) => h.id === id && h.area === 'school');
// (his facing: forward is (cos face, −sin face), as the walker turns him)
const UP_Z = -Math.PI / 2; // facing +z
const DOWN_Z = Math.PI / 2; // facing −z

describe('what E would use', () => {
  it('in the school, between two seats, is the one he faces', () => {
    const jessica = spot('jessica');
    const brad = spot('brad');
    const mid = { x: jessica.x - 0.6, z: (jessica.z + brad.z) / 2 };
    expect(targets('school', newMorty({ ...mid, face: DOWN_Z }))[0]).toBe('spot:jessica');
    expect(targets('school', newMorty({ ...mid, face: UP_Z }))[0]).toBe('spot:brad');
  });
  it('is the nearer of two straight ahead', () => {
    const jessica = spot('jessica');
    const m = newMorty({ x: jessica.x, z: jessica.z + 0.5, face: DOWN_Z });
    expect(targets('school', m)[0]).toBe('spot:jessica');
  });
  it('lists only what’s in reach, links and things alike, best first', () => {
    const exit = LINKS.find((l) => l.id === 'school-exit');
    const m = newMorty({ x: exit.x, z: exit.z - 0.2, face: UP_Z });
    const list = targets('school', m);
    expect(list[0]).toBe('link:school-exit');
    for (const key of list) {
      const [kind, id] = key.split(':');
      const o = (kind === 'link' ? LINKS : HOTSPOTS).find((x) => x.id === id && x.area === 'school');
      expect(Math.hypot(o.x - m.x, o.z - m.z)).toBeLessThanOrEqual(o.r);
    }
    expect(targets('school', newMorty({ x: 1e4, z: 1e4, face: 0 }))).toEqual([]);
  });
  it('leaves out what’s gone and doors still shut', () => {
    const jessica = spot('jessica');
    const m = newMorty({ x: jessica.x, z: jessica.z, face: DOWN_Z });
    expect(targets('school', m, [], (id) => id === 'jessica')).not.toContain('spot:jessica');
  });
  it('scores by distance as a share of reach, plus what turning to it costs', () => {
    const o = { x: 1, z: 0, r: 2 };
    expect(targetScore(o, { x: 0, z: 0, face: 0 })).toBeCloseTo(0.5, 12);
    expect(targetScore(o, { x: 0, z: 0, face: Math.PI })).toBeCloseTo(0.5 + FACING, 12);
    expect(targetScore({ x: 0, z: 0, r: 1 }, { x: 0, z: 0, face: 1 })).toBe(0);
  });
});

describe('the next one (Q, or right on the pad)', () => {
  it('goes round what’s in reach, and back to the first', () => {
    expect(nextTarget(['a', 'b', 'c'], 'a')).toBe('b');
    expect(nextTarget(['a', 'b', 'c'], 'c')).toBe('a');
    expect(nextTarget(['a', 'b'], 'gone')).toBe('a');
    expect(nextTarget(['a'], 'a')).toBe(null);
    expect(nextTarget([], null)).toBe(null);
  });
});
