// What the pass adds on top of a guest's own verdict (./day.js rate): the
// streak of guests served well one after another, a regular's usual got
// right, and the day's special. The rules only: ./job.js keeps the count,
// the HUD shows it, proofs/Proofs/TiffinPass.lean proves the bounds.
//
// streakAfter(n, r) → the streak once a guest's verdict r is in: one more
//   at STREAK_AT stars or better, else (fewer, or walked out) back to 0.
// streakShare(n) → the share of the tip a streak of n adds: STREAK_STEP for
//   each in a row after the first, STREAK_CAP steps at most (half the tip).
// bonus({ r, streak, usual, visits, special }) → { tip (₹, in fives),
//   points, marks: which of 'streak', 'usual', 'special' paid }.
//   streak: the streak with this guest counted; usual: a regular's usual
//   was on their order and served; visits: how many times they've been
//   before (LOYAL ₹ each, LOYAL_CAP at most); special: the day's special
//   was on it (SPECIAL_SHARE more points, at three stars or more).

export const STREAK_AT = 4;
export const STREAK_STEP = 0.1;
export const STREAK_CAP = 5;
export const LOYAL = 10;
export const LOYAL_CAP = 5;
export const SPECIAL_SHARE = 0.25;
const SPECIAL_AT = 3;

export const streakAfter = (n, r) => (!r || r.walked || !(r.stars >= STREAK_AT) ? 0 : Math.max(0, Math.floor(n) || 0) + 1);

export const streakShare = (n) => STREAK_STEP * Math.min(STREAK_CAP, Math.max(0, (Math.floor(n) || 0) - 1));

const fives = (x) => Math.round(x / 5) * 5;

export function bonus({ r = null, streak = 0, usual = false, visits = 0, special = false } = {}) {
  const none = { tip: 0, points: 0, marks: [] };
  if (!r || r.walked) return none;
  const marks = [];
  const fromStreak = fives(Math.max(0, r.tip || 0) * streakShare(streak));
  if (fromStreak > 0) marks.push('streak');
  const loyal = usual && r.stars >= STREAK_AT ? LOYAL * Math.min(LOYAL_CAP, Math.max(1, Math.floor(visits) || 0)) : 0;
  if (loyal > 0) marks.push('usual');
  const points = special && r.stars >= SPECIAL_AT ? Math.round(Math.max(0, r.points || 0) * SPECIAL_SHARE) : 0;
  if (points > 0) marks.push('special');
  return { tip: fromStreak + loyal, points, marks };
}
