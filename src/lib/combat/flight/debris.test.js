import { describe, expect, it } from 'vitest';
import { IMPACT } from './impact.js';
import { DEBRIS, crashTurn, meet, noseOf, pieceCrash, rockCrash, rockMass, speedAfter } from './debris.js';

const pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0 }; // (nose down −z)
const R = 0.15;

describe('rockMass', () => {
  it('is a fighter of its size, cubed, never under the least, nothing for no rock', () => {
    expect(rockMass(DEBRIS.fighter / 2)).toBeCloseTo(DEBRIS.mass * DEBRIS.rock, 9);
    expect(rockMass(DEBRIS.fighter)).toBeCloseTo(DEBRIS.mass * DEBRIS.rock * 8, 9);
    expect(rockMass(1e-4)).toBeCloseTo(DEBRIS.mass * DEBRIS.rock * DEBRIS.least, 9);
    expect(rockMass(0)).toBe(0);
    expect(rockMass(NaN)).toBe(0);
  });
});

describe('a rock through the crash rule', () => {
  it('a rock met square at the pulse drive is a square hit that throws you back and costs', () => {
    const rock = { at: [0, 0, -1], r: 0.3 };
    const hit = rockCrash(pose, [0, 0, -300], rock, [0, 0, -0.6], R);
    expect(hit.kind).toBe('square');
    expect(hit.vel[2]).toBeGreaterThan(0); // (heavier than you: thrown back)
    expect(hit.damage).toBeGreaterThan(0);
    expect(hit.damage).toBeLessThanOrEqual(IMPACT.most);
  });
  it('a bigger rock costs more than a pebble at the same speed', () => {
    const at = (r) => rockCrash(pose, [0, 0, -20], { at: [0, 0, -1], r }, [0, 0, -1 + r + R], R).damage;
    expect(at(0.6)).toBeGreaterThan(at(0.05));
  });
  it('a rock met aslant of the nose is a scrape that turns the ship and costs less', () => {
    const square = rockCrash(pose, [0, 0, -20], { at: [0, 0, -1], r: 0.3 }, [0, 0, -0.55], R);
    const scrape = rockCrash(pose, [0, 0, -20], { at: [0.4, 0, -1], r: 0.3 }, [0.02, 0, -0.98], R);
    expect(scrape.kind).toBe('scrape');
    expect(scrape.damage).toBeLessThan(square.damage);
    expect(Math.abs(scrape.yaw)).toBeGreaterThan(0);
    expect(Math.abs(scrape.yaw)).toBeLessThanOrEqual(IMPACT.spinMost + 1e-9);
  });
  it('a rock behind you as you fly away from it is nothing', () => {
    const hit = rockCrash(pose, [0, 0, -20], { at: [0, 0, 1], r: 0.3 }, [0, 0, 0.5], R);
    expect(hit.kind).toBe('none');
    expect(hit.damage).toBe(0);
    expect(hit.vel).toEqual([0, 0, -20]);
  });
});

describe('a wreck through the crash rule', () => {
  const piece = { pos: [0, 0, -1], vel: [0, 0, 0], mass: 4 };
  it('a light piece met head on keeps most of your way and is thrown on ahead of you', () => {
    const hit = pieceCrash(pose, [0, 0, -20], piece, [0, 0, -0.8], R);
    expect(hit.kind).toBe('square');
    expect(hit.vel[2]).toBeLessThan(-10);
    expect(hit.them[2]).toBeLessThan(-20);
  });
  it('keeps momentum: what you lose the piece takes', () => {
    const vel = [3, 1, -20];
    const hit = pieceCrash(pose, vel, { ...piece, vel: [1, 0, 2] }, [0.1, 0, -0.8], R);
    for (let k = 0; k < 3; k += 1) {
      const before = DEBRIS.mass * vel[k] + piece.mass * [1, 0, 2][k];
      const after = DEBRIS.mass * hit.vel[k] + piece.mass * hit.them[k];
      expect(after).toBeCloseTo(before, 9);
    }
  });
  it('a piece coming at you hurts more than one you overtake', () => {
    const coming = pieceCrash(pose, [0, 0, -20], { ...piece, vel: [0, 0, 15] }, [0, 0, -0.8], R);
    const overtaken = pieceCrash(pose, [0, 0, -20], { ...piece, vel: [0, 0, -15] }, [0, 0, -0.8], R);
    expect(coming.damage).toBeGreaterThan(overtaken.damage);
  });
  it('a body with no mass is nothing to hit', () => {
    expect(meet(pose, [0, 0, -20], { at: [0, 0, -1], mass: 0 }, [0, 0, -0.8], R)).toBeNull();
  });
});

describe('the turn and the speed after', () => {
  it('a blow on the nose from the right throws the nose left', () => {
    // (a body ahead and to the right: the way from it toward you is back and left, and so is the push; it lands on
    // the nose's right, and the nose swings left, a turn about +y)
    const n = [-Math.SQRT1_2, 0, Math.SQRT1_2];
    const t = crashTurn(pose, n, [n[0] * 50, 0, n[2] * 50], R);
    expect(t.yaw).toBeGreaterThan(0);
    expect(crashTurn(pose, [1, 0, 0], [50, 0, 0], R).yaw).toBeCloseTo(0, 9); // (square on its middle: no turn)
  });
  it('the nose is down −z at heading 0 and up at a climb', () => {
    expect(noseOf(pose)).toEqual([-0, 0, -1]);
    expect(noseOf({ heading: 0, pitch: Math.PI / 2 })[1]).toBeCloseTo(1, 9);
  });
  it('the speed after is what lies along the nose, at least the least, no more than before, its sign kept', () => {
    expect(speedAfter(pose, 300, [0, 0, -90], 12)).toBe(90);
    expect(speedAfter(pose, 300, [0, 0, 40], 12)).toBe(40);
    expect(speedAfter(pose, 300, [5, 0, 0], 12)).toBe(12);
    expect(speedAfter(pose, 20, [0, 0, -90], 12)).toBe(20);
    expect(speedAfter(pose, -20, [0, 0, 1], 12)).toBe(-12);
  });
});
