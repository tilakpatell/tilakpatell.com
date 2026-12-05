// A world's year by how far out it goes round its star: Kepler's, the period
// as the distance to the one and a half. It is the generated worlds' own law
// (expanse/gen/orbits.js's revsFor, which the generator keeps; a test holds
// the two together), written here so the hand-made worlds' systems
// (universe/systems.js) can read it without the generator. Pure.
//
// YEAR_CYCLE (seconds: the shared clock's cycle), YEAR_K (turns a cycle at 1,000 out)
// revsAt(out) → whole turns a cycle (at least 1); nearer in, more
// yearAt(out) → seconds a turn, by the law itself (not rounded to whole turns)

export const YEAR_CYCLE = 65536;
export const YEAR_K = 4;
export const revsAt = (out) => Math.max(1, Math.round(YEAR_K * Math.pow(1000 / out, 1.5)));
export const yearAt = (out) => YEAR_CYCLE / (YEAR_K * Math.pow(1000 / out, 1.5));
