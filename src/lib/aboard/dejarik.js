// Dejarik, the hologame on the Falcon's hold table, as a game you can play against the crew. Pure: a state in, a new
// state out, nothing drawn (the board's holograms are src/components/universe/aboard/dejarikHolo.js's).
//
// The board is the table's own (src/components/falcon/hold/table.js): a middle cell and two rings of twelve round it,
// 25 cells. A cell steps to its neighbours on its ring, across to the other ring in the same sector, and the inner ring
// to the middle. Each side has four creatures, each with an attack, a defence and how many steps it moves; a move goes
// through empty cells only and may end on an enemy it can beat (its attack at least the enemy's defence), which is
// taken. You move first. A side with no creatures, or none that can move on its turn, has lost; PLIES moves with no
// end is a draw.
//
//   CELLS (25), RING (12), cellOf(ring, sector) → id, ringOf(id), sectorOf(id), neighbours(id) → ids
//   CREATURES: { [kind]: { name, attack, defence, move } }
//   newGame(seed) → state { pieces: [{ id, side, kind, at }], turn, plies, over, last, seed }
//   movesOf(state, pieceId) → [{ to, take }]: take, the piece taken there, or null
//   legalMoves(state, side) → [{ piece, to, take }]
//   play(state, pieceId, to) → { state, events } | null (an illegal move): events, what happened, in order:
//     'move', 'take', 'won' (you), 'lost' (you), 'even'
//   crewMove(state) → the crew's move { piece, to, take } for the side to play, or null: what it takes, then what
//     keeps its own out of reach, then nearest to something it can take; even ties broken by the game's seed
//   reset(state) → a new game, the next seed
//   steps(a, b) → the fewest steps between two cells on an empty board

export const RING = 12;
export const CELLS = 1 + RING * 2;
export const PLIES = 80;

export const cellOf = (ring, sector) => (ring === 0 ? 0 : 1 + (ring - 1) * RING + (((sector % RING) + RING) % RING));
export const ringOf = (id) => (id === 0 ? 0 : id <= RING ? 1 : 2);
export const sectorOf = (id) => (id === 0 ? 0 : (id - 1) % RING);

const NEXT = Array.from({ length: CELLS }, (_, id) => {
  if (id === 0) return Array.from({ length: RING }, (__, s) => cellOf(1, s));
  const r = ringOf(id);
  const s = sectorOf(id);
  const out = [cellOf(r, s - 1), cellOf(r, s + 1), cellOf(r === 1 ? 2 : 1, s)];
  if (r === 1) out.push(0);
  return out;
});
export const neighbours = (id) => NEXT[id] ?? [];

// (the films' creatures, at the site's own numbers: two heavy, a middling one and a quick one a side)
export const CREATURES = Object.freeze({
  savrip: Object.freeze({ name: 'Mantellian savrip', attack: 6, defence: 6, move: 1 }),
  monnok: Object.freeze({ name: 'Monnok', attack: 6, defence: 5, move: 2 }),
  houjix: Object.freeze({ name: 'Houjix', attack: 4, defence: 4, move: 2 }),
  ghhhk: Object.freeze({ name: 'Ghhhk', attack: 3, defence: 3, move: 3 }),
  molator: Object.freeze({ name: 'Molator', attack: 6, defence: 6, move: 1 }),
  ngok: Object.freeze({ name: 'Ng’ok', attack: 6, defence: 5, move: 2 }),
  klorslug: Object.freeze({ name: 'K’lor’slug', attack: 4, defence: 4, move: 2 }),
  strider: Object.freeze({ name: 'Kintan strider', attack: 3, defence: 3, move: 3 }),
});
const SIDES = Object.freeze({
  you: Object.freeze([['savrip', 10], ['monnok', 11], ['houjix', 0], ['ghhhk', 1]]),
  them: Object.freeze([['molator', 4], ['ngok', 5], ['klorslug', 6], ['strider', 7]]),
});
const other = (side) => (side === 'you' ? 'them' : 'you');

export function newGame(seed = 1) {
  const pieces = [];
  for (const side of ['you', 'them']) for (const [kind, s] of SIDES[side]) pieces.push({ id: `${side}-${kind}`, side, kind, at: cellOf(2, s) });
  return { pieces, turn: 'you', plies: 0, over: null, last: null, seed: seed >>> 0 || 1 };
}

const pieceAt = (state, cell) => state.pieces.find((p) => p.at === cell) ?? null;
const beats = (a, b) => CREATURES[a.kind].attack >= CREATURES[b.kind].defence;

export function movesOf(state, pieceId) {
  const me = state.pieces.find((p) => p.id === pieceId);
  if (!me || state.over) return [];
  const range = CREATURES[me.kind].move;
  const seen = new Map([[me.at, 0]]);
  const out = [];
  let edge = [me.at];
  for (let step = 1; step <= range && edge.length; step++) {
    const next = [];
    for (const c of edge)
      for (const n of neighbours(c)) {
        if (seen.has(n)) continue;
        seen.set(n, step);
        const there = pieceAt(state, n);
        if (!there) {
          out.push({ to: n, take: null });
          next.push(n);
        } else if (there.side !== me.side && beats(me, there)) out.push({ to: n, take: there.id });
      }
    edge = next;
  }
  return out.sort((a, b) => a.to - b.to);
}

export function legalMoves(state, side = state.turn) {
  const out = [];
  for (const p of state.pieces) if (p.side === side) for (const m of movesOf(state, p.id)) out.push({ piece: p.id, ...m });
  return out;
}

// (the end, if any, for the side whose turn it now is)
function settle(state) {
  const left = (side) => state.pieces.some((p) => p.side === side);
  if (!left('them')) return 'you';
  if (!left('you')) return 'them';
  if (!legalMoves(state, state.turn).length) return other(state.turn);
  if (state.plies >= PLIES) return 'even';
  return null;
}

export function play(state, pieceId, to) {
  if (state.over) return null;
  const me = state.pieces.find((p) => p.id === pieceId);
  if (!me || me.side !== state.turn) return null;
  const move = movesOf(state, pieceId).find((m) => m.to === to);
  if (!move) return null;
  const pieces = state.pieces.filter((p) => p.id !== move.take).map((p) => (p.id === pieceId ? { ...p, at: to } : p));
  const next = { ...state, pieces, turn: other(state.turn), plies: state.plies + 1, last: { piece: pieceId, from: me.at, to, take: move.take } };
  next.over = settle(next);
  const events = ['move'];
  if (move.take) events.push('take');
  if (next.over === 'you') events.push('won');
  else if (next.over === 'them') events.push('lost');
  else if (next.over === 'even') events.push('even');
  return { state: next, events };
}

const STEPS = (() => {
  const all = [];
  for (let a = 0; a < CELLS; a++) {
    const d = new Array(CELLS).fill(Infinity);
    d[a] = 0;
    const q = [a];
    while (q.length) {
      const c = q.shift();
      for (const n of NEXT[c]) if (d[n] === Infinity) (d[n] = d[c] + 1), q.push(n);
    }
    all.push(d);
  }
  return all;
})();
export const steps = (a, b) => STEPS[a]?.[b] ?? Infinity;

const worth = (kind) => CREATURES[kind].attack + CREATURES[kind].defence;
// (a seeded pick among equals: the same game, the same answer)
const pickOf = (seed, plies, n) => ((Math.imul(seed ^ (plies * 0x9e3779b1), 0x85ebca6b) >>> 0) % n);

export function crewMove(state) {
  if (state.over) return null;
  const side = state.turn;
  const moves = legalMoves(state, side);
  if (!moves.length) return null;
  let best = -Infinity;
  let top = [];
  for (const m of moves) {
    const after = play(state, m.piece, m.to).state;
    const mine = after.pieces.find((p) => p.id === m.piece);
    let score = m.take ? 10 * worth(state.pieces.find((p) => p.id === m.take).kind) : 0;
    if (after.over === side) score += 1000;
    // (in reach of an enemy that beats it, next turn: its worth at stake)
    const threatened = legalMoves(after, other(side)).some((r) => r.take === m.piece);
    if (threatened) score -= 6 * worth(mine.kind);
    // (toward the nearest thing it could take)
    const prey = after.pieces.filter((p) => p.side !== side && beats(mine, p));
    if (prey.length) score -= 0.5 * Math.min(...prey.map((p) => steps(mine.at, p.at)));
    if (score > best + 1e-9) (best = score), (top = [m]);
    else if (Math.abs(score - best) <= 1e-9) top.push(m);
  }
  return top[pickOf(state.seed, state.plies, top.length)];
}

export const reset = (state) => newGame((state?.seed ?? 0) + 1);
