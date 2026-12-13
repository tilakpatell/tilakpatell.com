// Utti kottu (ఉట్టి కొట్టు): the pot hung over the street on Krishnashtami,
// swinging on its rope while whoever holds the other end hauls it up out of
// reach and lets it down again. Swing the stick so it lands as the pot
// comes over your head, low enough to reach. Each pot broken, the next
// swings faster. Pure, tested (./utti.test.js); ./Utti.jsx draws it.
//
// SWINGS: how many swings a round has; DELAY: seconds from the swing to the
//   stick landing; REACH: how near overhead the pot must be (of its sweep,
//   -1..1); LOW: how far down the rope it must be (0 up .. 1 down)
// potAt(level, t) → { x: -1..1 across, h: 0..1 down the rope } the pot's
//   place t seconds into the round, `level` pots broken so far
// start() → { level, left, broken, last, over }
// swing(state, t) → the state after a swing made at t: `last` is 'hit',
//   'high' (overhead but hauled up) or 'miss'
// rankOf(broken) → { id, name }

export const SWINGS = 8;
export const DELAY = 0.18;
export const REACH = 0.2;
export const LOW = 0.45;

export function potAt(level, t) {
  const w = 1.5 + level * 0.45; // (radians a second across)
  return { x: Math.sin(t * w + level * 1.7), h: 0.5 + 0.5 * Math.sin(t * (0.9 + level * 0.2) + 1) };
}

export const start = () => ({ level: 0, left: SWINGS, broken: 0, last: null, over: false });

export function swing(s, t) {
  if (s.over) return s;
  const pot = potAt(s.level, t + DELAY);
  const over = Math.abs(pot.x) <= REACH;
  const last = over && pot.h >= LOW ? 'hit' : over ? 'high' : 'miss';
  const hit = last === 'hit';
  const left = s.left - 1;
  return { level: s.level + (hit ? 1 : 0), left, broken: s.broken + (hit ? 1 : 0), last, over: left <= 0 };
}

export const RANKS = [
  { id: 'watcher', at: 0, name: 'Watching from the balcony' },
  { id: 'cousin', at: 2, name: 'Somebody’s cousin from the city' },
  { id: 'gang', at: 4, name: 'Colony gang' },
  { id: 'govinda', at: 6, name: 'Top of the pyramid' },
];
export const rankOf = (broken) => RANKS.findLast((r) => broken >= r.at);
