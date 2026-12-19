// What this device can afford, decided once so every scene, game and world
// fits it the same way. Phones have less to draw with (a smaller graphics
// chip, sharing memory with everything else, throttled when warm), less room
// to keep things in, and often a metered connection, so they start lower and
// ask before a world downloads a lot.
//
//   tier      'high' (a desktop or laptop with a graphics chip), 'mid' (a
//             phone or tablet, or a small or low-memory computer) or 'low'
//             (software WebGL, an older or budget phone, very little memory)
//   phone     a phone or tablet
//   saveData  the visitor asked for less data (Data Saver, Low Data Mode),
//             or the connection is 2G
//   memory    GB of memory, where the browser says (Chrome-based only)
//   why       what pulled the tier down: 'phone', 'memory', 'cores', 'gpu',
//             'software', 'screen'
//   grade     how strong a desktop's graphics chip is, from its name
//             (lib/gpuGrade): 'ultra', 'high', 'mid', or null where the name
//             doesn't say (and on a phone, where the tier already does)
//   detail    the quality level in force: 'low', 'mid', 'high' or 'ultra'.
//             Auto gives a laptop or desktop with a graphics chip the level
//             its name earns (lib/gpuGrade's score, AUTO_BY_SCORE): a
//             strong one 'ultra', a good one 'high', a weak one 'low', and
//             'high' where the name doesn't say, or 'ultra' there once the
//             chip has measurably run High's picture with room to spare
//             (lib/headroom: Safari's "Apple GPU" on a strong Mac); a phone or a small computer its tier, software WebGL
//             'low'; and 'low' for a chip the renderer tier kept as weak,
//             slow or lost (lib/gpuProbe's tierHold: the owner's word on
//             2026-10-13, a weak chip or none is Low under Auto).
//             lib/detail turns it into texture sizes and segment counts,
//             lib/budgets into how much is drawn. The tier is never
//             'ultra': every check of the tier stays as it was.
//   auto      the level Auto picks here, whatever the visitor pinned (the
//             settings panel labels Auto with it)
//   autoWhy   why Auto is under the level the chip's name earns, for the
//             panel to say: 'measured' (the map's own measure as it loaded,
//             `holdMeasured`), 'struggled' (a strong card kept late at
//             ultra, `capDetail`), 'tier' (the renderer tier's hold), or null
//
// `budget()` turns the tier into numbers a renderer uses: the sharpest pixel
// ratio, multisampling, shadows, bloom, texture filtering; at the ultra
// detail level, a row with more of each (and drawing sharper than a plain
// monitor's pixels, so edges and fine texture come out clean). The
// renderers' own watchdogs still step down from there when frames run long,
// and a strong card that struggles anyway is held at high from then on
// (`capDetail`, kept for that chip only). A name is a guess: what the map
// measures as it loads (lib/three/calibrate's frameTime, its typical frame
// at the level's own pixels) is truer, so Auto is held at the level that
// frame earns (`measuredAuto`, `holdMeasured`), for that chip, for
// MEASURED_DAYS.
//
// The visitor picks a mode in the settings panel (components/settings): Auto,
// or a level, kept as localStorage 'tp-quality' (`setQuality`, which tells
// the page with a 'tp:quality' event; `quality()` reads it back). A level
// picked by hand is never capped. ?quality=low (or mid, high, ultra) in the
// address pins one for that visit, over what is kept.

import { GRADE_AT, gpuGrade, gpuScore } from './gpuGrade';
import { raises, readHeadroom, screenKey } from './headroom';
import { ultraRatio } from './resolution';
import { readTier, tierHold, TIER_KEY } from './gpuProbe';
import { anisotropyOf, read as readVideo, resolve as resolveVideo, samplesFor } from './video.js';

const KEY = 'tp-quality';
const CAP_KEY = 'tp-detail-cap';
const SHARPNESS_KEY = 'tp-sharpness';
export const LEVELS = ['low', 'mid', 'high', 'ultra'];

// Phone graphics chips that struggle with full scenes: Mali's older and
// entry lines, Adreno 2xx to 5xx, PowerVR, VideoCore, Vivante, early Tegra.
const WEAK_GPU = /mali-(4\d\d|t\d|g(31|51|52)\b)|adreno[^\d]*[2-5]\d\d|powervr|sgx|videocore|vivante|tegra [34]\b/i;
const MOBILE_UA = /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i;

// Each row says which tier it is (ultra's is high: it's the high tier with
// a strong graphics card), so a check of `budget().tier` reads true.
// `minRatio` draws sharper than the screen where the screen's own pixels are
// coarser: a plain 1440p monitor gets one and a half pixels drawn for each at
// ultra, and a quarter more at high (Active Theory's `getDPR` does the same,
// max(1.25, dpr) on most desktops), smoothing every edge and every highlight,
// as long as the frames keep up: each renderer's watchdog drops it when not.
// No row leaves a feature out (the owner, 2026-12-14: "Give low everything
// too just make it work"; docs/health/RULES.md, "Photoreal"): Low has its
// edges smoothed, its shadows, its bloom and 4× anisotropic filtering, each at
// the least amount (two samples, a 512 map, a quarter of the glow), and is
// made to run by its resolution and its counts.
export const BUDGETS = {
  ultra: { tier: 'high', ratio: 2, minRatio: 1.5, antialias: true, samples: 8, shadows: true, shadowMap: 4096, bloom: 1, aniso: 16, stars: 1 },
  high: { tier: 'high', ratio: 2, minRatio: 1.25, antialias: true, samples: 4, shadows: true, shadowMap: 2048, bloom: 1, aniso: 16, stars: 1 },
  mid: { tier: 'mid', ratio: 1.5, antialias: true, samples: 2, shadows: true, shadowMap: 1024, bloom: 0.5, aniso: 4, stars: 0.6 },
  low: { tier: 'low', ratio: 1, antialias: true, samples: 2, shadows: true, shadowMap: 512, bloom: 0.25, aniso: 4, stars: 0.35 },
};

// Low on a software renderer (SwiftShader, llvmpipe: lib/gpu's `software`,
// the device's why 'software'): Low's row without the multisampling or
// anisotropic filtering. There every sample and extra texture tap of every
// pixel is a turn of the processor, so the two samples that cost a graphics
// chip next to nothing cost a software one most of its frame again (measured
// over a planet at Low, two pages on four cores: 137 ms a frame without,
// 232 ms with; on CI's runner a frame went from 0.1 s to 0.8 s). Low is the
// only level that has this floor: a software renderer is Low by Auto, and a
// higher level there is one the visitor pinned.
const SOFTWARE_LOW = Object.freeze({ ...BUDGETS.low, antialias: false, samples: 0, aniso: 1 });

// The row a level draws by on this device, or null where it names no level.
export const rowOf = (level, d = device()) => {
  const row = BUDGETS[level] ?? null;
  return row === BUDGETS.low && d?.why?.includes('software') ? SOFTWARE_LOW : row;
};

// Auto by the chip's score where its name gives one (lib/gpuGrade, a GTX
// 1060 at 100), on the grade's own lines (GRADE_AT), so the level Auto
// names is the one the readout's grade says: under 50 (old and basic
// built-in graphics, the Radeon 740M, Iris Xe) Low, under 280 (a GTX 1060,
// an M1, a Radeon 780M) High, and Ultra from there (about an RTX 3060 Ti).
// _source: the every-chip-plays design (2026-10-13): a 740M given High hung
// its GPU in Hoth; the owner: a weak chip is Low. And the owner on
// 2026-12-14: Auto said Ultra on a weak work computer; it follows the chip
// (docs/decisions/2026-12-14-auto-follows-the-chips-grade.md).
const AUTO_BY_SCORE = [[GRADE_AT.high, 'low'], [GRADE_AT.ultra, 'high']];
// A chip whose name gives no score (Firefox's rounded names, Safari's
// "Apple GPU", a built-in chip with no model): High, never Ultra on a guess.
// Ultra once it is measured: lib/headroom's raise, the chip's own frames of
// High's picture under its line (`room`)
// (docs/decisions/2026-12-14-a-measured-chip-may-be-raised-to-ultra.md).
const AUTO_UNGRADED = 'high';
const AUTO_MEASURED = 'ultra';

// What Auto picks from the tier and the chip: a laptop or desktop with a
// graphics chip the level its score earns (AUTO_BY_SCORE), High where the
// name gives none; anything else its tier. A hold from the renderer tier
// (lib/gpuProbe's tierHold) and a cap (`{ renderer, level }`, kept when
// this chip struggled at ultra) hold it down, the cap for that chip only.
// `why` is what holds it under the level the name earns, the last to lower
// it: 'tier', 'measured' or 'struggled'; null where nothing does.
const under = (a, b) => LEVELS.indexOf(b) < LEVELS.indexOf(a);
function detailOf(tier, score, renderer, cap, hold, room = false) {
  let detail = tier;
  let why = null;
  if (tier === 'high') detail = Number.isFinite(score) ? (AUTO_BY_SCORE.find(([line]) => score < line)?.[1] ?? 'ultra') : room ? AUTO_MEASURED : AUTO_UNGRADED;
  if (LEVELS.includes(hold) && under(detail, hold)) {
    detail = hold;
    why = 'tier';
  }
  if (cap && cap.renderer === renderer && LEVELS.includes(cap.level) && under(detail, cap.level)) {
    detail = cap.level;
    why = cap.why === 'measured' ? 'measured' : 'struggled';
  }
  return { detail, why };
}

// The level a measured frame earns under Auto. `ms` is the map's typical
// frame at the level's own pixels, timed as it loaded (lib/three/calibrate's
// frameTime: High and Ultra take no calibrated step and are never drawn
// softer, so a chip its name flattered would only lose frames there). A
// frame that keeps up carries the level. High that cannot hold about 45 a
// second is Medium, and Low where it cannot hold 30: a weak chip, whatever
// its name said (the owner, 2026-12-14: a laptop's built-in chip was told
// High; and the same day, no softening "unless the laptop is shit", which
// this is how the site learns). Ultra goes to High, a level at a time.
// Medium and Low are a device's tier, not a name's guess, and soften by
// themselves: left alone. null: nothing to hold, or nothing timed.
// _source: lib/three/pace.js, whose late frame is one "slower than about 45
// a second"; 30 a second is half a 60 Hz screen's beat, the rate the
// runtime's cadence falls back to (runtime/cadence.js).
export const MEASURED_MS = { mid: 1000 / 45, low: 1000 / 30 };
export function measuredAuto(detail, ms) {
  if (!Number.isFinite(ms) || ms <= MEASURED_MS.mid) return null;
  if (detail === 'ultra') return 'high';
  if (detail === 'high') return ms > MEASURED_MS.low ? 'low' : 'mid';
  return null;
}

// How long a measured hold stands before the chip is measured again: one
// slow load (a busy machine, a driver warming up) must not hold it for good.
// _source: lib/gpuProbe's SLOW_DAYS, the same rule for the probe's slow chip.
export const MEASURED_DAYS = 30;
const DAY_MS = 86400000;
export function capStands(cap, now = Date.now()) {
  if (!cap || typeof cap.renderer !== 'string' || !LEVELS.includes(cap.level)) return false;
  if (cap.why !== 'measured') return true;
  return Number.isFinite(cap.at) && now - cap.at < MEASURED_DAYS * DAY_MS;
}

// The tier from what the browser tells us. Pure, so it can be tested.
export function classifyDevice({ ua = '', touchPoints = 0, coarse = false, screen = 1920, memory = null, cores = null, saveData = false, net = '', renderer = '', software = false, override = null, cap = null, hold = null, room = false } = {}) {
  const phone = MOBILE_UA.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1) || (coarse && screen < 900);
  const lowData = Boolean(saveData) || /(^|-)2g$/.test(net);
  const why = [];
  if (software) why.push('software');
  if (memory != null && memory <= (phone ? 3 : 2)) why.push('memory');
  if (cores != null && cores > 0 && cores <= 2) why.push('cores');
  if (phone && WEAK_GPU.test(renderer)) why.push('gpu');
  let tier = why.length ? 'low' : 'high';
  if (tier === 'high') {
    if (phone) why.push('phone');
    else if (memory != null && memory <= 4) why.push('memory');
    else if (screen < 700) why.push('screen');
    if (why.length) tier = 'mid';
  }
  const grade = phone ? null : gpuGrade(renderer);
  const { detail: auto, why: autoWhy } = detailOf(tier, phone ? null : gpuScore(renderer), renderer, cap, hold, Boolean(room) && !phone);
  let detail = auto;
  // (a level picked by hand: never capped)
  if (LEVELS.includes(override)) {
    tier = override === 'ultra' ? 'high' : override;
    detail = override;
  }
  return { tier, phone, saveData: lowData, memory: memory ?? null, why, grade, detail, auto, autoWhy };
}

function readUrlLevel() {
  try {
    const q = new URLSearchParams(window.location.search).get('quality') ?? new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('quality');
    return LEVELS.includes(q) ? q : null;
  } catch {
    return null;
  }
}

function readOverride() {
  try {
    const q = readUrlLevel();
    if (q) return q;
    const kept = window.localStorage.getItem(KEY);
    return LEVELS.includes(kept) ? kept : null;
  } catch {
    return null;
  }
}

const readKey = (key) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

// The cap a chip earned by struggling at ultra (see `capDetail`), or by
// what the map measured (`holdMeasured`), while it stands (`capStands`).
function readCap() {
  try {
    const kept = JSON.parse(window.localStorage.getItem(CAP_KEY) ?? 'null');
    return capStands(kept) ? kept : null;
  } catch {
    return null;
  }
}

// What the browser says about itself. The graphics chip comes from lib/gpu's
// one look (passed in, so this module doesn't pull it in where it isn't used).
export function signals(gpuInfo = {}) {
  if (typeof window === 'undefined') return {};
  const nav = window.navigator ?? {};
  const conn = nav.connection ?? {};
  return {
    ua: nav.userAgent ?? '',
    touchPoints: nav.maxTouchPoints ?? 0,
    coarse: window.matchMedia?.('(pointer: coarse)').matches ?? false,
    screen: Math.min(window.screen?.width ?? 1920, window.screen?.height ?? 1080, window.innerWidth || 1920),
    memory: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    cores: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
    saveData: Boolean(conn.saveData),
    net: conn.effectiveType ?? '',
    renderer: gpuInfo.renderer ?? '',
    software: Boolean(gpuInfo.software),
    override: readOverride(),
    cap: readCap() ?? pageCap,
    hold: tierHold(readKey(TIER_KEY)) ?? pageHold,
    // (lib/headroom: this chip's measured runs on this screen)
    room: raises(readHeadroom(), { chip: gpuInfo.renderer ?? '', screen: screenKey(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1) }),
  };
}

let cached = null;
let gpuLook = null;
let pageHold = null; // (holdAuto's: this page's hold, where storage keeps none)
let pageCap = null; // (a cap this page earned, where storage keeps none)

// The device, looked at once. lib/gpu hands over its look at the graphics
// chip when it makes one, which can sharpen the answer (a weak phone chip,
// software WebGL); until then the tier is read from everything else.
export function device() {
  return (cached ??= classifyDevice(signals(gpuLook ?? {})));
}

export function noteGpu(info) {
  gpuLook = info;
  cached = null;
}

// Hold Auto at `level` for this page (runtime/index.js, once the renderer
// tier or a loss says so), beside the hold read from the kept tier: with
// storage blocked (a private window) that one is never kept, and the page
// that decided it would have drawn above it (the review's minor 1).
// null lets go.
export function holdAuto(level) {
  pageHold = LEVELS.includes(level) ? level : null;
  cached = null;
  videoCache = null;
}

// Look again from scratch (the tests; a mode just changed).
export function resetDevice() {
  cached = null;
  videoCache = null;
}

// The mode the visitor chose ('auto' or a level; the address's ?quality=
// counts as chosen, and `pinned` says it's the address's, which a pick in
// the panel can't override), the level in force, and what Auto would pick.
// `why` is what holds Auto under the level the chip's name earns (the
// device's `autoWhy`), for the panel to say.
export function quality() {
  const d = device();
  return { mode: readOverride() ?? 'auto', level: d.detail, auto: d.auto, pinned: readUrlLevel() != null, why: d.autoWhy ?? null };
}

// Keep a mode ('auto' forgets the pick) and tell the page: a 'tp:quality'
// event on window with the level now in force. The runtime hears it and
// retunes the world that's up, or offers to reload it; scenes built later
// are built to the new level.
export function setQuality(mode) {
  if (mode !== 'auto' && !LEVELS.includes(mode)) return;
  try {
    if (mode === 'auto') window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, mode);
  } catch {
    /* storage unavailable: it lasts for this page */
  }
  cached = null;
  window.dispatchEvent(new CustomEvent('tp:quality', { detail: device().detail }));
}

// How sharp to draw against the level's own pixel ratio: ½ to 2, 1 by
// default (the settings panel's Sharpness, kept as 'tp-sharpness').
const clampSharpness = (k) => Number.isFinite(k) ? Math.min(2, Math.max(0.5, k)) : 1;
let pageSharpness = null;
export function sharpness() {
  return pageSharpness ?? clampSharpness(Number.parseFloat(readKey(SHARPNESS_KEY)));
}

export function setSharpness(k) {
  const value = clampSharpness(k);
  if (typeof window === 'undefined') return value;
  try {
    window.localStorage.setItem(SHARPNESS_KEY, String(value));
    pageSharpness = null;
  } catch {
    pageSharpness = value;
  }
  window.dispatchEvent(new CustomEvent('tp:sharpness', { detail: value }));
  return value;
}

// The renderer tier this device was given (lib/gpuProbe: 'T0', 'T1' or
// 'T2', decided by the runtime's probe on a 'nodes' world's first mount and
// kept as 'tp-tier'), or ?tier= pinned for the visit; null before the probe
// has run. Nothing else here reads it: the quality level stays the visitor's.
export function rendererTier() {
  try {
    return readTier(window.location.search, window.location.hash, readKey(TIER_KEY), null).tier;
  } catch {
    return null;
  }
}

// Hold this chip at `level` from now on (lib/detail calls it when frames
// stayed late at ultra with every softening already used up). Kept with the
// chip's name, so a new graphics card starts fresh; ?quality=ultra tries it
// again. Scenes already built keep what they have; the next one is built to
// the new level.
export function capDetail(level = 'high') {
  if (!LEVELS.includes(level)) return;
  keepCap({ renderer: gpuLook?.renderer ?? '', level });
}

function keepCap(cap) {
  try {
    window.localStorage.setItem(CAP_KEY, JSON.stringify(cap));
    pageCap = null;
  } catch {
    pageCap = cap; // (storage unavailable: it lasts for this page)
  }
  cached = classifyDevice({ ...signals(gpuLook ?? {}), cap });
  videoCache = null;
}

// Hold Auto at what the map measured (universe/scene.js, once its frames
// at High or Ultra are timed behind the loading screen: `ms`, the typical
// one): `measuredAuto`'s level, kept with the chip's name and the day, so the
// panel's Quality row names the level this machine draws rather than the
// one its chip's name earned. Only where Auto read the level off a name: a
// laptop or desktop, with nothing picked in the panel or the address (a
// picked level is the visitor's, never moved). Returns the level held, or
// null. As with `capDetail`, the scene that is up keeps what it was built
// with; the next is built to the level, and the panel offers the reload.
// Whether a measure could move Auto here, so the map only times its frames
// where it could: Auto on a laptop or desktop, at a level read off the
// chip's name (High or Ultra).
export function measuresAuto() {
  if (typeof window === 'undefined' || readOverride()) return false;
  const d = device();
  return !d.phone && d.tier === 'high' && holdsSharp(d);
}

export function holdMeasured(ms, { now = Date.now() } = {}) {
  if (!measuresAuto()) return null;
  const d = device();
  const level = measuredAuto(d.detail, ms);
  if (!level) return null;
  keepCap({ renderer: gpuLook?.renderer ?? '', level, why: 'measured', at: now });
  return level;
}

// Whether this device keeps its sharpness whatever the frames do: any that
// draws at High or Ultra (the owner, 2026-12-14: no dropping the resolution
// under load unless the machine is weak). A weak chip is Low by Auto's own
// lines, and a hold or a cap puts a struggling one there, so Low and Mid
// still soften (docs/decisions/2026-12-14-the-universe-is-photoreal.md).
export const holdsSharp = (d = device()) => d.detail === 'high' || d.detail === 'ultra';

// The renderer's numbers. With no tier given, this device's: the ultra row
// for a strong card, otherwise its level's.
// (the detail level's row: it is the tier's, or ultra on a strong card, or
// lower where Auto held it: a held Low draws Low's row)
export const budget = (tier, video = videoValues()) => {
  if (tier == null) {
    const d = device();
    tier = LEVELS.includes(d.detail) ? d.detail : d.tier;
  }
  const row = rowOf(tier) ?? BUDGETS.high;
  // (the video settings, lib/video.js: multisampling and anisotropy under
  // the row's own, never over it)
  const samples = samplesFor(video);
  const aniso = anisotropyOf(video);
  if (samples == null && aniso == null) return row;
  return { ...row, ...(samples != null ? { samples: Math.min(row.samples, samples) } : {}), ...(aniso != null ? { aniso: Math.min(row.aniso, aniso) } : {}) };
};

// The visitor's video overrides as this device may draw them (lib/video.js
// resolve's `overridden`, the ceiling this device's detail): only what the
// visitor turned, so a row asked for by its tier keeps its own numbers
// otherwise. Read once and again after a change ('tp:video') or a reset.
let videoCache = null;
function videoValues() {
  return (videoCache ??= resolveVideo(readVideo(undefined, quality().level), { ceiling: device().detail }).overridden);
}
function resetVideo() {
  videoCache = null;
}
if (typeof window !== 'undefined') window.addEventListener('tp:video', resetVideo);

// The sharpest pixel ratio worth drawing at: the tier's, under the scene's
// own cap, never above the screen's (except at high and ultra, which draw at
// least `minRatio` pixels per screen pixel: supersampling, for clean edges).
export function pixelRatio(cap = 2, tier) {
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  const b = budget(tier);
  // (Ultra: Astra's rule where that is more than the row's, lib/resolution)
  const level = tier ?? device().detail;
  if (level === 'ultra' && typeof window !== 'undefined') {
    const u = ultraRatio({ w: window.innerWidth, h: window.innerHeight, dpr, renderer: gpuLook?.renderer ?? '', row: b });
    return Math.min(cap, Math.max(b.ratio, u), Math.max(dpr, u) * sharpness());
  }
  return Math.min(cap, b.ratio, Math.max(dpr, b.minRatio ?? 0) * sharpness());
}

// Room left in this site's storage, in MB (null where the browser won't say).
export async function storageFree() {
  try {
    const est = await window.navigator?.storage?.estimate?.();
    if (!est || typeof est.quota !== 'number') return null;
    return Math.max(0, (est.quota - (est.usage ?? 0)) / 1048576);
  } catch {
    return null;
  }
}

// Whether a world of `mb` megabytes should wait for the visitor to say so
// before it downloads its 3D, and why. Desktops just load. Phones load the
// light ones and ask about the heavy ones; a weak device, Data Saver, or
// too little room left asks about anything but the lightest. The visitor
// can say not to ask (the settings panel's Data, 'tp-ask-download' off):
// then only too little room still asks.
export const HEAVY_MB = 3;
export function worldCheck(mb, dev = device(), free = null) {
  if (mb <= 1) return { ask: false, why: null };
  if (free != null && free < mb * 4) return { ask: true, why: 'storage' };
  if (readKey('tp-ask-download') === 'off') return { ask: false, why: null };
  if (dev.saveData) return { ask: true, why: 'data' };
  if (dev.tier === 'low') return { ask: true, why: dev.why.includes('software') ? 'software' : 'weak' };
  if (dev.tier === 'mid' && dev.phone && mb >= HEAVY_MB) return { ask: true, why: 'phone' };
  return { ask: false, why: null };
}
