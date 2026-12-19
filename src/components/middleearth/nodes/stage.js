// ../stage.js on the node renderer: a Middle-earth stage with the same face
// (renderer, scene, camera, composer, prepare, bloomPass, grade, resize,
// scale, render, dispose, precompile, setLevel, tune, size, lost, disposed,
// quality, shadows), a view of the runtime's canvas as before
// (runtime/views.js), so a scene file changes only the file it imports it
// from. What differs, the node renderer's way:
//
// - The chain is the runtime's node chain (rt.gfx.post: lib/three/light/
//   passes.js): the scene pass (multisampled as the renderer is), bloom,
//   then the `grade` pass: nodes/post/finish.js's finishNode, AgX Punchy
//   once (a single tone map, then the sRGB encoding once), the grade, fine
//   film grain and the blue-noise dither. The renderer's own tone mapping is
//   off (NoToneMapping) so nothing maps twice; a soft stage, which has no
//   chain, draws with three's AgX as its one pass. The bloom is held to a
//   selective HDR glow (bloomLook: threshold 2.2-2.8, strength 0.12-0.20 on
//   the node bloom) and the GTAO is on by default on High and Ultra.
//   `composer` is that chain; `bloomPass` its bloom's numbers.
// - The chain sizes itself from the view's buffer when it draws (the scene
//   pass reads the renderer's drawing-buffer size, which the view says), so
//   the stage's sharpness (`scale`) is the view's ratio, the canvas's and
//   the buffers' at once.
// - UnrealBloomPass's composite glows three times its strength (three's
//   UnrealBloomPass.js, `3.0 * bloomStrength`), three's TSL bloom the
//   strength alone, so the strength is handed over three times over (the
//   galaxy surface's UNREAL, the same three).
// - The bloom's rung builds the chain again without it (the node chain is
//   built once, its passes fixed).
// - The shaders are compiled and the pictures uploaded by the runtime's
//   own (gfx.compile, gfx.upload): lib/three/gpuWork's slices are the
//   classic renderer's.
// - No frame guard: the node renderer compiles asynchronously and draws
//   what's ready.
// - `occlusion`: the node chain's GTAO (lib/three/light/passes.js's `ao`,
//   half size, denoised) after the scene and before bloom, on High and Ultra
//   only (lib/device's tier). No town asks yet: what is see-through (a light
//   shaft, a pane, smoke) blends into the scene pass's normals the GTAO reads,
//   and drew dark bands in Rivendell's room (docs/superpowers/
//   HANDOFF-middle-earth-towns.md). `lit` (the towns), or the occlusion,
//   climbs LIT_LADDER: the occlusion goes first, then the shadows, both before
//   any sharpness; its shadows rung calls `onShadows` where one is set (the
//   town's own shed, no material made again) in place of turning the
//   renderer's shadow maps off.
// - A room drawn in place of the scene (`show(room)`): a house's rooms are a
//   scene of their own, with their own lights, so the candles and the fire
//   indoors cost nothing outdoors and nothing outdoors is drawn indoors. The
//   room gets a chain of its own the first time it is shown, kept until
//   the stage goes; `show(null)` goes back out.
// - Quality comes back: FAST_FRAMES frames in a row within FAST_MS (one 60 Hz frame) step up one
//   rung (never past a weak device's floor), as does `setLevel(x, { recover:
//   true })`; `onShadows(false)` sheds, `onShadows(true)` restores.

import * as THREE from 'three';
import { budget, holdsSharp } from '../../../lib/device';
import { BLOOM } from '../../../lib/three/bloom';
import { LOOK } from '../../../lib/three/houseNodes';
import { disposeTree as disposeResources, gradeUniforms, stageRatio, stageSizing, stageTune } from '../../../lib/three/stage3dNodes';
import { warmFirst } from '../../../lib/three/warmNodes';
import { compileView, engineNow } from '../module';
import { AGX_GAIN, GRAIN, POST_TIERS, bloomLook, finishNode, maxAnisotropy } from './post/finish';
import { releaseCast } from '../cast3d';

export { canvasTexture, hot } from '../../../lib/three/stage3dNodes';
export { AGX_GAIN, maxAnisotropy };

// A cast member borrows the template's geometry and textures. Detach it
// before freeing the resources owned by this part of Middle-earth.
export function disposeTree(root) {
  releaseCast(root);
  disposeResources(root);
}

// (UnrealBloomPass's three to the TSL bloom's one: the header's)
const UNREAL = 3;

// Sample the rendered world before another view takes the shared canvas.
// A cleared frame may still have transparent RGB, film grain and dithering.
const SAMPLE = 8;
function hasPicture(ctx, canvas, w, h) {
  if (w < 1 || h < 1) return false;
  ctx.clearRect(0, 0, SAMPLE, SAMPLE);
  ctx.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, SAMPLE, SAMPLE);
  const { data } = ctx.getImageData(0, 0, SAMPLE, SAMPLE);
  let darkest = 255;
  let lightest = 0;
  for (let i = 0; i < data.length; i += 4) {
    const value = Math.max(data[i], data[i + 1], data[i + 2]) * data[i + 3] / 255;
    darkest = Math.min(darkest, value);
    lightest = Math.max(lightest, value);
  }
  return lightest > 16 && lightest - darkest > 8;
}

// the ladder lib/stage3d's watchdog climbed, a rung a quality level
export const LADDER = ['full', 'ratio', 'shadows', 'bloom', 'low'];
// a stage drawing occlusion: what costs a frame goes before the sharpness
export const LIT_LADDER = ['full', 'ao', 'shadows', 'ratio', 'bloom', 'low'];
// frames at or under this (ms), this many in a row, give one rung back. The time is the
// frame interval (tick.js), which a 60 Hz display never takes under 16.7, so the line sits
// just above one vsync: a frame that missed it (30 Hz, 20 ms) is not fast
export const FAST_MS = 17.5;
export const FAST_FRAMES = 90;
// the occlusion's numbers for a town (metres: a wall's foot, an eave, a figure on the ground)
export const OCCLUSION = { radius: 1.6, scale: 1, falloff: 1, power: 1 };

export function createStage(canvas, { soft = false, bloom = BLOOM, exposure = LOOK.exposure, shadows = false, occlusion = true, lit = false, fov = 60, near = 0.1, far = 600, onLost } = {}) {
  const world = engineNow();
  if (!world) throw new Error('a Middle-earth stage needs its world up (../module.js)');
  const fit = budget();
  const renderer = world.renderer;
  const gfx = world.rt.gfx;
  const full = stageRatio({ soft });
  const view = world.views.add(canvas, {
    ratio: full,
    // (its own canvas had no alpha)
    opaque: true,
    state: {
      // (one tone map, once: the node chain's finish does it in TSL, so the renderer's is off; a soft stage has no
      // chain, and three's own AgX is its single pass)
      toneMapping: soft ? THREE.AgXToneMapping : THREE.NoToneMapping,
      toneMappingExposure: exposure,
      outputColorSpace: THREE.SRGBColorSpace,
      autoClear: true,
      autoClearColor: true,
      autoClearDepth: true,
      autoClearStencil: true,
      sortObjects: true,
      localClippingEnabled: false,
      shadows: {
        enabled: shadows && !soft && fit.shadows,
        type: THREE.PCFShadowMap,
      },
      clear: { color: new THREE.Color(0x000000), alpha: 1 },
      infoReset: true,
    },
  });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 16 / 9, near, far);

  // the scene, then bloom, then the tone map and the grade: the node chain
  const u = gradeUniforms();
  // (AgX Punchy brings its own contrast and colour: the grade after it only trims)
  u.uContrast.value = 0.05;
  u.uSat.value = 1;
  u.uGrain.value = GRAIN;
  // (the classic numbers, written through to the chain's bloom when it is
  // built: the tuning panel's sliders move the glow as they did)
  const numbers = bloomLook(bloom);
  const live = () => post?.parts?.bloom ?? null;
  const bloomPass = {};
  for (const k of Object.keys(numbers)) {
    Object.defineProperty(bloomPass, k, {
      enumerable: true,
      get: () => numbers[k],
      set: (v) => {
        numbers[k] = v;
        const b = live();
        if (b) b[k].value = k === 'strength' ? v * UNREAL : v;
      },
    });
  }
  let useBloom = !soft;
  // (High and Ultra share the tier 'high')
  const wantsAo = Boolean(occlusion) && !soft && fit.tier === 'high';
  let useAo = wantsAo;
  const ladder = useAo || lit ? LIT_LADDER : LADDER;
  const ao = { ...OCCLUSION, ...(typeof occlusion === 'object' ? occlusion : {}) };
  let level = soft ? ladder.indexOf('bloom') : 0;
  let post = null;
  let onShadows = null;
  let shadowsShed = false;
  // (what the ladder itself took away, so that only that is given back)
  let mapsOff = false;
  let ratioDropped = false;
  const rooms = new Map(); // a room shown in place of the scene → its chain
  let shown = scene;
  const chain = (what) =>
    soft
      ? null
      : gfx.post([
          { kind: 'render', scene: what, camera },
          // (the scene's own chain only: a room's, lit by candles behind panes and shafts, drew black under the GTAO)
          ...(useAo && what === scene ? [{ kind: 'ao', camera, radius: ao.radius, scale: ao.scale, falloff: ao.falloff, power: ao.power }] : []),
          {
            kind: 'bloom',
            strength: bloomPass.strength * UNREAL,
            radius: bloomPass.radius,
            threshold: bloomPass.threshold,
            enabled: useBloom,
          },
          { kind: 'grade', node: finishNode(u, { grain: POST_TIERS[fit.tier]?.grain ?? true, dither: POST_TIERS[fit.tier]?.dither ?? true }) },
          { kind: 'output' },
        ]);
  const build = () => {
    post?.dispose();
    post = chain(scene);
    for (const [room, c] of rooms) {
      c?.dispose();
      rooms.set(room, chain(room));
    }
  };
  const chainOf = (what) => (what === scene ? post : rooms.get(what));
  const show = (room = null) => {
    const next = room ?? scene;
    if (next !== scene && !rooms.has(next)) rooms.set(next, chain(next));
    shown = next;
  };
  build();
  const grade = (o = {}) => {
    if (o.contrast != null) u.uContrast.value = o.contrast;
    if (o.saturation != null) u.uSat.value = o.saturation;
    if (o.vignette != null) u.uVignette.value = o.vignette;
    if (o.grain != null) u.uGrain.value = o.grain;
    if (o.shadow) u.uShadow.value.setRGB(...o.shadow);
    if (o.high) u.uHigh.value.setRGB(...o.high);
  };

  // (the view's buffer is the chain's: its sharpness is the view's ratio)
  const sizing = stageSizing({
    ratio: full,
    soft: true,
    canvas: (w, h, pr) => {
      view.resize(w, h);
      view.setRatio(pr);
    },
    buffers: () => {},
  });
  const resize = (w, h) => {
    sizing.resize(w, h);
    const { w: sw, h: sh } = sizing.size;
    u.uAspect.value = sw / sh;
    camera.aspect = sw / sh;
    camera.updateProjectionMatrix();
  };

  let lost = false;
  // a weak device's own floor, below which nothing is given back
  const minLevel = soft || !fit.bloom ? ladder.indexOf('bloom') : 0;
  // a renderer map's materials are made with or without it: made again, in the rooms too
  const setMaps = (on) => {
    renderer.shadowMap.enabled = on;
    for (const root of [scene, ...rooms.keys()])
      root.traverse?.((o) => {
        if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true));
      });
  };
  // the stage as its level has it, down or back up
  const apply = () => {
    const at = (rung) => ladder.indexOf(rung) >= 0 && level >= ladder.indexOf(rung);
    const ao = wantsAo && !at('ao');
    const glow = !soft && !at('bloom');
    const rebuild = ao !== useAo || glow !== useBloom;
    useAo = ao;
    useBloom = glow;
    // (the two sharpness rungs are a weak device's: High and Ultra keep their ratio)
    if (at('ratio')) {
      if (sizing.ratio > 1 && !holdsSharp()) {
        sizing.setRatio(1);
        ratioDropped = true;
      }
    } else if (ratioDropped) {
      sizing.setRatio(full);
      ratioDropped = false;
    }
    if (at('shadows')) {
      if (onShadows) {
        if (!shadowsShed) {
          shadowsShed = true;
          onShadows(false);
        }
      } else {
        world.views.enter(canvas);
        if (renderer.shadowMap.enabled) {
          mapsOff = true;
          setMaps(false);
        }
      }
    } else if (shadowsShed) {
      shadowsShed = false;
      onShadows?.(true);
    } else if (mapsOff) {
      mapsOff = false;
      world.views.enter(canvas);
      setMaps(true);
    }
    if (rebuild) build();
    if (at('low') && sizing.ratio > 0.75 && !holdsSharp()) {
      sizing.setRatio(0.75);
      ratioDropped = true;
    }
  };
  // down a rung (a ratchet: the runtime's pace only ever asks for less), or,
  // with `recover`, back up toward the device's floor
  let recovered = false;
  let need = FAST_FRAMES;
  let fast = 0;
  const setLevel = (name, { recover = false } = {}) => {
    const rung = typeof name === 'number' ? ladder[Math.max(0, Math.min(ladder.length - 1, name))] : name;
    const to = ladder.indexOf(rung);
    if (to < 0) return;
    const next = recover ? Math.max(minLevel, Math.min(level, to)) : Math.max(level, to);
    // (shed again after being given back: it must run fast twice as long next time)
    if (next > level && recovered) {
      recovered = false;
      need = Math.min(need * 2, FAST_FRAMES * 16);
    }
    if (next < level) recovered = true;
    fast = 0;
    level = next;
    apply();
  };
  // a long run of fast frames earns one rung back; one slow frame starts the count again
  const pace = (ms) => {
    if (level <= minLevel || !(ms <= FAST_MS)) {
      fast = 0;
      return;
    }
    fast += 1;
    if (fast >= need) setLevel(level - 1, { recover: true });
  };
  if (soft || !fit.bloom) setLevel('bloom');

  let warming = 0;
  let drawn = false;
  let disposed = false;
  let presentation = null;
  // (what the view draws: the canvas's corner, its renderer state on)
  const frame = () => {
    const c = chainOf(shown);
    if (c) c.render();
    else renderer.render(shown, camera);
  };
  const whenPresented = (onPresented, onFailed) => {
    const watch = { started: null, nextSample: 0, onPresented, onFailed, ctx: null };
    presentation = watch;
    return () => {
      if (presentation === watch) presentation = null;
    };
  };
  const liveFrame = () => {
    const watch = presentation;
    if (!watch) return frame();
    try {
      frame();
    } catch (error) {
      presentation = null;
      watch.onFailed(error);
      return;
    }
    const now = performance.now();
    if (now < watch.nextSample) return;
    watch.started ??= now;
    watch.nextSample = now + 250;
    let shown = true;
    try {
      if (!watch.ctx) {
        const sample = canvas.ownerDocument.createElement('canvas');
        sample.width = sample.height = SAMPLE;
        watch.ctx = sample.getContext('2d', { willReadFrequently: true });
      }
      const source = gfx.canvas;
      const [w, h] = gfx.backend === 'webgpu' ? [source.width, source.height] : view.buffer;
      shown = hasPicture(watch.ctx, source, w, h);
    } catch {
      // A browser can forbid pixel readback from a working canvas.
    }
    if (shown || now - watch.started >= 60000) {
      presentation = null;
      if (shown) watch.onPresented();
      else watch.onFailed(new Error('The stage rendered no visible picture.'));
    }
  };
  const draw = () => {
    sizing.fit();
    view.draw(presentation ? liveFrame : frame);
    drawn = true;
  };
  const render = (ms = 16) => {
    if (lost || disposed || warming) return;
    pace(ms);
    u.uTime.value += ms / 1000;
    draw();
  };

  const tuning = stageTune({
    bloomPass,
    title: () => canvas.closest?.('[data-route]')?.dataset.route || (typeof document !== 'undefined' ? document.title : null),
  });

  const off = world.stage({
    setLevel: (l) => setLevel(l),
    lose: () => {
      lost = true;
      onLost?.();
    },
    dispose: () => dispose(),
  });
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    presentation = null;
    off();
    tuning.close();
    view.dispose();
    disposeTree(scene);
    if (scene.environment?.isTexture) scene.environment.dispose();
    if (scene.background?.isTexture) scene.background.dispose();
    post?.dispose();
    // (a room's things are its owner's to let go; its chain is the stage's)
    for (const c of rooms.values()) c?.dispose();
    rooms.clear();
  };

  // the shaders and the chain, compiled by the runtime's renderer
  const compile = async (root = scene) => {
    world.views.enter(canvas);
    gfx.upload?.(root);
    await post?.ready;
    if (lost || disposed) return;
    world.views.enter(canvas);
    // (on WebGL, for the target the chain's scene pass draws into: a program is made
    // for its target's kind, and the canvas's isn't the pass's half-float
    // one, so compiled for the canvas each was made again on its first
    // frame, seconds a town in software after it said it was ready)
    // (a room is compiled for its own lights, through its own chain)
    const lit = root?.isScene && root !== scene ? root : scene;
    if (lit !== scene && !rooms.has(lit)) rooms.set(lit, chain(lit));
    const c = chainOf(lit);
    const target = c?.parts?.scenePass?.renderTarget ?? null;
    await Promise.all([compileView(gfx, root, camera, lit, target), c?.compile?.()]);
  };
  const precompile = (root = scene) => {
    if (lost || disposed) return Promise.resolve();
    if (!drawn) sizing.fit();
    warming += 1;
    return compile(root).finally(() => {
      warming -= 1;
    });
  };
  // then warmed (the design's lane C, 2026-12-13): the compile above skips what is hidden, so a town's inner
  // sets (Bree's inn, Rivendell's rooms, a zone's cast) first met the renderer as they were walked into. The
  // whole scene, hidden things shown, drawn through the chain into one pixel of the stage's view, again each
  // frame until the pipeline guard holds nothing back, or the Road's wait (lib/three/warmNodes); no frame of
  // the stage's own is drawn meanwhile
  const warmDraw = () =>
    view.drawNow(() => {
      renderer.setScissor?.(0, 0, 1, 1);
      renderer.setScissorTest?.(true);
      try {
        frame();
      } finally {
        renderer.setScissorTest?.(false);
      }
    });
  const warm = warmFirst({ renderer, draw: warmDraw, roots: [scene] });
  const prepare = async (onProgress, { alive = () => true } = {}) => {
    const on = () => alive() && !lost && !disposed;
    if (!drawn) sizing.fit();
    onProgress?.(0, 'pictures');
    await compile(scene);
    if (!on()) return;
    warming += 1;
    try {
      await warm((k, what) => what === 'shaders' && onProgress?.(0.5 + 0.4 * k, 'shaders'), { alive: on });
    } finally {
      warming -= 1;
    }
    if (!on()) return;
    onProgress?.(0.9, 'first draw');
    // its first frame: onto the stage's own canvas, as ../stage.js drew it
    sizing.fit();
    view.drawNow(frame);
    drawn = true;
    onProgress?.(1, 'first draw');
  };

  return {
    renderer,
    scene,
    camera,
    get composer() {
      return post;
    },
    show,
    get shown() {
      return shown;
    },
    view,
    prepare,
    whenPresented,
    bloomPass,
    grade,
    resize,
    scale: (k) => sizing.scale(k),
    render,
    dispose,
    precompile,
    setLevel,
    tune: tuning.tune,
    get size() {
      return sizing.size;
    },
    get lost() {
      return lost;
    },
    get disposed() {
      return disposed;
    },
    get quality() {
      return ladder[level];
    },
    // (its own state's: the renderer is the runtime's)
    get shadows() {
      if (shadowsShed) return false;
      world.views.enter(canvas);
      return renderer.shadowMap.enabled;
    },
    get occlusion() {
      return useAo;
    },
    // what sheds the shadows at their rung, in place of the renderer's maps going off
    set onShadows(fn) {
      onShadows = fn;
    },
  };
}
