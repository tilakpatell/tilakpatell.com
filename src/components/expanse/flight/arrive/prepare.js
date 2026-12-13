// The arrival readied under the page's cover (../module.js's prepare), or given up: every step it
// waits on (the ground in under the strike and its plough, the plan, the hull) has its own time, and
// any one that runs out, or fails, gives up the whole arrival. The flight then starts as it always
// has, at ARRIVE, and the console is told once a visit why. The cover never waits on an arrival
// longer than its steps' times together.
// Pure: the timers are the caller's.
//
//   STEP_MS → { ground, plan, hull }: ms at most each step waits
//   readyArrival(steps, { wait, log }) → Promise<value of the last step | null>
//     steps: [{ name, run: (got) → value | Promise<value>, ms }], run in order, each handed what the
//       one before gave; a step that gives null or undefined gives up too
//     wait(ms) → Promise that settles after ms (setTimeout's, for the page)
//     log(text): told once, when it gives up
//   givenUp() → the reason the arrival was last given up, or null (for the checks)

export const STEP_MS = { ground: 4000, plan: 1500, hull: 3000 };

const TIMED_OUT = Symbol('timed out');
let said = false;
let why = null;

export const givenUp = () => why;
// (for the tests: the once-a-visit log said again)
export const forgetGivenUp = () => {
  said = false;
  why = null;
};

const waitFor = (ms) => new Promise((done) => setTimeout(done, ms));

export async function readyArrival(steps, { wait = waitFor, log = (t) => console.info(t) } = {}) {
  let got = null;
  for (const step of steps) {
    let out;
    try {
      out = await Promise.race([Promise.resolve().then(() => step.run(got)), wait(step.ms).then(() => TIMED_OUT)]);
    } catch (e) {
      out = { failed: e };
    }
    const reason = out === TIMED_OUT ? `${step.name} took over ${step.ms} ms` : out?.failed ? `${step.name} failed: ${out.failed?.message ?? out.failed}` : out == null ? `${step.name} gave nothing` : null;
    if (reason) {
      why = reason;
      if (!said) {
        said = true;
        log(`The arrival was skipped: ${reason}. The flight starts as it always has.`);
      }
      return null;
    }
    got = out;
  }
  why = null;
  return got;
}
