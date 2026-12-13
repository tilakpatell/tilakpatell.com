// The quiz's table: a game's whole truth as one plain value, held by one
// browser (the host) and stepped by named actions; everyone else draws the
// value the host last sent. The rules only, pure: ./quizlink.js sends it,
// ./quiz.js makes the questions and scores them.
//
// The value (sent whole, sealed, once a second and on every change):
//   { v: 1, id (the table's), host (its holder's id), round (a game's number at
//   the table, so an answer for an old game is nothing), seed (the questions',
//   ./quiz.js questionsOf), n (questions this game), phase ('lobby' | 'count'
//   | 'ask' | 'show' | 'end'), q (the question, −1 before the first), left (ms
//   of the phase left, on the host's clock when sent), seq (counts every change),
//   players: { [id]: { n (name), s (score), r (ready), a (the pick this question,
//   −1 none), t (ms it took), d (points the last question gave), off (gone,
//   kept on the board till the game's over) } } }
//
// table(host, name, id, seed) → a lobby with its host in it
// join(s, id, name) · drop(s, id) · ready(s, id, on) · start(s, seed, n) ·
//   answer(s, id, { r, q, p, ms }) · tick(s, dt, answers) · again(s):
//   each → the next value (seq one on when anything changed; the same value when not).
//   tick's `answers`: each question's right choice (the host's own questionsOf).
// successor(s, present) → the id that takes the table over when its host
//   has gone: the lowest of the players still here (`present`, a Set), or null
// takeOver(s, id) → the value with `id` its host and the old host gone
// better(a, b) → whether a value heard (a) replaces the one held (b): the
//   same table, the later; two tables, one with a game on, then the lower host
// valid(x) → a value heard, checked and cleaned, or null (it may come from anyone)
// readMsg(x) → a message heard, checked, or null:
//   { k: 'st', s } the value (host to all) · { k: 'hi', n } here, my name ·
//   { k: 'rd', on } ready · { k: 'an', r, q, p, ms } an answer ·
//   { k: 'sy', i } one of SAYS, said to all

import { ASK_MS, QUESTIONS, points } from './quiz';

export const COUNT_MS = 3000; // the count-in before the first question
export const SHOW_MS = 4500; // the answer and the board, between questions
export const GRACE_MS = 600; // past the clock, for an answer on its way
export const MAX_PLAYERS = 8;
export const SAYS = ['Nice one', 'No way', 'Too easy', 'Again?'];
const NAME = 24; // characters of a name kept
const ID = /^[0-9a-f]{8,64}$/;
const PHASES = new Set(['lobby', 'count', 'ask', 'show', 'end']);

const name = (n) => (typeof n === 'string' && n.trim() ? n.trim().slice(0, NAME) : 'Friend');
const seat = (n) => ({ n: name(n), s: 0, r: false, a: -1, t: 0, d: 0, off: false });
const next = (s, players, more = {}) => ({ ...s, ...more, players, seq: s.seq + 1 });
const here = (s) => Object.entries(s.players).filter(([, p]) => !p.off);

export function table(host, n, id, seed) {
  return { v: 1, id, host, round: 0, seed: seed >>> 0, n: QUESTIONS, phase: 'lobby', q: -1, left: 0, seq: 0, players: { [host]: { ...seat(n), r: true } } };
}

export function join(s, id, n) {
  const p = s.players[id];
  if (p && !p.off && p.n === name(n)) return s;
  if (!p && Object.keys(s.players).length >= MAX_PLAYERS) return s;
  return next(s, { ...s.players, [id]: p ? { ...p, n: name(n), off: false } : seat(n) });
}

export function drop(s, id) {
  const p = s.players[id];
  if (!p || p.off) return s;
  if (s.phase === 'lobby') {
    return next(s, Object.fromEntries(Object.entries(s.players).filter(([pid]) => pid !== id)));
  }
  return next(s, { ...s.players, [id]: { ...p, off: true } });
}

export function ready(s, id, on) {
  const p = s.players[id];
  if (!p || p.off || s.phase !== 'lobby' || p.r === Boolean(on)) return s;
  return next(s, { ...s.players, [id]: { ...p, r: Boolean(on) } });
}

// a new game at the table: from the lobby or the last game's end, the scores from nought
export function start(s, seed, n = QUESTIONS) {
  if (s.phase !== 'lobby' && s.phase !== 'end') return s;
  const players = Object.fromEntries(here(s).map(([id, p]) => [id, { ...p, s: 0, a: -1, t: 0, d: 0, r: false }]));
  return next(s, players, { round: s.round + 1, seed: seed >>> 0, n: Math.max(1, Math.min(QUESTIONS * 2, Math.floor(n))), phase: 'count', q: -1, left: COUNT_MS });
}

// back to the lobby after a game, the gone left out
export function again(s) {
  if (s.phase !== 'end') return s;
  const players = Object.fromEntries(here(s).map(([id, p]) => [id, { ...p, a: -1, t: 0, d: 0, r: id === s.host }]));
  return next(s, players, { phase: 'lobby', q: -1, left: 0 });
}

export function answer(s, id, msg) {
  const p = s.players[id];
  if (!p || p.off || s.phase !== 'ask' || p.a >= 0 || msg?.r !== s.round || msg?.q !== s.q) return s;
  if (!Number.isInteger(msg.p) || msg.p < 0 || msg.p > 3) return s;
  const t = Math.min(ASK_MS, Math.max(0, Number.isFinite(msg.ms) ? Math.round(msg.ms) : ASK_MS));
  return next(s, { ...s.players, [id]: { ...p, a: msg.p, t } });
}

// the question's answer and the board: each pick scored, the picks kept to show
const reveal = (s, answers) => {
  const right = answers?.[s.q];
  const players = Object.fromEntries(
    Object.entries(s.players).map(([id, p]) => {
      const d = p.a >= 0 ? points(p.a === right, p.t) : 0;
      return [id, { ...p, s: p.s + d, d }];
    }),
  );
  return next(s, players, { phase: 'show', left: SHOW_MS });
};

const ask = (s, q) =>
  next(
    s,
    Object.fromEntries(Object.entries(s.players).map(([id, p]) => [id, { ...p, a: -1, t: 0, d: 0 }])),
    { phase: 'ask', q, left: ASK_MS + GRACE_MS },
  );

export function tick(s, dt, answers) {
  if (s.phase === 'lobby' || s.phase === 'end') return s;
  const left = s.left - Math.max(0, dt);
  if (s.phase === 'count') return left > 0 ? { ...s, left } : ask(s, 0);
  if (s.phase === 'ask') {
    const all = here(s);
    // (everyone still here has answered: on at once, no waiting out the clock)
    if (left <= 0 || (all.length && all.every(([, p]) => p.a >= 0))) return reveal(s, answers);
    return { ...s, left };
  }
  // show
  if (left > 0) return { ...s, left };
  return s.q + 1 < s.n ? ask(s, s.q + 1) : next(s, s.players, { phase: 'end', left: 0 });
}

export function successor(s, present) {
  const ids = here(s)
    .map(([id]) => id)
    .filter((id) => id !== s.host && present.has(id))
    .sort();
  return ids[0] ?? null;
}

export function takeOver(s, id) {
  const old = s.players[s.host];
  let players = s.players;
  if (old) {
    if (s.phase === 'lobby') {
      players = Object.fromEntries(Object.entries(players).filter(([pid]) => pid !== s.host));
    } else players = { ...players, [s.host]: { ...old, off: true } };
  }
  return next(s, players, { host: id });
}

export function better(a, b) {
  if (!a) return false;
  if (!b) return true;
  if (a.id === b.id) return a.seq > b.seq || (a.seq === b.seq && a.host < b.host);
  const playing = (x) => (x.phase === 'lobby' ? 0 : 1);
  if (playing(a) !== playing(b)) return playing(a) > playing(b);
  return a.host < b.host || (a.host === b.host && a.id < b.id);
}

const count = (x, lo, hi) => Number.isFinite(x) && x >= lo && x <= hi;

export function valid(x) {
  if (!x || typeof x !== 'object' || x.v !== 1 || !PHASES.has(x.phase)) return null;
  if (typeof x.id !== 'string' || !ID.test(x.id) || typeof x.host !== 'string' || !ID.test(x.host)) return null;
  if (!Number.isInteger(x.round) || !count(x.round, 0, 1e6) || !Number.isInteger(x.seq) || !count(x.seq, 0, 1e9)) return null;
  if (!Number.isInteger(x.seed) || !count(x.seed, 0, 2 ** 32 - 1) || !Number.isInteger(x.n) || !count(x.n, 1, QUESTIONS * 2)) return null;
  if (!Number.isInteger(x.q) || !count(x.q, -1, x.n - 1) || !count(x.left, -60000, 60000)) return null;
  if (!x.players || typeof x.players !== 'object' || Array.isArray(x.players)) return null;
  const ids = Object.keys(x.players);
  if (ids.length > MAX_PLAYERS) return null;
  const players = {};
  for (const id of ids) {
    const p = x.players[id];
    if (!ID.test(id) || !p || typeof p !== 'object') return null;
    if (!count(p.s, 0, 1e7) || !Number.isInteger(p.a) || !count(p.a, -1, 3) || !count(p.t, 0, ASK_MS) || !count(p.d, 0, 1e4)) return null;
    players[id] = { n: name(p.n), s: Math.round(p.s), r: p.r === true, a: p.a, t: Math.round(p.t), d: Math.round(p.d), off: p.off === true };
  }
  return { v: 1, id: x.id, host: x.host, round: x.round, seed: x.seed, n: x.n, phase: x.phase, q: x.q, left: x.left, seq: x.seq, players };
}

export function readMsg(x) {
  if (!x || typeof x !== 'object') return null;
  if (x.k === 'st') {
    const s = valid(x.s);
    return s ? { k: 'st', s } : null;
  }
  if (x.k === 'hi') return { k: 'hi', n: name(x.n) };
  if (x.k === 'rd') return { k: 'rd', on: x.on === true };
  if (x.k === 'an') return Number.isInteger(x.r) && Number.isInteger(x.q) && Number.isInteger(x.p) && x.p >= 0 && x.p <= 3 && Number.isFinite(x.ms) ? { k: 'an', r: x.r, q: x.q, p: x.p, ms: x.ms } : null;
  if (x.k === 'sy') return Number.isInteger(x.i) && x.i >= 0 && x.i < SAYS.length ? { k: 'sy', i: x.i } : null;
  return null;
}
