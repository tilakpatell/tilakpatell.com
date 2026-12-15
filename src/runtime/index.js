// The runtime's public surface: runtime() is the one runtime of the page
// visit, made the first time a world asks and kept across routes; useWorld
// puts a module on it from a page; WorldHost is the box it draws in;
// fromScene wraps a scene module written for lib/three/useScene; rt.install
// (installer()) fetches a world's pack into the cache. The settings panel's
// quality and sharpness reach the world that's up through window events
// ('tp:quality', 'tp:sharpness').
//
// Nothing here imports three.js: the backends and the loaders come in
// through browser.js on the first mount, so a page that never draws a
// world never downloads them.

import { createInput } from './input';
import { createQuality } from './quality';
import { readFps } from './cadence';
import { RUNTIME_STEPS, RUNTIME_WAIT, createPace } from '../lib/three/pace';
import { createGpuTime } from '../lib/three/gpuTime';
import { caughtUp } from '../lib/three/caughtUp';
import { createSampler, keepHeadroom, lineMs, noteRun, raises, readHeadroom, screenKey, wanted } from '../lib/headroom';
import { createMeasure, showOn, wantsMeasure } from './measure';
import { gpuScore } from '../lib/gpuGrade';
import { localSaves, universeStore, worldStore, winOf } from './local';
import { createAssets } from './assets';
import { createAudioBus } from './audio';
import { createRuntime } from './runtime';
import { createWorkerPool, poolSize } from './workers';
import { readOverride } from './backend';
import { budget, device, holdAuto, holdsSharp, quality, resetDevice } from '../lib/device';
import { CAPPING, holdsAfterLoss, lostTwice, noteLoss, TIER_KEY } from '../lib/gpuProbe';
import { gpu } from '../lib/gpu';
import { read as readVideo, resolve as resolveVideo } from '../lib/video';
import { installer } from './install';
import { bindPhoto } from './photograph';
import { setCurrentRuntime } from './current';
import { PARK, letGoWhy, readPark } from './park';
import './runtime.css';

// lib/video.js's values as this device may draw them (its detail the ceiling)
const videoNow = () => resolveVideo(readVideo(undefined, quality().level), { ceiling: device().detail }).values;

export { usePrepareProgress, useWorld } from './useWorld';
export { default as WorldHost } from './WorldHost';
export { fromScene } from './module';
export { localSaves, universeStore, worldStore };
export { installer } from './install';
export { createLook, defaultMode, senseLook, SPIKE, RELOCK, TP_LOOK, PROMPT as LOOK_PROMPT } from './look';
export { createDebug } from './debug';

const GPU_KEY = 'tp-gpu';
const browser = () => import('./browser');
// (the intro's cover, html[data-covered], or a tour's card in the middle,
// html[data-tour-still]: nothing lit to watch, so the world under it holds
// still, as lib/three/useScene's scenes did; each sends tp:uncover as it goes)
const covered = () => typeof document !== 'undefined' && ('covered' in document.documentElement.dataset || 'tourStill' in document.documentElement.dataset);

let instance = null;

// The keeper of a parked world (./park.js: the universe map under a classic
// page): it looks now and then, and as the tab is hidden or shown, and lets
// the world go once it has been unseen a while, the tab long hidden or the
// page's memory nearly spent. Another world's mount needs no keeper: it
// takes the renderer, and the parked world goes with it.
let keeper = null;
function keep(on) {
  const win = winOf();
  if (keeper) {
    clearInterval(keeper.timer);
    win?.document.removeEventListener('visibilitychange', keeper.seen);
    keeper = null;
  }
  if (!on || !win) return;
  const now = () => win.performance.now();
  const since = now();
  let hiddenAt = win.document.hidden ? since : null;
  const unseen = readPark(win.location.search, win.location.hash);
  const look = () => {
    const heap = win.performance.memory ? { used: win.performance.memory.usedJSHeapSize, limit: win.performance.memory.jsHeapSizeLimit } : null;
    const why = letGoWhy({ parkedMs: now() - since, hiddenMs: hiddenAt == null ? 0 : now() - hiddenAt, heap, deviceGb: win.navigator.deviceMemory, unseen });
    if (why) instance?.letGoParked(why);
  };
  const seen = () => {
    look(); // (before the hidden time is forgotten: a tab come back after long is let go, and made again)
    hiddenAt = win.document.hidden ? now() : null;
  };
  win.document.addEventListener('visibilitychange', seen);
  keeper = { timer: setInterval(look, Math.min(PARK.look, unseen ?? PARK.look)), seen };
}

// The level Auto holds now that the renderer tier is kept (lib/device reads
// it again): a change is taken by the runtime's quality and its video
// values before the next world is made, never by the world that is up
// (a handover's old world draws on as it was)
function held(decided = null) {
  // (this page holds too, where storage keeps nothing: lib/device's holdAuto)
  if (decided?.tier === 'T0' && CAPPING.has(decided.why)) holdAuto('low');
  const was = device().detail;
  resetDevice();
  const now = device().detail;
  if (now === was || !instance) return;
  instance.quality.retune?.(now);
  instance.video = videoNow();
}

// The device's level as a world is about to be made (runtime/quality.js's
// `follow`): where it moved under the runtime, the video values are resolved
// again under it.
function followDevice() {
  const now = device().detail;
  if (instance && instance.quality.detail !== now) instance.video = videoNow();
  return now;
}

// The runtime if a world has made it, without making one (the settings
// panel's readout reads its renderer's counts).
export const peekRuntime = () => instance;

// The frames timed for a raise (lib/headroom): on Auto's own High with a
// chip of no score, the universe map's and the flight's, to the chip having
// caught up; a run is kept for the chip and the screen.
function measureRoom(rt, win) {
  if (!rt?.quality?.frame || !win) return;
  // (asked once, and again when the level changes: not every frame)
  let want = null;
  const wants = () => {
    if (want === null) {
      const d = device();
      want = wanted({ mode: quality().mode, tier: d.tier, phone: d.phone, detail: d.detail, score: gpuScore(gpu().renderer) });
    }
    return want;
  };
  win.addEventListener('tp:quality', () => (want = null));
  const sampler = createSampler({
    wait: () => caughtUp(rt.gfx?.renderer ?? null),
    onRun: ({ world, ms }) => keepHeadroom(noteRun(readHeadroom(), { chip: gpu().renderer ?? '', screen: screenKey(win.innerWidth, win.innerHeight, win.devicePixelRatio || 1), world, ms })),
  });
  // (the runtime asks the quality for its level at the start of each frame's
  // work, before the draw: the sampler's clock starts there)
  const frame = rt.quality.frame.bind(rt.quality);
  rt.quality.frame = (t) => {
    if (!sampler.done || sampler.world !== (rt.current?.module?.id ?? null)) sampler.frame(t, { world: rt.current?.module?.id ?? null, ok: !rt.loading && rt.status === 'on' && wants() });
    return frame(t);
  };
}

// The owner's measure (./measure.js), behind ?measure: a block a world of
// what it is drawn at and what its frames cost. The renderer's counts are
// summed over a frame's every pass while it runs (its autoReset off).
function measureFrames(rt, win) {
  if (!rt?.quality?.frame || !win || !wantsMeasure(win.location?.search ?? '', win.location?.hash ?? '')) return;
  let info = null;
  const counts = () => {
    const i = rt.gfx?.renderer?.info;
    if (!i?.render) return null;
    const first = i !== info;
    if (first) {
      info = i;
      i.autoReset = false;
    }
    // (the node renderer counts its render calls as `calls` and its draws as `drawCalls`)
    const c = first ? null : { calls: i.render.drawCalls ?? i.render.calls, triangles: i.render.triangles };
    i.reset?.();
    return c;
  };
  const facts = () => {
    const d = device();
    const chip = gpu().renderer ?? '';
    const canvas = rt.gfx?.canvas;
    const kept = readHeadroom();
    // (a world that draws its sharpness itself: what it asks its finish for,
    // as the universe map's mostRatio does)
    const mod = rt.current?.module;
    const own = mod?.canvas === 'screen' && rt.gfx?.size ? rt.quality.ratioUnder(mod.ratio, { unscaled: true }) : null;
    return {
      inner: own ? { w: Math.floor(rt.gfx.size.w * own), h: Math.floor(rt.gfx.size.h * own), ratio: own } : null,
      level: d.detail,
      mode: quality().mode,
      auto: d.auto,
      sharp: holdsSharp(d),
      chip,
      score: gpuScore(chip),
      grade: d.grade,
      backend: rt.gfx?.backend ?? null,
      tier: rt.tier ?? null,
      css: rt.gfx?.size ? { w: rt.gfx.size.w, h: rt.gfx.size.h } : null,
      dpr: win.devicePixelRatio || 1,
      buffer: canvas ? { w: canvas.width, h: canvas.height } : null,
      ratio: rt.gfx?.ratio ?? null,
      internal: rt.quality.internal ?? null,
      pace: rt.quality.level ?? null,
      runs: kept?.chip === chip ? kept.runs : [],
      line: lineMs(),
      room: raises(kept, { chip, screen: screenKey(win.innerWidth, win.innerHeight, win.devicePixelRatio || 1) }),
      ua: win.navigator?.userAgent ?? '',
    };
  };
  const measure = createMeasure({ facts, counts, onBlock: showOn(win.document) });
  const frame = rt.quality.frame.bind(rt.quality);
  rt.quality.frame = (t) => {
    measure.frame(t, { world: rt.current?.module?.id ?? null, ok: !rt.loading && rt.status === 'on' });
    return frame(t);
  };
}

export function runtime() {
  if (instance) return instance;
  const win = winOf();
  let stored = null;
  let keptTier = null;
  try {
    stored = win?.localStorage.getItem(GPU_KEY);
    keptTier = win?.localStorage.getItem(TIER_KEY);
  } catch {
    /* storage unavailable */
  }
  const override = readOverride(win?.location.search ?? '', win?.location.hash ?? '', stored);
  const loaders = {
    texture: (url, opts) => browser().then((m) => m.loaders.texture(url, { renderer: instance?.gfx?.renderer ?? null, ...opts })),
    gltf: (url, opts) => browser().then((m) => m.loaders.gltf(url, { renderer: instance?.gfx?.renderer ?? null, ...opts })),
    audio: (url) => browser().then((m) => m.loaders.audio(url)),
  };
  const forget = {
    texture: (url) => browser().then((m) => m.forget.texture(url)),
    gltf: (url) => browser().then((m) => m.forget.gltf(url)),
  };
  instance = createRuntime({
    // (`invalidate`: the frame guard asks for a frame when what it held back is ready)
    // (`chain`: the classic chain's row and step, webgl.js's: the budget
    // with the visitor's video settings in its samples, and the pace's level)
    makeBackend: (kind, opts) => browser().then((m) => m.makeBackend(kind, { ...opts, invalidate: () => instance?.invalidate(), chain: { row: () => budget(), level: () => instance?.quality.level ?? 0 } })),
    input: createInput(),
    // (each step resizes the canvas: so its own steps, the softest 0.67, and a
    // longer wait before it climbs back, lib/three/pace's RUNTIME_STEPS and
    // RUNTIME_WAIT; it climbs, so one hitch as a world streams in isn't the
    // visit's sharpness. The least ratio is the budget row's own, quality.js's `minRatio`)
    // (`follow`: a level Auto came to hold while a world was up, lib/device's
    // holdMeasured, is the next world's, and the video values with it)
    quality: createQuality({ dpr: win?.devicePixelRatio || 1, size: () => (win ? { w: win.innerWidth, h: win.innerHeight } : null), chip: () => gpu().renderer ?? '', pace: createPace({ steady: holdsSharp, steps: RUNTIME_STEPS, wait: RUNTIME_WAIT }), follow: followDevice }),
    saves: localSaves(),
    store: worldStore(),
    assets: createAssets({ loaders, forget }),
    audio: createAudioBus(),
    workers: createWorkerPool({ size: poolSize(win?.navigator?.hardwareConcurrency) }),
    // the visitor's video settings, resolved under this device's ceiling (lane V1)
    video: videoNow(),
    gpu: Boolean(win?.navigator?.gpu),
    override,
    // (a chip whose WebGPU device was lost twice this week starts on WebGL 2;
    // ?gpu=webgpu in the address, or 'webgpu' kept as tp-gpu, asks for WebGPU anyway)
    lost: override !== 'webgpu' && lostTwice(keptTier),
    // (a device lost on a weak chip, WebGPU or WebGL: kept for it, which holds Auto at
    // Low for the rest of the week, taken up at once so the world mounted
    // again after it is built at Low: held. A strong chip, T1
    // or T2, keeps everything: the owner's word, lib/gpuProbe's lossHolds)
    onLoss: (loss) => {
      // (on any backend: a WebGL context lost on a weak chip is held as well, so the one mount again
      // the runtime makes after it is built at Low, its lighter maps and hulls, not lost a second time)
      if (!holdsAfterLoss(loss, { tier: instance?.tier ?? null, name: gpu().renderer })) return;
      noteLoss(loss.adapter ?? {});
      held({ tier: 'T0', why: 'lost' });
    },
    visible: () => !(typeof document !== 'undefined' && document.hidden) && !covered(),
    // (?calibrate=off: the QA scripts measure at the sharpest step, not a chip's own)
    // (a visitor who pins 30: every second beat, the controller's 33.3 ms budget)
    fps: readFps(win),
    calibrate: !/[?&]calibrate=off\b/.test(`${win?.location.search ?? ''}&${win?.location.hash ?? ''}`),
    // (the renderer tier, lib/gpuProbe: probed once on the first 'nodes' world;
    // a chip it keeps as weak, slow or lost holds Auto at Low, lib/device's
    // hold, taken up here before the world is made: held)
    tier: (gfx) =>
      browser()
        .then((m) => m.rendererTier(gfx))
        .then((decided) => {
          held(decided);
          return decided;
        }),
    // the chip's own frame time (lib/three/gpuTime) for a node world on
    // WebGPU: the dynamic-resolution controller steps on it (quality.js's
    // source 'gpu'); without it every such world paced on the CPU's frame
    // time, which the renderer's own submit cost dominates
    gpuClock: (renderer) => createGpuTime(renderer),
    onPark: keep,
  });
  // (a chip whose name says nothing, drawn at High because Auto would not
  // guess: a few frames of the universe map or the flight timed to the chip
  // having caught up, kept for the chip and the screen. Two runs with room
  // and the next visit's Auto is Ultra: lib/headroom, lib/device's `room`)
  measureRoom(instance, win);
  measureFrames(instance, win);
  // a world's install (install.js): the same one the gate and /worlds use
  instance.install = installer();
  setCurrentRuntime(instance);
  if (win) {
    const wake = () => instance.invalidate();
    document.addEventListener('visibilitychange', wake);
    win.addEventListener('tp:uncover', wake);
    // (the settings panel: a quality level picked while a world is up goes
    // to it, and one that can't retune is offered a reload, 'tp:quality-
    // reload', which the panel shows and answers with 'tp:world-reload')
    win.addEventListener('tp:quality', (e) => {
      if (instance.requality(e.detail) === 'reload') win.dispatchEvent(new CustomEvent('tp:quality-reload', { detail: { level: e.detail, world: instance.current?.module?.id ?? null } }));
    });
    win.addEventListener('tp:world-reload', () => instance.reload());
    // (key I on the universe map and in the flight: the view at 3840 × 2160, saved: ./photograph.js)
    bindPhoto(instance, win);
    win.addEventListener('tp:sharpness', (e) => instance.sharpen(e.detail));
    // (a video control turned: the world that's up turns it, or is offered a reload)
    win.addEventListener('tp:video', () => {
      if (instance.revideo(videoNow()) === 'reload') win.dispatchEvent(new CustomEvent('tp:quality-reload', { detail: { level: device().detail, world: instance.current?.module?.id ?? null, video: true } }));
    });
    if (import.meta.env.DEV) win.__RUNTIME__ = instance; // for the QA scripts
  }
  return instance;
}
