// The arrival readied under the page's cover (../module.js's prepare), or given up. Its steps (the
// ground in under the strike and its plough, the plan, the hull adopted and compiled) share one time
// between them, WITHIN, not a time each, so the cover never waits on an arrival longer than that. A
// step that is still running when the time is up, that fails or that gives nothing gives up the whole
// arrival, and so does the world being let go between steps (`alive`). The flight then starts as it
// always has, at ARRIVE, and the console is told why once a visit.
// Pure: the timers are the caller's.
//
//   WITHIN → ms: all the steps together wait at most this
//   readyArrival(steps, { within, wait, log, alive, progress, from, to }) → Promise<value of the last
//     step | null>
//     steps: [{ name, run: (got, signal) → value | Promise<value> }], run in order, each handed what
//       the one before gave, and a signal that aborts once it is settled (a step that loops stops on it)
//     wait(ms, signal) → Promise that settles after ms (setTimeout's, for the page), its timer
//       cleared once `signal` aborts: the time is let go as soon as it is settled
//     log(text): told once a visit, when it gives up
//     alive() → whether the world is still wanted, checked between steps (as the module's on())
//     progress(k, what): told as each step ends, k from `from` to `to` (the loader's share for the
//       arrival, so it never goes back)
//   givenUp() → why the arrival was last given up, or null (for the checks)

export const WITHIN = 4000;

const TIMED_OUT = Symbol('timed out');
let said = false;
let why = null;

export const givenUp = () => why;
// (for the tests: the once-a-visit log said again)
export const forgetGivenUp = () => {
  said = false;
  why = null;
};

const waitFor = (ms, signal) =>
  new Promise((done) => {
    const id = setTimeout(done, ms);
    signal?.addEventListener('abort', () => clearTimeout(id), { once: true });
  });

export async function readyArrival(steps, opts = {}) {
  const stop = new AbortController();
  try {
    return await ready(steps, opts, stop.signal);
  } finally {
    stop.abort();
  }
}

async function ready(steps, { within = WITHIN, wait = waitFor, log = (t) => console.info(t), alive = () => true, progress = null, from = 0, to = 1 }, signal) {
  // (one time for all of them: each step races what is left of it)
  let over = false;
  const out = wait(within, signal).then(() => {
    over = true;
    return TIMED_OUT;
  });
  const give = (reason) => {
    why = reason;
    if (!said) {
      said = true;
      log(`The arrival was skipped: ${reason}. The flight starts as it always has.`);
    }
    return null;
  };
  let got = null;
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    if (!alive()) return give('the world was let go');
    if (over) return give(`the arrival took over ${within} ms, at ${step.name}`);
    let r;
    try {
      r = await Promise.race([Promise.resolve().then(() => step.run(got, signal)), out]);
    } catch (e) {
      return give(`${step.name} failed: ${e?.message ?? e}`);
    }
    if (r === TIMED_OUT) return give(`the arrival took over ${within} ms, at ${step.name}`);
    if (r == null) return give(`${step.name} gave nothing`);
    got = r;
    progress?.(from + ((to - from) * (i + 1)) / steps.length, step.name);
  }
  if (!alive()) return give('the world was let go');
  why = null;
  return got;
}
