// Work on the sky and hull overlaps planning and ground streaming. A progress
// report never gives control to the pilot. Only a successful draw can do that.
const WEIGHT = { landing: 15, sky: 40, ground: 15, hull: 10, shaders: 15, draw: 5 };

// A blocking driver compile suspends both the loader and the animation.
// Count only time when the browser can give the loader another frame.
// The normal frame helper also wakes in background tabs after 100 ms.
export function loadingClock(now = () => performance.now()) {
  let last = now(), elapsed = 0;
  return () => {
    const t = now();
    elapsed += Math.min(1000, Math.max(0, t - last));
    last = t;
    return elapsed;
  };
}

export async function arrivalWait(ms, signal, frame, alive, now = loadingClock()) {
  while (!signal.aborted && alive() && now() < ms) await frame();
}

// The large ship's landing and fighter launch depend on the real model's
// bounds and bay. A substitute hull cannot be used for either camera.
export async function requireHull(whole, { frame, alive, now = loadingClock() }) {
  let loaded = null;
  Promise.resolve(whole).then((ok) => (loaded = ok === true), () => (loaded = false));
  const start = now();
  while (alive()) {
    if (loaded) return;
    if (loaded === false || now() - start >= 90000) throw new Error('The Star Destroyer could not be loaded');
    await frame();
  }
}

export function revealProgress(onProgress) {
  const shares = {};
  return (part, fraction, label = part) => {
    const k = Math.min(1, Math.max(0, fraction));
    if (!Number.isFinite(k) || k <= shares[part]) return;
    shares[part] = k;
    const sum = Object.entries(shares).reduce((s, [key, value]) => s + WEIGHT[key] * value, 0);
    onProgress?.(sum / 100, label);
  };
}

// The optional full-detail hull can use its already compiled stand-in on a
// slow connection. A missing ground or sky would leave the pilot flying blind.
const DETAIL_WAIT = 15000;
const SKY_WAIT = 90000;

export async function firstView({ hosted, ground, hull, prepare, draw, frame, report, alive, now = () => performance.now() }) {
  let floor = null, dressed = false, error = null;
  const start = now();
  let stage = null, advanced = start;
  ground.then((ok) => (floor = ok), (err) => (error = err));
  Promise.resolve(hull).then(() => (dressed = true), () => (dressed = true));
  while (alive()) {
    const failure = error || hosted.failed();
    if (failure) throw failure;
    if (floor === false) throw new Error('The ground did not load in time');
    const sky = hosted.loaded();
    const t = now();
    const waited = t - start;
    // A cold shader compile can block the entire browser thread. A new
    // material or phase earns its own window, even after a tab was hidden.
    if (stage !== hosted.stage()) {
      stage = hosted.stage();
      advanced = t;
    }
    if (!sky && t - advanced >= SKY_WAIT) throw new Error(`Astra timed out during ${stage}`);
    if (!dressed && waited >= DETAIL_WAIT) {
      console.info('The full ship model is still loading. Using the flight model.');
      dressed = true;
    }
    report('sky', sky ? 1 : hosted.progress(), stage);
    if (dressed) report('hull', 1, 'Ship ready');
    if (floor) report('ground', 1, 'Ground ready');
    if (sky && floor && dressed) break;
    await frame();
  }
  if (!alive()) return;
  await prepare((k, step) => report('shaders', k, step));
  if (!alive()) return;
  report('shaders', 1, 'First draw');
  await draw();
  if (!alive()) return;
  if (!hosted.drawn()) throw new Error('Astra could not draw the planet');
  report('draw', 1);
}
