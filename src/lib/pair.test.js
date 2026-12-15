import { describe, expect, it } from 'vitest';
import { PAIR, behindOf, clearOfDoors, coverSpot, followPace, pairMode, steerTurn, swapBlend } from './pair';

describe('what the one you are not playing does', () => {
  it('goes back aboard when you do, whatever else is going on', () => {
    expect(pairMode({ lead: 'board', threat: 5, gap: 20 })).toBe('board');
    expect(pairMode({ lead: 'in' })).toBe('board');
  });
  it('fights a foe near enough with his own weapon, while he is with you', () => {
    expect(pairMode({ threat: 10, gap: 1 })).toBe('fight');
    expect(pairMode({ threat: PAIR.fight + 1, gap: 1 })).toBe('hold');
  });
  it('takes cover when hurt, shot at or unarmed with a foe near, and only where cover is close', () => {
    expect(pairMode({ threat: 10, health: 0.3, cover: 4 })).toBe('cover');
    expect(pairMode({ threat: 10, hitAgo: 1, cover: 4 })).toBe('cover');
    expect(pairMode({ threat: 10, armed: false, cover: 4 })).toBe('cover');
    expect(pairMode({ threat: 10, health: 0.3, cover: PAIR.cover.seek + 1 })).toBe('fight');
    expect(pairMode({ threat: 10, health: 0.3, cover: null })).toBe('fight');
  });
  it('keeps up first: too far behind, he comes after you rather than fight or hide', () => {
    expect(pairMode({ threat: 10, gap: PAIR.far + 1 })).toBe('follow');
    expect(pairMode({ threat: 10, health: 0.2, cover: 3, gap: PAIR.far * 2 + 1 })).toBe('follow');
  });
  it('follows once you are a stride ahead, and stands where he is near enough', () => {
    expect(pairMode({ gap: PAIR.start + 0.1 })).toBe('follow');
    expect(pairMode({ gap: PAIR.start - 0.1 })).toBe('hold');
  });
});

describe('his pace', () => {
  it('sets off past start, arrives under stop and does not shuffle between', () => {
    let p = followPace(PAIR.start - 0.1);
    expect(p.move).toBe(0);
    p = followPace(PAIR.start + 0.1, p.st);
    expect(p.move).toBeGreaterThan(0);
    p = followPace(1, p.st);
    expect(p.move).toBeGreaterThan(0);
    p = followPace(PAIR.stop - 0.1, p.st);
    expect(p.move).toBe(0);
    p = followPace(1, p.st);
    expect(p.move).toBe(0);
  });
  it('runs to keep up when far behind', () => {
    expect(followPace(PAIR.far + 1).run).toBe(true);
    expect(followPace(PAIR.far - 1).run).toBe(false);
  });
});

describe('cover', () => {
  it('is the far side of the nearest thing from the foe', () => {
    const s = coverSpot([{ x: 5, z: 0, r: 1 }, { x: -9, z: 0, r: 1 }], { x: 0, z: 0 }, { x: 20, z: 0 });
    expect(s.x).toBeCloseTo(5 - 1 - PAIR.cover.gap, 9);
    expect(s.z).toBeCloseTo(0, 9);
  });
  it('is nothing where nothing stands near enough', () => {
    expect(coverSpot([{ x: 50, z: 0, r: 1 }], { x: 0, z: 0 }, { x: 60, z: 10 })).toBeNull();
    expect(coverSpot([], { x: 0, z: 0 }, { x: 1, z: 1 })).toBeNull();
  });
});

describe('doorways', () => {
  it('are kept clear: the first spot out of every door’s way', () => {
    const door = { x: 0, z: 0, r: 0.5 };
    expect(clearOfDoors([{ x: 0.5, z: 0 }, { x: 3, z: 0 }], [door])).toEqual({ x: 3, z: 0 });
    expect(clearOfDoors([{ x: 0.5, z: 0 }], [door])).toEqual({ x: 0.5, z: 0 });
    expect(clearOfDoors([{ x: 1, z: 1 }], [])).toEqual({ x: 1, z: 1 });
  });
});

describe('the swap’s camera', () => {
  it('goes across quickly, eased at both ends', () => {
    expect(swapBlend(0)).toBe(0);
    expect(swapBlend(PAIR.swap)).toBe(1);
    expect(swapBlend(PAIR.swap / 2)).toBeCloseTo(0.5, 9);
    expect(swapBlend(PAIR.swap * 0.1)).toBeLessThan(0.1);
  });
});

describe('his spot and his turn, on the flight’s chart', () => {
  it('stands behind you and to the side asked', () => {
    const s = behindOf({ x: 0, z: 0 }, 0, -1); // (facing north, −z)
    expect(s.z).toBeCloseTo(PAIR.behind, 9);
    expect(s.x).toBeCloseTo(-PAIR.beside, 9);
    expect(behindOf({ x: 0, z: 0 }, 0, 1).x).toBeCloseTo(PAIR.beside, 9);
  });
  it('turns right for a spot to the right, left for one to the left, and not at all for one ahead', () => {
    expect(steerTurn(0, 5, 0)).toBeGreaterThan(0);
    expect(steerTurn(0, -5, 0)).toBeLessThan(0);
    expect(steerTurn(0, 0, -5)).toBeCloseTo(0, 9);
    expect(steerTurn(0, 0, 0)).toBe(0);
    expect(Math.abs(steerTurn(0, 0, 5))).toBe(1); // (right behind: round as hard as it goes)
  });
});
