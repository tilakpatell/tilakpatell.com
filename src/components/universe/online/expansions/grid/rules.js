// Turns are addressed to the other pilot. Sending the short move
// history again lets a missed turn (or the acceptance, an empty board) catch
// up. Neither side can rewrite a move or put a mark down for the other.
import { still } from '../define';
import { AWAY } from '../../where';

const INVITE_MS = 30000;
const REPEAT_MS = 6000;
const QUIET_MS = 45000;
const ID_MAX = 0x7fffffff;
const LINES = ['012', '345', '678', '036', '147', '258', '048', '246'];

export const init = () => ({ match: null, note: null });

export function read(data) {
  if (!Number.isInteger(data?.n) || data.n < 1 || data.n > ID_MAX) return null;
  const { t, n, moves } = data;
  if (t === 'ask' && typeof data.to === 'string' && /^[a-z0-9]{1,64}$/i.test(data.to)) return { t, n, to: data.to };
  if (t === 'bye') return { t, n };
  if (t === 'board' && typeof moves === 'string' && /^[0-8]{0,9}$/.test(moves) && new Set(moves).size === moves.length) return { t, n, moves };
  return null;
}

const turn = (moves) => (moves.length % 2 ? 'O' : 'X');
const squares = (moves) => {
  const board = Array(9).fill('');
  [...moves].forEach((square, i) => {
    board[Number(square)] = i % 2 ? 'O' : 'X';
  });
  return board;
};
function outcome(moves) {
  const board = squares(moves);
  for (const [a, b, c] of LINES) if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  return moves.length === 9 ? 'draw' : null;
}

const here = (ctx) => ctx.me.where && ctx.me.where !== AWAY ? ctx.peers.filter((p) => p.where === ctx.me.where) : [];
const seated = (other, n, mark, ctx) => ({ other: other.id, name: other.name, where: ctx.me.where, n, mark, phase: mark === 'X' ? 'asking' : 'offered', moves: '', heard: ctx.now, said: ctx.now });
const send = (match, t, data = {}) => [{ to: match.other, data: { t, n: match.n, ...data } }];
const changed = (match) => ({ state: { match, note: null } });
const close = (note) => ({ state: { match: null, note } });
const publish = (match, now) => ({ ...changed({ ...match, said: now }), send: send(match, 'board', { moves: match.moves }) });

function act(state, event, ctx) {
  const match = state.match;
  if (event.name === 'challenge' && !match) {
    const other = here(ctx).find((p) => p.id === event.args[0]);
    if (!other) return still(state);
    const next = seated(other, 1 + Math.floor(ctx.rand() * (ID_MAX - 1)), 'X', ctx);
    return { ...changed(next), send: send(next, 'ask', { to: other.id }) };
  }
  if (!match) return still(state);
  if (event.name === 'accept' && match.phase === 'offered' && ctx.now - match.heard < INVITE_MS) return publish({ ...match, phase: 'play' }, ctx.now);
  if (event.name === 'leave') {
    // A final move may still be on its way when its player closes the board.
    const result = outcome(match.moves);
    return { ...close(null), send: result ? send(match, 'board', { moves: match.moves }) : send(match, 'bye') };
  }
  if (event.name === 'mark' && match.phase === 'play' && turn(match.moves) === match.mark && !outcome(match.moves)) {
    const i = event.args[0];
    if (Number.isInteger(i) && i >= 0 && i < 9 && !match.moves.includes(String(i))) return publish({ ...match, moves: match.moves + i, moved: ctx.now }, ctx.now);
  }
  return still(state);
}

function receive(state, { msg, from }, ctx) {
  const match = state.match;
  if (msg.t === 'ask') {
    if (msg.to !== ctx.me.id || !ctx.me.where || ctx.me.where === AWAY || from.where !== ctx.me.where) return still(state);
    if (!match || (match.n !== msg.n && outcome(match.moves))) return changed(seated(from, msg.n, 'O', ctx));
    // Crossed invitations: both asked to play. Keep the lower pilot id as X.
    if (match.phase === 'asking' && match.other === from.id && from.id < ctx.me.id) return publish({ ...seated(from, msg.n, 'O', ctx), phase: 'play' }, ctx.now);
    return still(state);
  }
  if (!match || msg.n !== match.n || from.id !== match.other) return still(state);
  if (msg.t === 'bye') return outcome(match.moves) ? still(state) : close(match.phase === 'asking' ? `${match.name} closed the invitation` : `${match.name} left the game`);
  if (match.phase === 'offered') return still(state);
  if (match.phase === 'asking') return msg.moves === '' ? changed({ ...match, phase: 'play', heard: ctx.now }) : still(state);
  if (msg.moves === match.moves) return changed({ ...match, heard: ctx.now });
  if (turn(match.moves) === match.mark || outcome(match.moves) || msg.moves.length !== match.moves.length + 1 || !msg.moves.startsWith(match.moves)) return still(state);
  return changed({ ...match, moves: msg.moves, heard: ctx.now, moved: ctx.now });
}

export function step(state, event, ctx) {
  const match = state.match;
  if (match && (match.where !== ctx.me.where || (event.type === 'gone' && event.id === match.other) || !here(ctx).some((p) => p.id === match.other))) {
    // Preserve the result if a player leaves the place after the final turn.
    const note = outcome(match.moves) ? status(match) : `${match.name} and you are no longer in the same place`;
    return close(note);
  }
  if (event.type === 'act') return act(state, event, ctx);
  if (event.type === 'msg') return receive(state, event, ctx);
  if (event.type !== 'tick' || !match) return still(state);
  if (match.phase !== 'play') return ctx.now - match.heard >= INVITE_MS ? close('The invitation expired') : still(state);
  if (outcome(match.moves) && ctx.now - match.moved >= QUIET_MS) return still(state);
  if (ctx.now - match.heard >= QUIET_MS) return outcome(match.moves) ? still(state) : close(`Lost contact with ${match.name}`);
  return ctx.now - match.said >= REPEAT_MS ? publish(match, ctx.now) : still(state);
}

function status(match) {
  if (match.phase === 'asking') return `Waiting for ${match.name} to accept`;
  if (match.phase === 'offered') return `${match.name} invited you to play noughts and crosses`;
  const result = outcome(match.moves);
  if (result === 'draw') return 'Draw';
  if (result) return result === match.mark ? 'You won' : `${match.name} won`;
  return turn(match.moves) === match.mark ? `Your turn (${match.mark})` : `${match.name}’s turn (${turn(match.moves)})`;
}

export function view(state, ctx) {
  const match = state.match;
  const others = match ? [] : here(ctx);
  const board = match?.phase === 'play' ? squares(match.moves) : null;
  const text = match ? status(match) : state.note;
  const done = Boolean(board && outcome(match.moves));
  const call = match?.phase === 'offered' ? {
    key: `grid:${match.other}:${match.n}`,
    text,
    acts: [
      { label: 'Accept', name: 'accept', open: true, primary: true },
      { label: 'Decline', name: 'leave' },
    ],
  } : null;
  return {
    active: Boolean(match) && !done,
    chip: match && !done ? 'Noughts and crosses' : null,
    labels: null,
    call,
    need: others.length || match ? null : 'Open the online pilots list and use Go to meet another player, or invite a friend to this page.',
    others,
    status: text,
    phase: match?.phase,
    opponent: match?.name,
    board,
    done,
    myTurn: Boolean(board && !done && turn(match.moves) === match.mark),
  };
}
