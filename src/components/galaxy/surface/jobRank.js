// What free roam's jobs pay besides the wallet (the jobs' design named
// standing, war points and rank as not done): your standing on a world, by
// the jobs you have done there, and a point for your side where a job's
// foes were the war's holder's. Pure, tested; the page keeps the count and
// pays (pages/GalaxySurface.jsx), the board says where you stand (JobBoard.jsx).
//
//   JOBS_KEY: { [world]: jobs done there }, only ever counted up
//   readJobs(raw, world) → the count; keptJobs(all, world) → the record with one more
//   standingOf(n) → { rank, name, more, next: { name, left } | null }
//     (`more`: how many of the wallet's jobDone every job there pays on top)
//   paysOf(job, n) → how many jobDone a job pays at that count
//   warPointsOf(job, effects) → the points a job done adds for your side
//     (the war's own, hundredths of a system's control: one, an intercept's)

export const JOBS_KEY = 'tp-galaxy-jobs';

// (a world's ladder: the name, the jobs it takes, what every job pays on top)
export const STANDING = [
  { at: 0, name: 'Stranger', more: 0 },
  { at: 3, name: 'Hired hand', more: 1 },
  { at: 10, name: 'Trusted', more: 2 },
  { at: 25, name: 'Known all over', more: 3 },
];
export const WAR_POINTS = 1;

const count = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const record = (raw) => (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {});
export const readJobs = (raw, world) => count(record(raw)[world]);
export const keptJobs = (all, world) => ({ ...record(all), [world]: readJobs(all, world) + 1 });

export function standingOf(n) {
  const done = count(n);
  let rank = 0;
  for (let i = 0; i < STANDING.length; i++) if (done >= STANDING[i].at) rank = i;
  const up = STANDING[rank + 1];
  return { rank, name: STANDING[rank].name, more: STANDING[rank].more, next: up ? { name: up.name, left: up.at - done } : null };
}

export const paysOf = (job, n) => Math.max(1, count(job?.pay)) + standingOf(n).more;

// (a job against the war's holder, done by someone sworn against them)
export const warPointsOf = (job, effects) => (job?.war && effects?.side && effects.owner && effects.owner !== effects.side ? WAR_POINTS : 0);
