// Vamana guntalu (వామన గుంటలు: pallanguzhi, as Tamil says it), the mela's
// board game: two rows of seven pits, five tamarind seeds in each, sown one
// to a pit round the board. Pure, tested (./guntalu.test.js); the board is
// ./Guntalu.jsx's.
//
// The pits are numbered round the board the way the seeds go: 0 to 6 your
// row, left to right, 7 to 13 the other row, right to left.
//
// start() → { pits, store: [yours, theirs], turn: 0 | 1, over }
// legal(state) → the pits whoever's turn it is may lift
// play(state, pit) → { state, steps } | null (not theirs to lift, or empty).
//   A turn: lift a pit and sow it; where the last seed falls, lift the pit
//   after it and sow on; if that pit is empty, take what's in the one beyond
//   it and the turn's over. A pit that comes to four as it's sown is a pasu
//   (a cow): whoever's row it is in takes it there and then. The round's
//   over when whoever is to play has nothing to lift; what's left on the
//   board goes to the row it's in.
//   `steps`: what happened, in order, for the board to show: { kind: 'lift' |
//   'sow' | 'pasu' | 'take' | 'sweep', pit, by, n }
// pick(state) → the pit the stall's keeper plays: the move that leaves
//   them furthest ahead once you've answered it as well as you can
// winner(state) → 0, 1 or -1 (level), once it's over

export const PITS = 14;
export const SEEDS = 5;
const ROW = PITS / 2;
const MAX_LAPS = 400; // (a turn that long has gone round in a ring: it's called)

export const ownerOf = (pit) => (pit < ROW ? 0 : 1);
export const start = () => ({ pits: Array(PITS).fill(SEEDS), store: [0, 0], turn: 0, over: false });
export const legal = (s) => (s.over ? [] : s.pits.flatMap((n, i) => (n > 0 && ownerOf(i) === s.turn ? [i] : [])));

export function play(s, pit) {
  if (s.over || ownerOf(pit) !== s.turn || !s.pits[pit]) return null;
  const pits = [...s.pits];
  const store = [...s.store];
  const by = s.turn;
  const steps = [];
  let at = pit;
  for (let lap = 0; lap < MAX_LAPS; lap++) {
    let hand = pits[at];
    pits[at] = 0;
    steps.push({ kind: 'lift', pit: at, by, n: hand });
    while (hand > 0) {
      at = (at + 1) % PITS;
      pits[at] += 1;
      hand -= 1;
      steps.push({ kind: 'sow', pit: at, by, n: pits[at] });
      if (pits[at] === 4) {
        store[ownerOf(at)] += 4;
        pits[at] = 0;
        steps.push({ kind: 'pasu', pit: at, by: ownerOf(at), n: 4 });
      }
    }
    const next = (at + 1) % PITS;
    if (pits[next] > 0) {
      at = next;
      continue;
    }
    const beyond = (next + 1) % PITS;
    if (pits[beyond] > 0) {
      store[by] += pits[beyond];
      steps.push({ kind: 'take', pit: beyond, by, n: pits[beyond] });
      pits[beyond] = 0;
    }
    break;
  }
  const turn = 1 - by;
  const state = { pits, store, turn, over: false };
  if (!legal(state).length) {
    // (nothing for them to lift: what's left goes to the row it lies in)
    pits.forEach((n, i) => {
      if (!n) return;
      store[ownerOf(i)] += n;
      steps.push({ kind: 'sweep', pit: i, by: ownerOf(i), n });
      pits[i] = 0;
    });
    state.over = true;
  }
  return { state, steps };
}

const lead = (s, who) => s.store[who] - s.store[1 - who];

export function pick(s) {
  const who = s.turn;
  let best = null;
  for (const pit of legal(s)) {
    const mine = play(s, pit).state;
    // (your best answer to it, as far as one move sees)
    const worst = mine.over ? lead(mine, who) : Math.min(...legal(mine).map((p) => lead(play(mine, p).state, who)));
    if (!best || worst > best.worst) best = { pit, worst };
  }
  return best?.pit ?? null;
}

export const winner = (s) => (!s.over ? null : s.store[0] === s.store[1] ? -1 : s.store[0] > s.store[1] ? 0 : 1);
