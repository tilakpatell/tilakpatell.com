import { describe, expect, it } from 'vitest';
import { ASK_MS, QUESTIONS } from './quiz';
import { COUNT_MS, GRACE_MS, MAX_PLAYERS, SAYS, SHOW_MS, again, answer, better, drop, join, readMsg, ready, start, successor, table, takeOver, tick, valid } from './quiztable';

const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const C = 'c'.repeat(64);
const D = 'd'.repeat(64);
const T = '0123456789abcdef';
const ANSWERS = Array.from({ length: QUESTIONS }, (_, i) => i % 4);

const lobby = () => join(join(table(A, 'Asha', T, 1), B, 'Bo'), C, 'Cy');
// run the clock on until the phase changes (or a limit)
const until = (s, phase, answers = ANSWERS) => {
  let x = s;
  for (let i = 0; i < 5000 && x.phase !== phase; i++) x = tick(x, 100, answers);
  return x;
};

describe('the lobby', () => {
  it('starts with its host in it, ready', () => {
    const s = table(A, 'Asha', T, 5);
    expect(s.host).toBe(A);
    expect(s.players[A]).toMatchObject({ n: 'Asha', r: true, s: 0 });
    expect(s.phase).toBe('lobby');
  });
  it('takes friends in, readies them, and lets one go', () => {
    let s = lobby();
    expect(Object.keys(s.players)).toHaveLength(3);
    s = ready(s, B, true);
    expect(s.players[B].r).toBe(true);
    s = drop(s, C);
    expect(s.players[C]).toBeUndefined();
  });
  it('changes nothing, and counts nothing, for a hello it already has', () => {
    const s = lobby();
    expect(join(s, B, 'Bo')).toBe(s);
    expect(ready(s, A, true)).toBe(s);
    expect(drop(s, D)).toBe(s);
  });
  it('holds eight at most', () => {
    let s = table(A, 'Asha', T, 1);
    for (let i = 0; i < 12; i++) s = join(s, `${i}`.padStart(64, 'e'), `F${i}`);
    expect(Object.keys(s.players)).toHaveLength(MAX_PLAYERS);
  });
  it('cuts a name to its length, and names the nameless Friend', () => {
    const s = join(join(table(A, '', T, 1), B, 'x'.repeat(80)), C, 42);
    expect(s.players[A].n).toBe('Friend');
    expect(s.players[B].n).toHaveLength(24);
    expect(s.players[C].n).toBe('Friend');
  });
});

describe('a game', () => {
  it('counts in, asks every question, shows each answer and ends', () => {
    let s = start(lobby(), 99);
    expect(s.phase).toBe('count');
    expect(s.left).toBe(COUNT_MS);
    s = until(s, 'ask');
    expect(s.q).toBe(0);
    expect(s.left).toBe(ASK_MS + GRACE_MS);
    for (let q = 0; q < QUESTIONS; q++) {
      expect(s.q).toBe(q);
      s = until(s, 'show');
      expect(s.left).toBe(SHOW_MS);
      s = until(s, q + 1 < QUESTIONS ? 'ask' : 'end');
    }
    expect(s.phase).toBe('end');
  });
  it('scores a right answer by how quick it was, a wrong one nought, and none nought', () => {
    let s = until(start(lobby(), 99), 'ask');
    s = answer(s, A, { r: s.round, q: 0, p: ANSWERS[0], ms: 0 });
    s = answer(s, B, { r: s.round, q: 0, p: ANSWERS[0], ms: ASK_MS });
    s = answer(s, C, { r: s.round, q: 0, p: (ANSWERS[0] + 1) % 4, ms: 10 });
    s = tick(s, 16, ANSWERS);
    expect(s.phase).toBe('show'); // (all three answered: on at once)
    expect(s.players[A]).toMatchObject({ s: 1000, d: 1000 });
    expect(s.players[B]).toMatchObject({ s: 500, d: 500 });
    expect(s.players[C]).toMatchObject({ s: 0, d: 0 });
  });
  it('waits out the clock, and its grace, for someone who hasn’t answered', () => {
    let s = until(start(lobby(), 99), 'ask');
    s = answer(s, A, { r: s.round, q: 0, p: 0, ms: 100 });
    s = tick(s, ASK_MS, ANSWERS);
    expect(s.phase).toBe('ask');
    s = tick(s, GRACE_MS, ANSWERS);
    expect(s.phase).toBe('show');
  });
  it('takes one answer a question: a second, a duplicate, an old game’s or another question’s is nothing', () => {
    let s = until(start(lobby(), 99), 'ask');
    const first = answer(s, A, { r: s.round, q: 0, p: 1, ms: 500 });
    expect(answer(first, A, { r: s.round, q: 0, p: 2, ms: 100 })).toBe(first);
    expect(answer(s, A, { r: s.round - 1, q: 0, p: 1, ms: 500 })).toBe(s);
    expect(answer(s, A, { r: s.round, q: 1, p: 1, ms: 500 })).toBe(s);
    expect(answer(s, A, { r: s.round, q: 0, p: 7, ms: 500 })).toBe(s);
    expect(answer(s, D, { r: s.round, q: 0, p: 1, ms: 500 })).toBe(s); // (not at the table)
    s = until(s, 'show');
    expect(answer(s, B, { r: s.round, q: 0, p: 1, ms: 500 })).toBe(s); // (too late)
  });
  it('holds a time said to be quicker than nought, or slower than the clock, to the clock', () => {
    let s = until(start(lobby(), 99), 'ask');
    s = answer(s, A, { r: s.round, q: 0, p: 0, ms: -4000 });
    s = answer(s, B, { r: s.round, q: 0, p: 0, ms: 1e9 });
    expect(s.players[A].t).toBe(0);
    expect(s.players[B].t).toBe(ASK_MS);
  });
  it('lets a late joiner in mid-game, from nought, playing from the question they arrive at', () => {
    let s = until(start(lobby(), 99), 'ask');
    s = until(s, 'show');
    s = join(s, D, 'Dee');
    expect(s.players[D]).toMatchObject({ s: 0, a: -1, off: false });
    s = until(s, 'ask');
    s = answer(s, D, { r: s.round, q: s.q, p: ANSWERS[s.q], ms: 0 });
    expect(s.players[D].a).toBe(ANSWERS[s.q]);
  });
  it('keeps a leaver on the board, greyed, and doesn’t wait for them', () => {
    let s = until(start(lobby(), 99), 'ask');
    s = answer(s, A, { r: s.round, q: 0, p: ANSWERS[0], ms: 0 });
    s = answer(s, B, { r: s.round, q: 0, p: ANSWERS[0], ms: 0 });
    s = drop(s, C);
    expect(s.players[C].off).toBe(true);
    s = tick(s, 16, ANSWERS);
    expect(s.phase).toBe('show');
    expect(answer(until(s, 'ask'), C, { r: s.round, q: 1, p: 0, ms: 0 }).players[C].a).toBe(-1);
  });
  it('starts again from nought, the gone left out', () => {
    let s = until(start(lobby(), 99), 'ask');
    s = answer(s, A, { r: s.round, q: 0, p: ANSWERS[0], ms: 0 });
    s = drop(s, C);
    s = until(s, 'end');
    expect(start(until(s, 'end'), 4).players[C]).toBeUndefined();
    const back = again(s);
    expect(back.phase).toBe('lobby');
    expect(back.players[C]).toBeUndefined();
    expect(back.players[A].s).toBeGreaterThan(0); // (the last game's scores, till the next starts)
    const next = start(back, 7);
    expect(next.round).toBe(s.round + 1);
    expect(next.players[A].s).toBe(0);
  });
  it('can’t be started twice', () => {
    const s = start(lobby(), 1);
    expect(start(s, 2)).toBe(s);
  });
});

describe('the host’s hand-over', () => {
  it('goes to the lowest id still here, the same in every browser', () => {
    const s = start(lobby(), 3);
    expect(successor(s, new Set([B, C]))).toBe(B);
    expect(successor(s, new Set([C]))).toBe(C);
    expect(successor(s, new Set([]))).toBeNull();
    expect(successor(drop(s, B), new Set([B, C]))).toBe(C);
  });
  it('carries the game on from the last value, the old host gone', () => {
    let s = until(start(lobby(), 3), 'ask');
    s = answer(s, B, { r: s.round, q: 0, p: ANSWERS[0], ms: 0 });
    const taken = takeOver(s, B);
    expect(taken.host).toBe(B);
    expect(taken.players[A].off).toBe(true);
    expect(taken.players[B].a).toBe(ANSWERS[0]);
    expect(taken.left).toBe(s.left); // (the question keeps its time left)
    expect(taken.seq).toBe(s.seq + 1);
    expect(better(taken, s)).toBe(true);
  });
  it('in the lobby, the old host is simply gone', () => {
    expect(takeOver(lobby(), B).players[A]).toBeUndefined();
  });
});

describe('which value wins', () => {
  it('the same table: the later; the same count, the lower host', () => {
    const s = lobby();
    const later = ready(s, B, true);
    expect(better(later, s)).toBe(true);
    expect(better(s, later)).toBe(false);
    expect(better(s, s)).toBe(false); // (a duplicate is taken once)
    expect(better({ ...s, host: B }, s)).toBe(false);
    expect(better(s, { ...s, host: B })).toBe(true);
  });
  it('two tables: one with a game on beats a lobby; then the lower host', () => {
    const mine = table(B, 'Bo', 'ffffffffffffffff', 1);
    const theirs = table(A, 'Asha', T, 2);
    expect(better(theirs, mine)).toBe(true);
    expect(better(mine, theirs)).toBe(false);
    const playing = start(mine, 4);
    expect(better(playing, theirs)).toBe(true);
    expect(better(theirs, playing)).toBe(false);
  });
  it('anything beats nothing; nothing beats anything', () => {
    expect(better(lobby(), null)).toBe(true);
    expect(better(null, lobby())).toBe(false);
  });
});

describe('the messages', () => {
  it('a value goes whole in well under a bundle, eight at the table', () => {
    let s = table(A, 'x'.repeat(24), T, 2 ** 32 - 1);
    for (let i = 1; i < MAX_PLAYERS; i++) s = join(s, `${i}`.padStart(64, 'f'), 'y'.repeat(24));
    s = until(start(s, 2 ** 32 - 1), 'ask');
    const size = JSON.stringify({ k: 'st', s }).length;
    // sealed, it's a third bigger and 28 bytes more (base64 of IV, text and tag): still far under 16,000
    expect(size).toBeLessThan(1600);
    expect(Math.ceil(((size + 28) * 4) / 3)).toBeLessThan(2200);
    // and with two or three at the table, a few hundred bytes
    expect(JSON.stringify({ k: 'st', s: lobby() }).length).toBeLessThan(600);
  });
  it('a value heard comes through checked, the same as sent', () => {
    const s = until(start(lobby(), 9), 'ask');
    expect(valid(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(readMsg({ k: 'st', s })).toEqual({ k: 'st', s });
  });
  it('junk is nothing', () => {
    const s = lobby();
    for (const bad of [null, 3, 'x', [], { ...s, v: 2 }, { ...s, phase: 'dance' }, { ...s, host: 'NOT HEX' }, { ...s, seq: -1 }, { ...s, q: 99 }, { ...s, players: [] }, { ...s, players: { [A]: { ...s.players[A], a: 9 } } }, { ...s, players: { nope: s.players[A] } }]) expect(valid(bad)).toBeNull();
    expect(readMsg({ k: 'an', r: 1, q: 0, p: 9, ms: 0 })).toBeNull();
    expect(readMsg({ k: 'sy', i: SAYS.length })).toBeNull();
    expect(readMsg({ k: 'what' })).toBeNull();
    expect(readMsg(null)).toBeNull();
  });
  it('reads each word', () => {
    expect(readMsg({ k: 'hi', n: '  Bo ' })).toEqual({ k: 'hi', n: 'Bo' });
    expect(readMsg({ k: 'rd', on: true })).toEqual({ k: 'rd', on: true });
    expect(readMsg({ k: 'an', r: 1, q: 2, p: 3, ms: 120 })).toEqual({ k: 'an', r: 1, q: 2, p: 3, ms: 120 });
    expect(readMsg({ k: 'sy', i: 0 })).toEqual({ k: 'sy', i: 0 });
  });
});
