// What the map's first view will want, fetched and made behind its loading
// page rather than in the seconds after it lifts. The owner, 2026-12-15:
// "Dont load in until EVERYTHING is loaded". Measured on the built site
// (scripts/reveal-check.mjs), the map's first fifteen seconds still fetched
// the Meshy props (meshyProps.js's warmProps, waited till the first frame),
// the fleet's hulls (glbFleet.js, each on the first ship of its kind), the
// Basis transcoder and its WASM, and a lazy chunk, each parsed, uploaded and
// linked in a frame of its own. Here each is started at once, behind the
// veil (and the stations' hull sets, lib/three/hull/materials.js), and the
// prepare waits for them all, but never longer than `ms`: a
// slow network must never trap a visitor behind the loading page, so a
// timeout lifts it anyway and says so (console.info, '[reveal] …').
//
// startAhead(jobs, { ms, onStep, log, timer }) → Promise<{ late: string[] }>
//   jobs: [[name, () => Promise], …]; each started at once, a throw or a
//   rejection counted as settled (what failed falls back as it always has)
//   onStep(f): 0…1, each job's share as it settles
//   late: the names still coming when `ms` ran out (empty when all came)

// (45 s: the stations' 4K hull sets alone are about 80 MB, 32 s on a 20 Mbit line)
export const AHEAD_MS = 45000;

export function startAhead(jobs, { ms = AHEAD_MS, onStep = null, log = (m) => console.info(m), timer = setTimeout, clear = clearTimeout } = {}) {
  const list = jobs.filter(([, run]) => typeof run === 'function');
  if (!list.length) {
    onStep?.(1);
    return Promise.resolve({ late: [] });
  }
  const pending = new Set(list.map(([name]) => name));
  let settled = 0;
  onStep?.(0);
  const all = Promise.all(
    list.map(([name, run]) => {
      let p;
      try {
        p = Promise.resolve(run());
      } catch {
        p = Promise.resolve();
      }
      return p
        .catch(() => {})
        .then(() => {
          pending.delete(name);
          settled += 1;
          onStep?.(settled / list.length);
        });
    }),
  );
  return new Promise((resolve) => {
    const t = timer(() => {
      const late = [...pending];
      log?.(`[reveal] start-ahead timed out after ${ms} ms, lifting with ${late.join(', ')} still coming`);
      resolve({ late });
    }, ms);
    all.then(() => {
      clear(t);
      resolve({ late: [] });
    });
  });
}
