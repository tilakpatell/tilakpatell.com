// Whether a chip whose name says nothing has room for Ultra, from what it
// measurably does with High's own picture. Safari calls every Mac's chip
// "Apple GPU" and Firefox rounds names off, so lib/gpuGrade has no score for
// them and Auto holds them at High (lib/device's AUTO_UNGRADED: never Ultra
// on a guess). An M1 and an M3 Max then look alike. This tells them apart
// without the name: a few frames of the universe map or the planet flight,
// each timed from the start of its work to the chip having caught up with
// it (a one-pixel read on WebGL, the queue's own word on WebGPU: the caller
// passes the wait in), so the display's beat is not in the number.
//
// The rule (pure): a run is the median of a world's timed frames. A chip is
// raised when its last `runs` runs, on this screen, each within `days`, all
// came in under the line: `share` of a 60 Hz frame. Ultra's rows ask for
// more than High's of the same picture (1.44 times the pixels on a 1×
// screen, eight samples for four, a shadow map of four times the texels,
// twice the grass and the terrain's detail), so a chip is raised only where
// High leaves it more than two thirds of the frame. That share is reasoned
// from the rows, not measured on a chip: the readout (runtime/readout.js)
// shows a chip's runs, and the line moves when real ones are in.
//
// A raise is Auto's alone and gives way to everything that holds a chip
// down: the renderer tier's hold, and the cap a chip earns by struggling at
// Ultra (lib/device's capDetail), which is kept for that chip and puts it
// back at High for good.
//
// HEADROOM, HEADROOM_KEY, WORLDS
// lineMs() → the line a run must come under
// noteRun(kept, { chip, screen, world, ms, at }) → kept   (pure)
// raises(kept, { chip, screen, now }) → boolean   (pure)
// readHeadroom(storage) → kept | null;  keepHeadroom(kept, storage)
// wanted({ mode, tier, phone, detail, score }) → whether this visit's frames are timed   (pure)
// createSampler({ now, wait, onRun, ... }) → { frame(t, { world, ok }) }

export const HEADROOM_KEY = 'tp-headroom';
export const HEADROOM = Object.freeze({
  budgetMs: 1000 / 60,
  share: 0.3, // _source: this file, reasoned from lib/device's and lib/budgets' Ultra rows against High's; not measured
  frames: 8, // timed frames a run
  every: 20, // frames between two timed ones: a timed frame waits on the chip
  after: 8000, // ms of a world's frames before the first: its arrival is not its pace
  runs: 2, // runs under the line before a raise
  kept: 4, // runs kept
  days: 30, // a run older than this says nothing of the chip today
});
// the worlds whose picture Ultra is for: the universe map and the planet flight
export const WORLDS = Object.freeze(['universe', 'flight']);
const DAY = 86400000;

export const lineMs = (h = HEADROOM) => h.budgetMs * h.share;

export const median = (xs) => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const same = (kept, chip, screen) => Boolean(kept) && kept.chip === chip && kept.screen === screen;

// A run kept for its chip and screen; another chip or screen starts afresh
// (a new card, an external monitor: what the frame cost follows).
export function noteRun(kept, { chip = '', screen = '', world = '', ms, at = Date.now() } = {}, h = HEADROOM) {
  if (!Number.isFinite(ms) || ms <= 0 || !WORLDS.includes(world)) return kept ?? null;
  const runs = same(kept, chip, screen) && Array.isArray(kept.runs) ? kept.runs : [];
  return { chip, screen, runs: [...runs, { world, ms: Math.round(ms * 100) / 100, at }].slice(-h.kept) };
}

export function raises(kept, { chip = '', screen = '', now = Date.now() } = {}, h = HEADROOM) {
  if (!same(kept, chip, screen) || !Array.isArray(kept.runs)) return false;
  const last = kept.runs.slice(-h.runs);
  if (last.length < h.runs) return false;
  const line = lineMs(h);
  return last.every((r) => Number.isFinite(r?.ms) && r.ms > 0 && r.ms <= line && now - (Number(r.at) || 0) <= h.days * DAY);
}

const pageStorage = () => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export function readHeadroom(storage = pageStorage()) {
  try {
    const kept = JSON.parse(storage?.getItem(HEADROOM_KEY) ?? 'null');
    return kept && typeof kept.chip === 'string' && Array.isArray(kept.runs) ? kept : null;
  } catch {
    return null;
  }
}

export function keepHeadroom(kept, storage = pageStorage()) {
  try {
    if (kept) storage?.setItem(HEADROOM_KEY, JSON.stringify(kept));
  } catch {
    /* storage unavailable: measured again next visit */
  }
}

// Whether a visit's frames are timed at all: Auto's own High on a laptop or
// desktop whose chip has no score. A level picked by hand, a graded chip, a
// phone, a held or weak chip and a chip already raised are never timed.
export const wanted = ({ mode = 'auto', tier = null, phone = false, detail = null, score = null } = {}) => mode === 'auto' && tier === 'high' && !phone && detail === 'high' && !Number.isFinite(score);

// The screen a run was measured on: its size in steps of 256 px and its
// pixel ratio (lib/three/calibrate's key has the same).
export const screenKey = (w = 0, h = 0, dpr = 1) => `${Math.round(w / 256)}x${Math.round(h / 256)}@${dpr}`;

// One run a world: `frame(t, { world, ok })` is called at the start of each
// frame's work, before its draw. After `after` ms of a world's frames, every
// `every`th frame is timed: `wait()` is asked once the frame's own task is
// done (a microtask: its draws are sent by then) and resolves when the chip
// has caught up. `ok` false (loading, hidden, not a world that counts) times
// nothing and starts the world's count again.
export function createSampler({ now = () => performance.now(), wait, onRun, later = (fn) => queueMicrotask(fn), worlds = WORLDS, h = HEADROOM } = {}) {
  let world = null;
  let since = null;
  let n = 0;
  let times = [];
  let done = false;
  let pending = false;
  const begin = (id, t) => {
    world = id;
    since = t;
    n = 0;
    times = [];
    done = false;
    pending = false;
  };
  return {
    get world() {
      return world;
    },
    get done() {
      return done;
    },
    frame(t, { world: id = null, ok = true } = {}) {
      if (!ok || !worlds.includes(id)) {
        world = null;
        return;
      }
      if (id !== world) begin(id, t);
      if (done || pending || t - since < h.after) return;
      n += 1;
      if (n % h.every !== 0) return;
      pending = true;
      const of = world;
      const t0 = now();
      later(async () => {
        let ms = null;
        try {
          if ((await wait()) !== false) ms = now() - t0;
        } catch {
          ms = null;
        }
        // (the world left meanwhile: its frames are not this one's)
        if (of !== world || done) return;
        pending = false;
        if (ms == null) {
          // (no way to wait on this chip: nothing is measured here)
          done = true;
          return;
        }
        times.push(ms);
        if (times.length < h.frames) return;
        done = true;
        onRun?.({ world: of, ms: median(times) });
      });
    },
  };
}
