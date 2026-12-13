import { describe, expect, it } from 'vitest';
import { PITS, SEEDS, legal, ownerOf, pick, play, start, winner } from './guntalu';

const total = (s) => s.pits.reduce((a, b) => a + b, 0) + s.store[0] + s.store[1];

describe('vamana guntalu', () => {
  it('starts with five seeds in each of fourteen pits, yours to play', () => {
    const s = start();
    expect(s.pits).toHaveLength(PITS);
    expect(total(s)).toBe(PITS * SEEDS);
    expect(legal(s)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('lifts only your own pits, and never an empty one', () => {
    const s = start();
    expect(play(s, 9)).toBeNull();
    expect(play({ ...s, pits: s.pits.map((n, i) => (i === 2 ? 0 : n)) }, 2)).toBeNull();
    expect(play({ ...s, over: true }, 0)).toBeNull();
  });

  it('sows one to a pit and takes a pit that comes to four', () => {
    // (three seeds from pit 0: pits 1 and 2 go to four and are taken by their row; pit 3 takes the last)
    const s = { pits: [3, 3, 3, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0], store: [0, 0], turn: 0, over: false };
    const { state, steps } = play(s, 0);
    expect(steps.filter((x) => x.kind === 'pasu').map((x) => x.pit)).toEqual([1, 2]);
    expect(state.store[0]).toBeGreaterThanOrEqual(8);
    expect(total(state)).toBe(total(s));
  });

  it('takes the pit beyond an empty one, and the turn passes', () => {
    // (one seed from pit 0 lands in pit 1; pit 2 is empty, so pit 3's two are taken)
    const s = { pits: [1, 0, 0, 2, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0], store: [0, 0], turn: 0, over: false };
    const { state, steps } = play(s, 0);
    expect(steps.at(-1)).toMatchObject({ kind: 'take', pit: 3, n: 2 });
    expect(state.store).toEqual([2, 0]);
    expect(state.turn).toBe(1);
    expect(state.over).toBe(false);
  });

  it('ends when whoever is to play has nothing to lift, the board swept to its rows', () => {
    const s = { pits: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], store: [40, 29], turn: 0, over: false };
    const { state } = play(s, 0);
    expect(state.over).toBe(true);
    expect(state.pits.every((n) => n === 0)).toBe(true);
    expect(state.store).toEqual([41, 29]);
    expect(winner(state)).toBe(0);
  });

  it('keeps every seed through a whole game played by the keeper against itself', () => {
    let s = start();
    let turns = 0;
    while (!s.over && turns < 500) {
      const pit = pick(s);
      expect(ownerOf(pit)).toBe(s.turn);
      s = play(s, pit).state;
      expect(total(s)).toBe(PITS * SEEDS);
      turns += 1;
    }
    expect(s.over).toBe(true);
    expect([-1, 0, 1]).toContain(winner(s));
  });

  it('has the keeper take a capture when one is on offer', () => {
    // (theirs to play: pit 7's one seed lands in 8, 9 is empty, 10 holds six)
    const s = { pits: [2, 0, 0, 0, 0, 0, 1, 1, 0, 0, 6, 0, 0, 2], store: [0, 0], turn: 1, over: false };
    expect(pick(s)).toBe(7);
  });
});
