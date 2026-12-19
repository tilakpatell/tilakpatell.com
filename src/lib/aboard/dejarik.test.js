import { describe, expect, it } from 'vitest';
import { CELLS, CREATURES, PLIES, RING, cellOf, crewMove, legalMoves, movesOf, neighbours, newGame, play, reset, ringOf, sectorOf, steps } from './dejarik';

// a game set out by hand: [id, side, kind, cell]
const setOut = (rows, turn = 'you') => ({ ...newGame(3), turn, pieces: rows.map(([id, side, kind, at]) => ({ id, side, kind, at })) });

describe('the board', () => {
  it('is the table’s: a middle and two rings of twelve', () => {
    expect(CELLS).toBe(25);
    expect(cellOf(0, 5)).toBe(0);
    expect(cellOf(1, 0)).toBe(1);
    expect(cellOf(2, 11)).toBe(24);
    expect(cellOf(1, -1)).toBe(cellOf(1, RING - 1));
    for (let id = 1; id < CELLS; id++) expect(cellOf(ringOf(id), sectorOf(id))).toBe(id);
  });

  it('steps round each ring, across the rings and in to the middle, both ways', () => {
    expect(neighbours(0)).toHaveLength(12);
    expect(neighbours(cellOf(1, 0)).sort((a, b) => a - b)).toEqual([0, cellOf(1, 1), cellOf(1, 11), cellOf(2, 0)].sort((a, b) => a - b));
    expect(neighbours(cellOf(2, 3))).not.toContain(0);
    for (let a = 0; a < CELLS; a++) for (const b of neighbours(a)) expect(neighbours(b)).toContain(a);
    expect(steps(cellOf(2, 0), cellOf(2, 6))).toBe(4); // (in, across the middle, out)
  });
});

describe('a game', () => {
  it('opens with four a side, you to move, nothing over', () => {
    const g = newGame(7);
    expect(g.pieces.filter((p) => p.side === 'you')).toHaveLength(4);
    expect(g.pieces.filter((p) => p.side === 'them')).toHaveLength(4);
    expect(g.turn).toBe('you');
    expect(g.over).toBeNull();
    expect(new Set(g.pieces.map((p) => p.at)).size).toBe(8);
    expect(legalMoves(g).length).toBeGreaterThan(0);
  });

  it('moves through empty cells only, as far as the creature goes', () => {
    const g = setOut([['a', 'you', 'ghhhk', cellOf(2, 0)], ['b', 'you', 'savrip', cellOf(2, 1)], ['z', 'them', 'molator', cellOf(2, 6)]]);
    const to = movesOf(g, 'a').map((m) => m.to);
    expect(to).not.toContain(cellOf(2, 1)); // (its own blocks)
    expect(to).not.toContain(cellOf(2, 2)); // (and what is behind it, by the ring)
    expect(to).toContain(cellOf(2, 2 - 3 + RING)); // (three steps the other way)
    expect(to).toContain(0); // (in to the middle: two steps)
    for (const m of movesOf(g, 'b')) expect(steps(cellOf(2, 1), m.to)).toBe(1);
  });

  it('takes what it beats and not what beats it', () => {
    const g = setOut([['a', 'you', 'houjix', cellOf(2, 0)], ['w', 'you', 'ghhhk', cellOf(1, 5)], ['x', 'them', 'klorslug', cellOf(2, 1)], ['y', 'them', 'molator', cellOf(1, 0)]]);
    const m = movesOf(g, 'a');
    expect(m.find((v) => v.to === cellOf(2, 1))?.take).toBe('x'); // (its attack 4, the slug's defence 4)
    expect(m.find((v) => v.to === cellOf(1, 0))).toBeUndefined(); // (4 against the molator's 6)
    const r = play(g, 'a', cellOf(2, 1));
    expect(r.events).toEqual(['move', 'take']);
    expect(r.state.pieces.find((p) => p.id === 'x')).toBeUndefined();
    expect(r.state.turn).toBe('them');
    expect(r.state.last).toEqual({ piece: 'a', from: cellOf(2, 0), to: cellOf(2, 1), take: 'x' });
  });

  it('refuses a move out of turn, off the creature’s reach, or after the end', () => {
    const g = newGame(1);
    const theirs = g.pieces.find((p) => p.side === 'them');
    expect(play(g, theirs.id, neighbours(theirs.at)[0])).toBeNull();
    const mine = g.pieces.find((p) => p.kind === 'savrip');
    expect(play(g, mine.id, cellOf(2, 6))).toBeNull();
    expect(play({ ...g, over: 'you' }, mine.id, movesOf(g, mine.id)[0].to)).toBeNull();
  });

  it('is won by taking the last of theirs, and lost by having none to move', () => {
    const won = play(setOut([['a', 'you', 'monnok', cellOf(2, 0)], ['x', 'them', 'strider', cellOf(2, 1)]]), 'a', cellOf(2, 1));
    expect(won.state.over).toBe('you');
    expect(won.events).toContain('won');
    // (their savrip-alike takes your last)
    const lost = play(setOut([['x', 'them', 'molator', cellOf(1, 3)], ['a', 'you', 'houjix', cellOf(1, 4)]], 'them'), 'x', cellOf(1, 4));
    expect(lost.state.over).toBe('them');
    expect(lost.events).toContain('lost');
  });

  it('is even after PLIES moves with no end', () => {
    const g = { ...newGame(1), plies: PLIES - 1 };
    const m = legalMoves(g)[0];
    const r = play(g, m.piece, m.to);
    expect(r.state.over).toBe('even');
    expect(r.events).toContain('even');
  });

  it('starts again on the next seed', () => {
    const g = reset({ ...newGame(4), over: 'you', plies: 9 });
    expect(g.seed).toBe(5);
    expect(g.over).toBeNull();
    expect(g.plies).toBe(0);
  });
});

describe('the crew’s move', () => {
  it('takes the best thing it can', () => {
    const g = setOut([['x', 'them', 'ngok', cellOf(2, 0)], ['a', 'you', 'houjix', cellOf(2, 1)], ['b', 'you', 'monnok', cellOf(2, 11)], ['c', 'you', 'ghhhk', cellOf(2, 6)]], 'them');
    expect(crewMove(g)).toMatchObject({ piece: 'x', take: 'b' }); // (the monnok is worth more than the houjix)
  });

  it('keeps its own out of reach when there is nothing to take', () => {
    const g = setOut([['x', 'them', 'klorslug', cellOf(2, 3)], ['a', 'you', 'savrip', cellOf(2, 1)], ['b', 'you', 'ghhhk', cellOf(2, 9)]], 'them');
    const m = crewMove(g);
    const after = play(g, m.piece, m.to).state;
    expect(legalMoves(after, 'you').some((r) => r.take === 'x')).toBe(false);
  });

  it('answers the same game the same way, and plays a whole game to its end', () => {
    expect(crewMove({ ...newGame(9), turn: 'them' })).toEqual(crewMove({ ...newGame(9), turn: 'them' }));
    let g = newGame(2);
    for (let i = 0; i < PLIES + 2 && !g.over; i++) {
      const m = crewMove(g); // (both sides by the crew's rule)
      const r = play(g, m.piece, m.to);
      expect(r).not.toBeNull();
      g = r.state;
    }
    expect(['you', 'them', 'even']).toContain(g.over);
    expect(crewMove(g)).toBeNull();
  });

  it('gives every creature a name and numbers', () => {
    for (const c of Object.values(CREATURES)) {
      expect(c.name).toBeTruthy();
      expect(c.attack).toBeGreaterThan(0);
      expect(c.defence).toBeGreaterThan(0);
      expect(c.move).toBeGreaterThan(0);
    }
  });
});
