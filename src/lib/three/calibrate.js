// How sharp a world can afford to be on this machine, found once while its
// loading screen is up rather than felt for frame by frame while it's played.
//
// lib/three/pace softens the picture when frames come late and sharpens it
// again when they don't: on a laptop that see-saws (and on the runtime each
// step was a canvas resize, which itself stalls). Here the world is drawn a
// dozen times at each of the pace's steps, sharpest first, each frame timed
// on the graphics chip (EXT_disjoint_timer_query_webgl2; without it, by
// waiting on a one-pixel read), and the sharpest step whose typical frame
// fits the budget is the one it starts at; the pace takes it as its ceiling
// and only ever steps down from it. The answer is kept for this graphics
// chip, this world and this screen (`tp-calibration`), so the next visit
// starts there with a short check instead of the whole walk down. It used
// to walk only down: one slow measure (a busy machine, a driver warming up)
// held a world soft on that chip for good. Now, after RETRY.visits visits
// kept at the same step, or RETRY.days since it was first kept there, the
// next visit's walk starts a step sharper (`startOf`), measured as ever; if
// that step doesn't fit, the walk comes back down and the count begins again
// (`keptNext`). A level kept before the retry (a bare number) is tried a step
// sharper once.
//
// pickLevel(samples: [{ level, ms }], budget) → level   (pure)
// gpuTimer(gl) → { measure(fn) → Promise<ms | null>, dispose() } | null
// calibrate({ renderer, draw, setLevel, levels, budget, frames, frame, alive, start, clock, deadline }) → Promise<level>:
//   a step left after EARLY frames past FAR × budget, the walk stopped at `deadline` ms (DEADLINE)
// frameTime({ renderer, draw, frames, frame, alive }) → Promise<ms | null>: the typical frame of the picture as
//   it is, timed the same way and nothing moved, for a level that takes no calibrated step (High and Ultra:
//   lib/device's holdMeasured reads from it whether the chip carries the level its name earned)
// recall(key, now) → the level to start from | null; remember(key, level, now); calibrationKey(renderer, id, w, h) → string
// startOf(kept, now) → level | null; keptNext(kept, level, now) → kept   (pure; kept is { l, n, at })

import { nextFrame } from './gpuWork';

export const BUDGET = 12; // ms of the graphics chip's time a frame, under a 60 Hz beat with room to spare
const KEY = 'tp-calibration';
// visits at one step, or days since it was first kept, before a step sharper is tried again
export const RETRY = { visits: 3, days: 7 };
const DAY = 86400000;

const due = (kept, now) => kept.l > 0 && (kept.n >= RETRY.visits || now - kept.at >= RETRY.days * DAY);

// The step a visit's walk starts from: the one kept, or a step sharper when it's due.
export const startOf = (kept, now) => (kept ? (due(kept, now) ? kept.l - 1 : kept.l) : null);

// What's kept after a visit measured `level`: the count goes on at the same
// step, and begins again at a new one, or where a retry was due (it was tried
// and the walk came back to where it was).
export function keptNext(kept, level, now) {
  if (!kept || kept.l !== level || due(kept, now)) return { l: level, n: 1, at: now };
  return { l: level, n: kept.n + 1, at: kept.at };
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : Infinity;
};

// The sharpest level whose frames' median fits the budget; the softest
// level measured when none does.
export function pickLevel(samples, budget = BUDGET) {
  const by = new Map();
  for (const { level, ms } of samples) {
    if (!Number.isFinite(ms)) continue;
    if (!by.has(level)) by.set(level, []);
    by.get(level).push(ms);
  }
  const levels = [...by.keys()].sort((a, b) => a - b);
  for (const l of levels) if (median(by.get(l)) <= budget) return l;
  return levels.length ? levels[levels.length - 1] : 0;
}

// Frames timed on the graphics chip. A query's answer comes a few frames
// later; it's asked for once a frame, never waited on.
export function gpuTimer(gl, { frame = nextFrame, cap = 30 } = {}) {
  const ext = gl?.getExtension?.('EXT_disjoint_timer_query_webgl2');
  if (!ext || typeof gl.createQuery !== 'function') return null;
  return {
    async measure(fn) {
      const q = gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      try {
        fn();
      } finally {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
      }
      for (let i = 0; i < cap; i++) {
        await frame();
        if (gl.isContextLost()) break;
        if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) continue;
        const ok = !gl.getParameter(ext.GPU_DISJOINT_EXT);
        const ns = gl.getQueryParameter(q, gl.QUERY_RESULT);
        gl.deleteQuery(q);
        return ok ? ns / 1e6 : null;
      }
      gl.deleteQuery(q);
      return null;
    },
    dispose() {},
  };
}

// (without a timer: the draw and a one-pixel read, which waits for the chip
// to finish it; only ever while the loading screen is up)
const px = new Uint8Array(4);
const waited = (gl, fn) => {
  const t0 = performance.now();
  fn();
  try {
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  } catch {
    // (a lost context: the time's still something)
  }
  return performance.now() - t0;
};

// `frames` draws timed, after a couple that are not (the size's buffers
// made, whatever's left sent)
// (`enough(times)`: whether what's timed so far already answers, so the rest
// of the step's frames needn't be drawn)
async function timed(gl, timer, { draw, frames, frame, alive, enough = () => false }) {
  for (let i = 0; i < 2 && alive(); i++) {
    draw();
    await frame();
  }
  const times = [];
  for (let i = 0; i < frames && alive(); i++) {
    const ms = timer ? await timer.measure(draw) : waited(gl, draw);
    if (ms != null) times.push(ms);
    if (!timer) await frame();
    if (enough(times)) break;
  }
  return times;
}

export async function frameTime({ renderer, draw, frames = 12, frame = nextFrame, alive = () => true }) {
  let gl = null;
  try {
    gl = renderer.getContext();
  } catch {
    return null;
  }
  const times = await timed(gl, gpuTimer(gl, { frame }), { draw, frames, frame, alive });
  return times.length ? median(times) : null;
}

// A step is left after EARLY frames whose typical one is past FAR times the
// budget: it can't fit, and a software renderer's frame takes seconds. The
// whole walk stops at DEADLINE ms, and if nothing measured fits by then it
// starts at the softest step (lib/three/pace sharpens it as frames allow).
export const EARLY = 3;
export const FAR = 3;
export const DEADLINE = 8000;
const clockNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export async function calibrate({ renderer, draw, setLevel, levels = [0, 1, 2, 3, 4], budget = BUDGET, frames = 12, frame = nextFrame, alive = () => true, start = 0, clock = clockNow, deadline = DEADLINE }) {
  let gl = null;
  try {
    gl = renderer.getContext();
  } catch {
    return levels[0];
  }
  const timer = gpuTimer(gl, { frame });
  const samples = [];
  const t0 = clock();
  const late = () => clock() - t0 >= deadline;
  const walk = levels.filter((l) => l >= start);
  const enough = (times) => late() || (times.length >= EARLY && median(times) > FAR * budget);
  for (const level of walk) {
    if (!alive()) break;
    setLevel(level);
    const times = await timed(gl, timer, { draw, frames, frame, alive, enough });
    for (const ms of times) samples.push({ level, ms });
    if (times.length && median(times) <= budget) break; // (sharpest that fits: the softer ones needn't be tried)
    if (late()) return walk.at(-1) ?? levels[0]; // (out of time with nothing that fits: the softest step)
  }
  return pickLevel(samples, budget);
}

export const calibrationKey = (renderer, id, w, h) => {
  let chip = '';
  try {
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    chip = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
  } catch {
    chip = '';
  }
  // (the screen in steps of 256 px, and its pixel ratio: what the frame's cost follows)
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  return `${chip}|${id}|${Math.round(w / 256)}x${Math.round(h / 256)}@${dpr}`;
};

const read = () => {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
};
// (a bare number is a level kept before the retry: its age unknown, so due)
const keptOf = (v) => (Number.isInteger(v) ? { l: v, n: 1, at: 0 } : v && Number.isInteger(v.l) ? { l: v.l, n: Number(v.n) || 1, at: Number(v.at) || 0 } : null);
export const recall = (key, now = Date.now()) => startOf(keptOf(read()[key]), now);
export const remember = (key, level, now = Date.now()) => {
  try {
    const all = read();
    globalThis.localStorage?.setItem(KEY, JSON.stringify({ ...all, [key]: keptNext(keptOf(all[key]), level, now) }));
  } catch {
    // (storage unavailable: it's measured again next time)
  }
};
