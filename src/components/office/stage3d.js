// The office's WebGL stage: one renderer, scene and camera, set up the way
// both 3D views need them (filmic tone mapping, soft shadows, the office HDRI
// for light and reflections), plus the quality steps the site's 3D shares:
// 3D first, so if frames can't keep up it steps down lib/stage3d's ladder
// (lib/three/stageLadder, proved in proofs/Proofs/Ladder.lean): a scene's
// occlusion and bloom first where it has them (`usePasses`), then
// sharpness, then shadows, then sharpness again, and climbs back after
// clean windows; it stays 3D. Only a lost context goes back to 2D.

import * as THREE from 'three';
import { holdsSharp, pixelRatio } from '../../lib/device';
import { stageSizing } from '../../lib/stage3d';
import { createLadder, stageRungs } from '../../lib/three/stageLadder';
import { guard } from '../../lib/three/frameGuard';
import { prepareScene } from '../../lib/three/gpuWork';
import { outlivers } from '../../lib/three/outlivers';
import { precompile as compileFor, disposeTree, quiet, releaseContext } from '../../lib/three/renderer';

// The stage drawing on each canvas now. A canvas drawn on by a second
// stage gets the first one's context back from the browser (getContext
// hands out one a canvas), so the first, let go of, must not lose it: React
// mounts a view twice in development, and the first world, disposed once
// it had loaded, took the second's context with it (a blank town).
const owners = new WeakMap();

// `antialias`: off for a scene that draws through passes of its own (its
// own target smooths the edges; the canvas only ever gets a quad); `maxRatio`
// the most device pixels a CSS pixel gets; `slowMs` the mean frame that
// steps it down (three quarters of it is a clean one, that may climb back);
// `onSlow(level)` told of every step down, and of each window still slow
// at the last rung.
export function createStage(canvas, { onLost, onSlow, fov = 50, antialias = true, maxRatio = 2, slowMs = 36 } = {}) {
  const renderer = quiet(new THREE.WebGLRenderer({ canvas, antialias, powerPreference: 'high-performance', alpha: false }));
  // (what arrives late is held back until it's ready, not waited for: lib/three/frameGuard)
  guard(renderer);
  owners.set(canvas, renderer);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const coarse = typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false);
  const full = pixelRatio(maxRatio); // lib/device: 1.5 on a phone, 1 on a weak device
  renderer.setPixelRatio(full);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe9e6df);
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.05, 120);
  let api = null;
  // what would keep the renderer and its page after it's gone (lib/three/outlivers)
  const outliving = outlivers(renderer);

  // A new size or ratio is noted when asked and made at the start of the
  // next frame that draws (lib/stage3d's stageSizing): a canvas reallocated
  // is cleared, and one resized after the frame's draw (a ResizeObserver fit
  // runs after requestAnimationFrame) showed the page blank. The camera's
  // shape changes at once, so what's placed over the canvas lines up.
  const sizing = stageSizing({
    ratio: full,
    // (its size and ratio together: setPixelRatio then setSize reallocated it twice)
    canvas: (w, h, pr) => renderer.setDrawingBufferSize(w, h, pr),
    // a scene's own passes (api.onResize), with the canvas
    buffers: (w, h, pr) => api.onResize?.(w, h, pr),
  });
  const resize = (w, h) => {
    sizing.resize(w, h);
    camera.aspect = sizing.size.w / sizing.size.h;
    camera.updateProjectionMatrix();
  };

  let lost = false;
  const onContextLost = (e) => {
    e.preventDefault();
    lost = true;
    onLost?.();
  };
  canvas.addEventListener('webglcontextlost', onContextLost);

  // The quality steps (lib/three/stageLadder): its rungs from what this
  // stage and its scene have. A scene with passes of its own hands them
  // over (`usePasses`) and the ladder sheds them first; a rung's sharpness
  // is the scene's buffers' where it draws through passes (the canvas
  // stays as it is, its last pass drawing up to it, so no step reallocates
  // the canvas), the canvas's where it draws straight; a climb back puts
  // all of it back. A change of shadows makes every shader again, behind
  // the last frame (precompile).
  let passes = {};
  let rungs = null;
  let ladder = null;
  let shed = false; // the shadows turned off by a rung
  const apply = (rung) => {
    if (api.onResize) {
      sizing.setRatio(full);
      sizing.scale(rung.ratio / full);
    } else {
      sizing.scale(1);
      sizing.setRatio(rung.ratio);
    }
    if (passes.occlusion) passes.occlusion.enabled = rung.occlusion;
    if (passes.bloom) passes.bloom.enabled = rung.bloom;
    // (only shadows it turned off are turned back on: a scene may have none of its own)
    const flip = rung.shadows ? shed && !renderer.shadowMap.enabled : renderer.shadowMap.enabled;
    if (flip) {
      shed = !rung.shadows;
      renderer.shadowMap.enabled = rung.shadows;
      scene.traverse((o) => {
        if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true));
      });
      if (!lost) compileFor(renderer, scene, camera, scene).catch(() => {});
    }
  };
  const makeLadder = () => {
    rungs = stageRungs({ full, occlusion: !!passes.occlusion, bloom: !!passes.bloom, shadows: renderer.shadowMap.enabled, steady: holdsSharp() });
    ladder = createLadder({ rungs, slow: slowMs, room: slowMs * 0.75 });
  };
  makeLadder();
  // a scene's own passes, { occlusion, bloom } (each a pass with `enabled`):
  // the ladder made again with them, at its first rung
  const usePasses = (p = {}) => {
    passes = { occlusion: p.occlusion ?? null, bloom: p.bloom ?? null };
    makeLadder();
    apply(ladder.rung);
  };
  const watch = (ms) => {
    const move = ladder.frame(ms);
    if (move === 'down' || move === 'up') apply(ladder.rung);
    if (move === 'down' || move === 'floor') onSlow?.(ladder.level);
  };

  const tmp = new THREE.Vector3();
  // where a world point is on the canvas, in CSS pixels (and whether it's in front)
  const project = (x, y, z) => {
    const { w, h } = sizing.size;
    tmp.set(x, y, z).project(camera);
    return { x: ((tmp.x + 1) / 2) * w, y: ((1 - tmp.y) / 2) * h, front: tmp.z < 1 };
  };

  // a scene with its own passes (bloom, a grade) sets api.draw to draw them,
  // and api.onResize to size them (called with the canvas's size, at the
  // frame that makes it); without either, the scene draws straight
  let drawn = false; // a picture on the canvas yet (prepare's or a frame's)
  // a new size or ratio made first, in the same callback as the draw
  const draw = (ms) => {
    sizing.fit();
    if (api.draw) api.draw(ms);
    else renderer.render(scene, camera);
    drawn = true;
    outliving.note(scene);
  };
  const render = (ms = 16) => {
    if (lost) return;
    draw(ms);
    watch(ms);
  };

  // Everything the scene holds freed, its maps too, and the context given
  // back (lib/three/renderer's releaseContext, once nothing is compiling).
  // three's renderer.dispose() leaves a listener on every texture, geometry
  // and material that outlives it, and through it the renderer, its context,
  // its canvas and the whole page the canvas was in: every visit to Scranton
  // left two contexts and its page behind. What the scene holds is freed
  // whole (this renderer is the only one that drew it), and three's own
  // lookup table, which no scene holds, is let go of (lib/three/outlivers).
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    canvas.removeEventListener('webglcontextlost', onContextLost);
    disposeTree(scene);
    renderer.dispose();
    outliving.release();
    // (given back a little later, by lib/three/renderer, and only if no
    // stage has taken this canvas since)
    if (!lost) releaseContext({ getContext: () => renderer.getContext(), forceContextLoss: () => owners.get(canvas) === renderer && renderer.forceContextLoss() });
  };

  // Every shader under `root` (the whole scene by default) linked in the
  // background (lib/three/renderer's precompile): a view awaits this before
  // its first frame, and before showing anything it adds later, so drawing
  // it doesn't stop the page while the GPU links.
  const precompile = (root = scene) => (lost ? Promise.resolve() : compileFor(renderer, root, camera, scene));

  // renderer counts, for checking the scene against its budget
  // (`dpr` the scene's sharpness now; `rung` the ladder's, by name)
  const info = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, dpr: sizing.ratio * sizing.sharpness, shadows: renderer.shadowMap.enabled, rung: ladder.rung.name, occlusion: !!passes.occlusion?.enabled });

  // Everything sent to the graphics chip before it's first seen (lib/three/
  // gpuWork), with progress for the page's loading screen; a scene with its
  // own passes says where it draws (api.target) and draws them (api.draw).
  // (the buffers made first while nothing's been drawn, behind the loading
  // screen, so its own passes are sized as they'll be drawn)
  const prepare = (onProgress, { alive = () => true } = {}) => {
    if (!drawn) sizing.fit();
    return prepareScene({ renderer, roots: [scene], scene, camera, target: api.target ?? undefined, render: () => draw(16), onProgress, alive: () => alive() && !lost });
  };

  api = { renderer, scene, camera, resize, project, render, dispose, precompile, prepare, info, usePasses, coarse, draw: null, onResize: null, target: undefined, get size() { return sizing.size; }, get lost() { return lost; } };
  return api;
}

// The office's light: the HDRI for ambient and reflections, a cool overhead
// key standing in for the fluorescent troffers (it casts the shadows), and a
// soft fill from the windows.
export function lightOffice(stage, kit, { target = new THREE.Vector3(), span = 16, shadowSize = 2048 } = {}) {
  const { scene, renderer } = stage;
  if (kit.env) {
    scene.environment = kit.env;
    scene.environmentIntensity = 0.55;
  }
  const hemi = new THREE.HemisphereLight(0xf4f6ff, 0x5d6170, 0.55);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xf5f7ff, 1.9);
  key.position.set(target.x + span * 0.35, span * 0.9, target.z + span * 0.5);
  key.target.position.copy(target);
  key.castShadow = true;
  const mobile = stage.coarse;
  key.shadow.mapSize.set(mobile ? Math.min(1024, shadowSize) : shadowSize, mobile ? Math.min(1024, shadowSize) : shadowSize);
  const c = key.shadow.camera;
  c.left = -span;
  c.right = span;
  c.top = span;
  c.bottom = -span;
  c.near = 1;
  c.far = span * 3;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 3;
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xfff1dc, 0.45);
  fill.position.set(target.x - span, span * 0.4, target.z - span * 0.6);
  scene.add(fill);
  renderer.toneMappingExposure = 1.0;
  return { hemi, key, fill };
}
