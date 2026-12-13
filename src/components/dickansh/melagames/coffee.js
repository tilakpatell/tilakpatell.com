// Metre coffee (మీటర్ కాఫీ): filter coffee pulled between the tumbler and
// the davara, as far apart as the hands dare, to cool it and raise its
// froth. Hold to draw the pour out; let go to bank its length; hold too
// long and it's on the floor. How far each pour will go before it breaks
// isn't shown: the stream trembles as it nears it. Pure, tested
// (./coffee.test.js); ./Coffee.jsx draws it.
//
// PULLS: how many pours make a round; REACH: the longest a pour can be (m)
// gapAt(t) → how far apart the hands are after t seconds of holding (m)
// limits(seed) → where each of the round's pours breaks (m)
// trembleAt(gap, limit) → 0..1 how much the stream shakes
// start(seed) → { seed, limits, pulls: [], total, over }
// pull(state, held) → the state with that pour banked ({ gap, spilt })
// rankOf(total) → { id, name } what the stall's master calls you
// metre(state) → whether any pour was a metre or more, and kept

import { seeded } from './seeded';

export const PULLS = 5;
export const REACH = 1.5;
const LOW = 0.7; // (no pour breaks sooner than this)

export const gapAt = (t) => Math.min(REACH + 0.2, 0.3 * t + 0.34 * t * t);
export const limits = (seed) => {
  const r = seeded(seed);
  return Array.from({ length: PULLS }, () => LOW + r() * (REACH - LOW));
};
export const trembleAt = (gap, limit) => Math.min(1, Math.max(0, gap / limit) ** 3);
export const start = (seed = 1) => ({ seed, limits: limits(seed), pulls: [], total: 0, over: false });

export function pull(s, held) {
  if (s.over) return s;
  const limit = s.limits[s.pulls.length];
  const gap = gapAt(Math.max(0, held));
  const spilt = gap > limit;
  const pulls = [...s.pulls, { gap: spilt ? 0 : gap, spilt }];
  return { ...s, pulls, total: pulls.reduce((a, p) => a + p.gap, 0), over: pulls.length >= PULLS };
}

export const RANKS = [
  { id: 'tea', at: 0, name: 'Tea drinker' },
  { id: 'mess', at: 1.5, name: 'Hostel mess regular' },
  { id: 'centre', at: 3, name: 'Tiffin centre hand' },
  { id: 'master', at: 4.2, name: 'Metre coffee master' },
];
export const rankOf = (total) => RANKS.findLast((r) => total >= r.at);
export const metre = (s) => s.pulls.some((p) => !p.spilt && p.gap >= 1);
