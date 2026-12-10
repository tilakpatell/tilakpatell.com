import { describe, it, expect } from 'vitest';
import { SCENE, pathOf, sceneAt } from './clock.js';

const clips = {
  first: { id: 'first', seconds: 3 },
  towers: { id: 'towers', seconds: 3 },
  water: { id: 'water', seconds: 3 },
  hold: { id: 'hold', seconds: 4 },
  lawn: { id: 'lawn', seconds: 3.5 },
  lawnAgain: { id: 'lawnAgain', seconds: 3.5 },
};
const script = {
  world: 'hogwarts',
  ways: {
    dive: {
      first: 'first',
      choice: {
        at: 1,
        window: 1.5,
        options: [
          { id: 'towers', clip: 'towers', key: 'ArrowLeft', pad: 14, words: 'The towers' },
          { id: 'water', clip: 'water', key: 'ArrowRight', pad: 15, words: 'The water' },
        ],
        fallback: 'towers',
      },
      hold: 'hold',
      outros: { first: 'lawn', later: 'lawnAgain' },
    },
  },
  clips,
};
const path = pathOf(script, 'dive', { firstVisit: true });
const at = (ms, over = {}) =>
  sceneAt({ path, clips, ms, chosen: 'water', chosenAt: 1500, readyAt: 0, failedAt: null, skipAt: null, ...over });

describe('pathOf', () => {
  it('picks the outro by visit and refuses an unknown way', () => {
    expect(path).toMatchObject({ first: 'first', hold: 'hold', outro: 'lawn' });
    expect(pathOf(script, 'dive', { firstVisit: false }).outro).toBe('lawnAgain');
    expect(pathOf(script, 'crash', { firstVisit: true })).toBeNull();
  });
});

describe('sceneAt', () => {
  it('plays the whole path when the world is ready at once', () => {
    expect(at(1000)).toMatchObject({ clip: 'first', t: 1, beat: 'choice', act: 2, done: false });
    expect(at(500).beat).toBe('first');
    expect(at(2500).beat).toBe('first');
    expect(at(4000)).toMatchObject({ clip: 'water', t: 1, beat: 'branch', holding: false });
    expect(at(6000)).toMatchObject({ clip: 'lawn', t: 0, beat: 'outro' });
    expect(at(9100)).toMatchObject({ clip: 'lawn', dissolve: 0, act: 2 });
    expect(at(9200)).toMatchObject({ dissolve: 0.25, act: 3 });
    expect(at(9500)).toMatchObject({ done: true, dissolve: 1, act: 3 });
  });

  it('takes the fallback when nobody chooses', () => {
    expect(at(4000, { chosen: null })).toMatchObject({ clip: 'towers', t: 1, beat: 'branch' });
  });

  it('holds only while the world isn’t ready', () => {
    const r = { readyAt: 7000 };
    expect(at(6500, r)).toMatchObject({ clip: 'hold', t: 0.5, beat: 'hold', holding: true });
    expect(at(9999, r)).toMatchObject({ clip: 'hold', holding: true });
    expect(at(10000, r)).toMatchObject({ clip: 'lawn', t: 0, beat: 'outro', holding: false });
  });

  it('does not enter the hold when the world is ready by the branch’s end', () => {
    expect(at(6000, { readyAt: 6000 })).toMatchObject({ clip: 'lawn', t: 0 });
  });

  it('holds no longer than SCENE.most', () => {
    const r = { readyAt: null };
    expect(at(29999, r)).toMatchObject({ clip: 'hold', holding: true });
    expect(at(SCENE.most, r)).toMatchObject({ clip: 'lawn', t: 0, beat: 'outro' });
    expect(at(SCENE.most + 3500, r)).toMatchObject({ done: true, dissolve: 1 });
  });

  it('skip, once ready, goes to the outro’s last half second', () => {
    const r = { readyAt: 7000, skipAt: 8000 };
    expect(at(7999, r).beat).toBe('hold');
    expect(at(8000, r)).toMatchObject({ clip: 'lawn', t: 3, beat: 'outro' });
    expect(at(8400, r)).toMatchObject({ dissolve: 0.75, act: 3 });
    expect(at(8500, r)).toMatchObject({ done: true });
  });

  it('a skip pressed in the first clip plays the outro’s last half second from then', () => {
    const r = { readyAt: 0, skipAt: 1500 };
    expect(at(1499, r).clip).toBe('first');
    expect(at(1500, r)).toMatchObject({ clip: 'lawn', t: 3, beat: 'outro', dissolve: 0 });
    expect(at(1900, r)).toMatchObject({ dissolve: 0.75, act: 3, done: false });
    expect(at(2000, r)).toMatchObject({ done: true, dissolve: 1 });
  });

  it('a skip pressed in the branch does the same', () => {
    const r = { readyAt: 0, skipAt: 4000 };
    expect(at(4000, r)).toMatchObject({ clip: 'lawn', t: 3, beat: 'outro' });
    expect(at(4500, r).done).toBe(true);
  });

  it('a skip never moves the outro back', () => {
    expect(at(9200, { readyAt: 0, skipAt: 9200 })).toMatchObject({ clip: 'lawn', t: 3.2 });
  });

  it('counts a choice made inside its window', () => {
    expect(at(4000, { chosen: 'water', chosenAt: 1500 }).clip).toBe('water');
    expect(at(4000, { chosen: 'water', chosenAt: 2400 }).clip).toBe('water');
  });

  it('ignores a choice made after the lead-in ended', () => {
    expect(at(4000, { chosen: 'water', chosenAt: 3200 }).clip).toBe('towers');
  });

  it('ignores a choice made before the window opens', () => {
    expect(at(4000, { chosen: 'water', chosenAt: 500 }).clip).toBe('towers');
  });

  it('ignores a choice with no time', () => {
    expect(at(4000, { chosen: 'water', chosenAt: null }).clip).toBe('towers');
  });

  it('skip before ready does nothing', () => {
    const r = { readyAt: 7000, skipAt: 5000 };
    expect(at(5000, r)).toMatchObject({ clip: 'water', beat: 'branch' });
    expect(at(6500, r).beat).toBe('hold');
    expect(at(10000, r)).toMatchObject({ clip: 'lawn', t: 0 });
  });

  it('a world that fails ends it at once', () => {
    expect(at(1999, { failedAt: 2000 }).done).toBe(false);
    expect(at(2000, { failedAt: 2000 })).toMatchObject({ done: true, dissolve: 1, act: 3 });
  });
});
