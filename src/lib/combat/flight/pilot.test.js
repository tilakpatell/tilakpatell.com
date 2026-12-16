import { describe, expect, it } from 'vitest';
import { EARNED, FACED, REAR, ROUNDS, beforeRun, earnedHit, faced, onRun } from './pilot';

const always = () => 0;
const never = () => 0.999999;
const ace = { behind: 1, cross: 1 };
const rookie = { behind: 0, cross: 0 };

describe('before a run (beforeRun)', () => {
  const ahead = { front: 0.9, gap: 14, onNose: 1, rounds: 0, own: false, covered: true };
  it('comes straight in when it is already behind your beam', () => {
    expect(beforeRun({ ...ahead, front: REAR - 0.01 }, ace, always)).toBe('run');
    expect(beforeRun({ ...ahead, front: -1 }, ace, always)).toBe('run');
  });
  it('goes round behind you first when it knows to, from anywhere in front of your beam', () => {
    expect(beforeRun(ahead, ace, never)).toBe('flank');
    expect(beforeRun({ ...ahead, front: REAR + 0.01 }, ace, never)).toBe('flank');
  });
  it('a rookie, a pack with no skill and a kind with a way of its own joust as they always did', () => {
    expect(beforeRun(ahead, rookie, always)).toBe('run');
    expect(beforeRun(ahead, null, always)).toBe('run');
    expect(beforeRun(ahead, {}, always)).toBe('run');
    expect(beforeRun({ ...ahead, own: true }, ace, always)).toBe('run');
  });
  it('comes in when it is alone: nobody else of its pack is on a run at you', () => {
    expect(beforeRun({ ...ahead, covered: false }, ace, never)).toBe('run');
  });
  it('gives up going round after ROUNDS tries, so nobody circles for ever', () => {
    expect(beforeRun({ ...ahead, rounds: ROUNDS - 1 }, ace, always)).toBe('flank');
    expect(beforeRun({ ...ahead, rounds: ROUNDS }, ace, always)).toBe('run');
  });
  it('thinks of it as often as its skill says', () => {
    const half = { behind: 0.5, cross: 0 };
    expect(beforeRun(ahead, half, () => 0.49)).toBe('flank');
    expect(beforeRun(ahead, half, () => 0.51)).toBe('run');
    let n = 0;
    let seed = 7;
    const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 4000; i++) if (beforeRun(ahead, { behind: 0.6 }, rand) === 'flank') n++;
    expect(n / 4000).toBeGreaterThan(0.56);
    expect(n / 4000).toBeLessThan(0.64);
  });
});

describe('on a run, when you turn onto it (faced, onRun)', () => {
  const onIt = { front: 0.9, gap: 12, onNose: 0.95, rounds: 0, own: false };
  it('is faced only inside the range, with it in front of you and its nose on you', () => {
    expect(faced(onIt)).toBe(true);
    expect(faced({ ...onIt, gap: FACED.range + 1 })).toBe(false);
    expect(faced({ ...onIt, front: FACED.front - 0.01 })).toBe(false);
    expect(faced({ ...onIt, onNose: FACED.onNose - 0.01 })).toBe(false);
  });
  it('breaks across your nose when it knows to, and holds its line when it does not', () => {
    expect(onRun(onIt, ace, never)).toBe('cross');
    expect(onRun(onIt, rookie, always)).toBeNull();
    expect(onRun(onIt, null, always)).toBeNull();
    expect(onRun({ ...onIt, own: true }, ace, always)).toBeNull();
  });
  it('holds its line while you are not on it, whatever it knows', () => {
    expect(onRun({ ...onIt, front: -0.5 }, ace, always)).toBeNull();
    expect(onRun({ ...onIt, gap: 40 }, ace, always)).toBeNull();
  });
  it('a skill out of bounds is held to 0 and 1', () => {
    expect(onRun(onIt, { cross: 7 }, never)).toBe('cross');
    expect(onRun(onIt, { cross: -1 }, always)).toBeNull();
    expect(onRun(onIt, { cross: NaN }, always)).toBeNull();
  });
});

describe('a pilot left on your tail (earnedHit)', () => {
  it('earns nothing until it has sat there a moment, then every EARNED.every-th shot', () => {
    expect(earnedHit(EARNED.after - 0.01, EARNED.every)).toBe(false);
    expect(earnedHit(EARNED.after, EARNED.every)).toBe(true);
    expect(earnedHit(5, EARNED.every + 1)).toBe(EARNED.every === 1);
    expect(earnedHit(5, EARNED.every * 3)).toBe(true);
  });
  it('earns nothing off your tail (no seconds held, no shots from there)', () => {
    expect(earnedHit(0, 4)).toBe(false);
    expect(earnedHit(5, 0)).toBe(false);
  });
});
