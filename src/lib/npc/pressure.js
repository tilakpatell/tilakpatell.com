// When a shot may land: the hit budget every shooter shares (Game AI Pro 3,
// ch. 33), in place of a scatter. Everyone may fire; only a shooter holding a
// token can hit, and the wait before the next hit may land is the base wait
// times what you are doing: flying straight for a while halves it, jinking or
// boosting doubles it each, close in halves it. A first burst at a fresh
// target misses until aim settles. There is always at least one token, so a
// rush is never free (The Last of Us's opportunistic shooter). The difficulty
// is a row of numbers (tokens, how fast aim settles, the base wait). The
// bounds are proved in proofs/Proofs/Pressure.lean: the wait is never
// negative, and lies between base × FACTORS' least and greatest products.
//
// PRESSURE: the factors; LEVELS: { easy, normal, hard, outlaw } → { tokens, settle, base }
// waitFor(base, you) → seconds, you: { straightFor, jinking, boosting, distance }
// createPressure({ level?, tokens?, settle?, base? }) → {
//   want(id, now) → whether it holds a token now (asking queues it),
//   drop(id), holds(id), holders(),
//   shot(id, now, you, k = 1) → 'hit' | 'miss' (a miss is aimed where you will see it go by;
//     `k`, the shooter's own factor on the wait, a better shot's under 1: lane B's hunters),
//   fresh(now) → a new target: the first burst misses again, the wait starts over }

export const PRESSURE = Object.freeze({
  straight: Object.freeze({ after: 1.5, factor: 0.5 }),
  jink: 2,
  boost: 2,
  close: Object.freeze({ within: 20, factor: 0.5 }),
});
// the least and greatest the factors multiply to (Pressure.lean bounds the wait between base times each)
export const FACTORS = Object.freeze({ least: PRESSURE.straight.factor * PRESSURE.close.factor, most: PRESSURE.jink * PRESSURE.boost });

// tokens 2, 3, 4 and aim settling in 2.5, 1.5, 0.8 s, as the design has it;
// outlaw is hard with no slack in the wait
export const LEVELS = Object.freeze({
  easy: Object.freeze({ tokens: 2, settle: 2.5, base: 1.6 }),
  normal: Object.freeze({ tokens: 3, settle: 1.5, base: 1.2 }),
  hard: Object.freeze({ tokens: 4, settle: 0.8, base: 0.9 }),
  outlaw: Object.freeze({ tokens: 4, settle: 0.8, base: 0.7 }),
});

const pos = (x, d) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : d);

export function waitFor(base, you = {}) {
  let f = 1;
  // jinking or boosting is not flying straight, however long the stick was still
  const moving = Boolean(you.jinking || you.boosting);
  if (!moving && pos(you.straightFor, 0) >= PRESSURE.straight.after) f *= PRESSURE.straight.factor;
  if (you.jinking) f *= PRESSURE.jink;
  if (you.boosting) f *= PRESSURE.boost;
  if (pos(you.distance, Infinity) <= PRESSURE.close.within) f *= PRESSURE.close.factor;
  return pos(base, 0) * f;
}

export function createPressure({ level = 'normal', ...over } = {}) {
  const row = { ...(LEVELS[level] ?? LEVELS.normal), ...over };
  // one shooter is always live, however few tokens a level asks for
  const tokens = Math.max(1, Math.floor(pos(row.tokens, 1)));
  const settle = pos(row.settle, 0);
  const base = pos(row.base, 0);
  const holding = new Set();
  const queue = [];
  let since = null;
  let ready = -Infinity;

  const grant = () => {
    while (holding.size < tokens && queue.length) holding.add(queue.shift());
  };
  const drop = (id) => {
    holding.delete(id);
    const i = queue.indexOf(id);
    if (i >= 0) queue.splice(i, 1);
    grant();
  };

  return {
    want(id, now = 0) {
      if (since === null) since = now;
      if (!holding.has(id) && !queue.includes(id)) queue.push(id);
      grant();
      return holding.has(id);
    },
    drop,
    holds: (id) => holding.has(id),
    holders: () => [...holding],
    shot(id, now, you = {}, k = 1) {
      if (since === null) since = now;
      if (!holding.has(id) || now - since < settle || now < ready) return 'miss';
      ready = now + waitFor(base, you) * (pos(k, 0) > 0 ? k : 1);
      // the token passes on, so the pressure comes from more than one gun
      if (queue.length) {
        holding.delete(id);
        queue.push(id);
        grant();
      }
      return 'hit';
    },
    fresh(now = 0) {
      since = now;
      ready = -Infinity;
    },
  };
}
