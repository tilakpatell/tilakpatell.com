// A world's year by how far out it goes round its star: Kepler's, the period
// as the distance to the one and a half. It is the generated worlds' own law
// (expanse/gen/orbits.js's revsFor, which the generator keeps; a test holds
// the two together), written here so the hand-made worlds' systems
// (universe/systems.js) can read it without the generator. Pure.
//
// YEAR_CYCLE (seconds: the shared clock's cycle), YEAR_K (turns a cycle at 1,000 out)
// revsAt(out) → turns a cycle, in whole sixty-fourths (one at the least): the generator's
//   revsFor, its phase taken over sixty-four cycles (WORLD_CYCLE) so the law holds out to its edge
// yearAt(out) → seconds a turn, by the law itself (not rounded to whole turns)
//
// The hand-made worlds are thousands out from their stars, where the law
// makes a year of days: one turn a cycle at the least would hurry them all
// to eighteen hours. So they keep a longer cycle of their own, sixty-four of
// the shared one (still a power of two, so the phase stays exact), and go
// round a whole number of times in that.
// WORLD_CYCLE (seconds: 2^22, forty-eight and a half days)
// worldRevs(out) → whole turns a WORLD_CYCLE, by the same law (at least 1)
// worldYear(out) → seconds a turn, as it is flown: WORLD_CYCLE / worldRevs(out)
// worldTurn(out, t) → radians round at t on the shared clock: 0 at every cycle's start

export const YEAR_CYCLE = 65536;
export const YEAR_K = 4;
export const revsAt = (out) => Math.max(1, Math.round(YEAR_K * 64 * Math.pow(1000 / out, 1.5))) / 64;
export const yearAt = (out) => YEAR_CYCLE / (YEAR_K * Math.pow(1000 / out, 1.5));

export const WORLD_CYCLE = YEAR_CYCLE * 64;
export const worldRevs = (out) => Math.max(1, Math.round(((YEAR_K * WORLD_CYCLE) / YEAR_CYCLE) * Math.pow(1000 / out, 1.5)));
export const worldYear = (out) => WORLD_CYCLE / worldRevs(out);
// (only the fraction of a cycle matters, and dividing by a power of two is exact, so the angle
// keeps its precision however far the clock has run: orbits.js's turn)
export function worldTurn(out, t) {
  const f = t / WORLD_CYCLE;
  return 2 * Math.PI * worldRevs(out) * (f - Math.floor(f));
}
