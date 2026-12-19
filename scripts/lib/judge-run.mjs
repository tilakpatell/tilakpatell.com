import path from 'node:path';
// The photoreal judge's run, the parts that need no browser: the size a
// survey draws at, the shots a world gets, and when a placed camera has
// settled. Pure; tested in judge-run.test.mjs. scripts/astra-judge.mjs
// drives a page with these, scripts/astra-judge-measure.mjs and
// scripts/astra-judge-sheet.mjs read what it wrote.

/** The survey's size: small enough for software GL to draw 690 shots. A measurement, never a proof frame. */
export const DIAGNOSTIC = Object.freeze({ width: 512, height: 288 });
/** The owner's size for a proof frame. */
export const NATIVE = Object.freeze({ width: 3840, height: 2160 });

/**
 * `--minutes n`: whether a new world may start, n minutes after the run began. A desktop script is stopped at 40
 * minutes, so a long survey starts no world past its budget, writes what it reached, and the next run resumes with
 * `--keep`. No budget (null, 0 or absent) is no limit.
 */
export function mayStart(startMs, nowMs, minutes) {
  if (minutes == null || minutes === '') return true;
  const m = Number(minutes);
  if (!Number.isFinite(m) || m < 0) throw new Error(`--minutes wants a number of minutes, 0 for no limit; got "${minutes}"`);
  return m === 0 || nowMs - startMs < m * 60000;
}

/** `--size WxH` as { width, height }; the diagnostic size when it is not given. */
export function parseSize(text) {
  if (text === undefined) return { ...DIAGNOSTIC };
  const m = /^(\d+)x(\d+)$/i.exec(text);
  const width = Number(m?.[1]), height = Number(m?.[2]);
  if (!m || width < 16 || height < 16 || width > 16384 || height > 16384) throw new Error(`--size wants WxH in whole pixels, 16 to 16384 a side (512x288, 3840x2160); got "${text}"`);
  return { width, height };
}

/** `--frames n`: the frames drawn after a camera is placed before the capture; 3 when it is not given. */
export function parseFrames(text) {
  if (text === undefined) return 3;
  const n = Number(text);
  if (text === '' || !Number.isInteger(n) || n < 1) throw new Error(`--frames wants a whole number of frames, 1 or more; got "${text}"`);
  return n;
}

/** What a size is called wherever a picture of it is shown: native 4K only at 3840 x 2160 or more. */
export function sizeLabel(size) {
  const [width, height] = Array.isArray(size) ? size : [size?.width ?? DIAGNOSTIC.width, size?.height ?? DIAGNOSTIC.height];
  return width >= NATIVE.width && height >= NATIVE.height ? `native 4K, ${width} x ${height}` : `diagnostic size, ${width} x ${height} (a measurement, not a proof frame)`;
}

/**
 * Whether a placed camera has settled: `frames` more frames drawn than
 * `start` (the page's count when the camera was placed), and over the
 * ground (`ground`) the terrain's tiles ready too. `judge` is the page's
 * window.judge ({ frames, terrain }).
 */
export function isSettled(judge, start, ground, frames) {
  return !!judge && judge.frames >= start + frames && (!ground || judge.terrain !== false);
}

/**
 * The same test as an expression the page evaluates. Everything it reads
 * is written into it: a predicate that names one of the driver's variables
 * throws in the page, and a wait that throws must not be read as settled.
 */
export function settleExpression(start, ground, frames) {
  if (!Number.isInteger(start) || start < 0) throw new Error(`settle: start must be the page's frame count, got ${start}`);
  if (!Number.isInteger(frames) || frames < 1) throw new Error(`settle: frames must be a whole number, 1 or more, got ${frames}`);
  return `(${isSettled})(window.judge, ${start}, ${!!ground}, ${frames})`;
}

/** How long a settle may take: three minutes at the diagnostic size, longer in step with the pixels software GL has to draw. */
export function settleLimitMs({ width, height }) {
  return 180000 * Math.max(1, (width * height) / (DIAGNOSTIC.width * DIAGNOSTIC.height));
}

export const VIEWS = ['orbit', 'high', 'low', 'foot'];
export const TIMES = ['dawn', 'noon', 'dusk', 'night'];

/**
 * A world's shots, in the order they are taken: every view at every time on
 * Ultra, the views at noon on Low, then the shimmer triple at 2 km noon: a
 * frame, the same camera a few frames later (`again`: not placed again, so
 * what changes is what moves by itself, wind and water), and a turn of
 * 0.23 degrees. A giant has no ground: orbit and high alone, no shimmer.
 */
export function plan(giant) {
  const views = VIEWS.filter((v) => !giant || v === 'orbit' || v === 'high');
  return [
    ...views.flatMap((view) => TIMES.map((time) => ({ quality: 'ultra', view, time }))),
    ...views.map((view) => ({ quality: 'low', view, time: 'noon' })),
    ...(giant ? [] : [
      { quality: 'ultra', view: 'low', time: 'noon', name: 'shimmer-a' },
      { quality: 'ultra', view: 'low', time: 'noon', name: 'shimmer-still', again: true },
      { quality: 'ultra', view: 'low', time: 'noon', heading: 0.004, name: 'shimmer-moved' },
    ]),
  ];
}

/**
 * The water's own views (the water lane's proof, scripts/astra-water-proof.mjs): from orbit, from
 * 1 km over the sea looking at the coast, from 20 m over the shallows looking at the shore, and on
 * the beach at eye height looking out to sea. The coast is found by the host (host.js's `coast`).
 * Every view at noon on Ultra then on Low (the same picture, made to run), and the sea and the
 * beach again at dusk on Ultra, for the sky in the water.
 */
export const WATER_VIEWS = ['orbit', 'coast-1km', 'sea-20m', 'beach'];
export function waterPlan() {
  return [
    ...WATER_VIEWS.map((view) => ({ quality: 'ultra', view, time: 'noon' })),
    ...WATER_VIEWS.map((view) => ({ quality: 'low', view, time: 'noon' })),
    { quality: 'ultra', view: 'sea-20m', time: 'dusk' },
    { quality: 'ultra', view: 'beach', time: 'dusk' },
  ];
}

/**
 * A folder named on the command line: under `root` when relative, as given when absolute. `join` would double an
 * absolute one (run 49830870904 on the desktop's Windows runner: `subject\\C:\\…\\subject\\lab\\…`). `paths` is
 * `node:path` (its `win32` in the test).
 */
export function dirOf(root, dir, paths = path) {
  return paths.resolve(root, dir);
}

/** A shot the measures may read: captured, and not captured before its camera settled. */
export function usable(shot) {
  return !!shot.ok && shot.settled !== false;
}

/** The lanes a fault is sent to (the session of 2026-12-15): who owns what a measure found. */
export const LANES = Object.freeze({
  ground: 'ground (shape, rock and soil, the ground\u2019s own light)',
  cover: 'cover (plants, trees, what grows on the ground)',
  'clouds-air': 'clouds and air (haze, scattering, the limb, a giant\u2019s decks)',
  sea: 'sea',
  lava: 'lava',
  weather: 'weather',
});
const VEG = new Set(['forest', 'jungle', 'grassland', 'tundra', 'temperate']);

/**
 * Who owns a measure's fault, by the measure, the view, the world's type and
 * whether it has air. Colour seen through kilometres of air (60 km, 2 km,
 * orbit) is the air's on a world that has any; on foot it is the ground's
 * or what grows on it. Low against Ultra goes to whoever owns that view's
 * colour: each lane keeps its own part the same picture on every level.
 */
export function owner(measure, view, type, air = true) {
  if (type === 'gas giant') return 'clouds-air';
  if (measure === 'low-vs-ultra') return owner('colour', view, type, air);
  if (measure === 'aerial') return air ? 'clouds-air' : 'ground';
  if (measure === 'holes') return 'ground';
  if (measure === 'silhouette' || measure === 'scale') return 'cover';
  if (measure === 'shimmer') return VEG.has(type) ? 'cover' : 'ground';
  if (measure === 'clipping' || measure === 'banding') return view === 'orbit' && air ? 'clouds-air' : 'ground';
  if (measure === 'repetition' || measure === 'straight') return view === 'foot' && VEG.has(type) ? 'cover' : 'ground';
  // colour
  if (type === 'ocean') return 'sea';
  if (type === 'volcanic') return 'lava';
  if (view !== 'foot' && air) return 'clouds-air';
  return VEG.has(type) ? 'cover' : 'ground';
}

/**
 * Whether the visitor switch may flip: only when every world of the list was
 * measured whole (every planned shot captured and settled) and no fault is
 * high. `worlds` is the list's ids, `records` each measured world's
 * { id, planned, usable } shot counts, `faults` the ranked faults.
 */
export function verdict(worlds, records, faults) {
  const whole = records.filter((r) => r.planned > 0 && r.usable === r.planned).map((r) => r.id);
  const part = records.filter((r) => !whole.includes(r.id)).map((r) => r.id);
  const notMeasured = worlds.filter((id) => !records.some((r) => r.id === id));
  const high = faults.filter((f) => f.severity === 'high').length;
  const complete = worlds.length > 0 && notMeasured.length === 0 && part.length === 0;
  const why = [];
  if (!complete) why.push(`the survey is partial: ${whole.length} of ${worlds.length} worlds measured whole`);
  if (high) why.push(`${high} high fault${high === 1 ? '' : 's'}`);
  return { complete, measured: whole, part, notMeasured, high, switchMayFlip: complete && high === 0, why: why.join('; ') || 'the survey is complete and reports no high fault' };
}

// The survey's own worlds: worlds.json less its `named` rows (a named world drawn as the site makes it), which are
// judged only when asked for by name, into their own folder, so the survey's verdict is always over the same list.
export const surveyWorlds = (worlds) => worlds.filter((w) => !w.named);
