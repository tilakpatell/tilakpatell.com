import { describe, expect, it } from 'vitest';
import * as rules from './rules';
import { seat, table } from '../fixtures/world';

function pilots() {
  const first = seat(rules, { id: 'alpha', where: '/scranton', peers: ['beta'] });
  const second = seat(rules, { id: 'beta', where: '/scranton', peers: ['alpha'] });
  const { deliver, pass } = table([first, second]);
  const challenge = () => {
    first.act('challenge', second.id);
    deliver();
  };
  const begin = () => {
    challenge();
    second.act('accept');
    deliver();
  };
  return { first, second, deliver, pass, challenge, begin };
}

describe('noughts and crosses between pilots', () => {
  it.each([
    [[0, 3, 1, 4, 2], 'You won', 'ALPHA won'],
    [[0, 3, 1, 4, 8, 5], 'BETA won', 'You won'],
    [[0, 1, 2, 4, 3, 5, 7, 6, 8], 'Draw', 'Draw'],
  ])('finishes the same board on both sides for %j', (moves, expected, other) => {
    const { first, second, deliver, begin } = pilots();
    begin();
    moves.forEach((square, i) => {
      expect((i % 2 ? second : first).act('mark', square)).toBe(true);
      deliver();
    });
    expect(first.view().status).toBe(expected);
    expect(second.view().status).toBe(other);
    expect(first.view().board).toEqual(second.view().board);
    expect(first.act('mark', 6)).toBe(false);
  });

  it('requires consent and repairs a lost acceptance and a lost move', () => {
    const { first, second, deliver, pass, challenge } = pilots();
    challenge();
    expect(second.view().call.acts[0].label).toBe('Accept');
    expect(first.act('mark', 1)).toBe(false);
    second.act('accept');
    second.take(); // answer lost
    pass(10000);
    expect(first.act('mark', 1)).toBe(true);
    first.take(); // move lost
    pass(10000);
    expect(second.view().board[1]).toBe('X');
    expect(second.view().myTurn).toBe(true);
    second.act('mark', 4);
    deliver();
    expect(first.view().board[4]).toBe('O');
  });

  it('checks the sender, turn, history and square before changing the board', () => {
    const { first, second, begin, deliver } = pilots();
    begin();
    expect(second.act('mark', 3)).toBe(false);
    first.act('mark', 3);
    const move = first.take()[0].data;
    const before = second.state;
    second.hear(move, 'stranger');
    second.hear({ ...move, moves: '321' }, first.id);
    second.hear({ ...move, n: move.n + 1 }, first.id);
    expect(second.state).toBe(before);
    second.hear(move, first.id);
    second.hear(move, first.id);
    expect(second.act('mark', 3)).toBe(false);
    second.act('mark', 4);
    deliver();
    const after = first.state;
    first.hear({ ...move, moves: '01' }, second.id);
    expect(first.state).toBe(after);
  });

  it('only challenges someone here, and clears a declined, expired or separated pair', () => {
    const { first, second, deliver, pass, challenge, begin } = pilots();
    expect(first.act('challenge', 'stranger')).toBe(false);
    challenge();
    second.act('leave');
    deliver();
    expect(first.state.match).toBeNull();
    challenge();
    pass(60000);
    expect(first.state.match).toBeNull();
    begin();
    second.where = '/earth';
    second.event({ type: 'self' });
    first.event({ type: 'gone', id: second.id });
    expect(first.state.match).toBeNull();
    expect(second.state.match).toBeNull();
  });

  it('settles two simultaneous challenges into a single game', () => {
    const { first, second, deliver } = pilots();
    first.act('challenge', second.id);
    second.act('challenge', first.id);
    deliver();
    expect(first.view().myTurn).toBe(true);
    expect(second.view().status).toBe('ALPHA’s turn (X)');
  });

  it('rejects malformed histories and invitations', () => {
    for (const data of [null, {}, { t: 'ask', n: 1 }, { t: 'board', n: 3, moves: '9' }, { t: 'board', n: 1, moves: '00' }, { t: 'board', n: 1, moves: [] }, { t: 'board', n: -1, moves: '' }]) {
      expect(rules.read(data)).toBeNull();
    }
  });
});
