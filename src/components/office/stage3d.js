// The office's WebGL stage: one renderer, scene and camera, set up the way
// both 3D views need them (filmic tone mapping, soft shadows, the office HDRI
// for light and reflections), plus the quality steps the site's 3D shares:
// 3D first, so if frames can't keep up it lowers its own resolution, then
// turns shadows off, and stays 3D. Only a lost context goes back to 2D.

import * as THREE from 'three';
import { pixelRatio } from '../../lib/device';
import { stageSizing } from '../../lib/stage3d';
import { guard } from '../../lib/three/frameGuard';
import { prepareScene } from '../../lib/three/gpuWork';
import { outlivers } from '../../lib/three/outlivers';
import { precompile as compileFor, disposeTree, quiet, releaseContext } from '../../lib/three/renderer';

// `antialias`: off for a scene that draws through passes of its own (its
// own target smooths the edges; the canvas only ever gets a quad); `maxRatio`
// the most device pixels a CSS pixel gets; `slowMs` the average frame that
// starts the steps down.
export function createStage(canvas, { onLost, onSlow, fov = 50, antialias = true, maxRatio = 2, slowMs = 36 } = {}) {
  const renderer = quiet(new THREE.WebGLRenderer({ canvas, antialias, powerPreference: 'high-performance', alpha: false }));
  // (what arrives late is held back until it's ready, not waited for: lib/three/frameGuard)
  guard(renderer);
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

  // quality steps: every few seconds of drawing, the average frame; below
  // about 28 fps (36 ms: over a battery saver's even 30, under the site's
  // floor of 30; or the scene's own `slowMs`) it steps down (resolution,
  // then shadows, then resolution again), a new resolution made at the
  // next frame drawn
  const perf = { acc: 0, n: 0, step: 0 };
  const watch = (ms) => {
    perf.acc += ms;
    perf.n += 1;
    if (perf.acc < 3000 || perf.n < 8) return;
    const avg = perf.acc / perf.n;
    perf.acc = 0;
    perf.n = 0;
    if (avg < slowMs) return;
    perf.step += 1;
    const ratio = sizing.ratio;
    if (perf.step === 1 && ratio > 1) {
      sizing.setRatio(1);
    } else if (perf.step <= 2 && renderer.shadowMap.enabled) {
      renderer.shadowMap.enabled = false;
      scene.traverse((o) => o.material && (o.material.needsUpdate = true));
    } else if (ratio > 0.6) {
      sizing.setRatio(Math.max(0.6, ratio - 0.2));
    }
    onSlow?.(perf.step);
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
    if (!lost) releaseContext(renderer);
  };

  // Every shader under `root` (the whole scene by default) linked in the
  // background (lib/three/renderer's precompile): a view awaits this before
  // its first frame, and before showing anything it adds later, so drawing
  // it doesn't stop the page while the GPU links.
  const precompile = (root = scene) => (lost ? Promise.resolve() : compileFor(renderer, root, camera, scene));

  // renderer counts, for checking the scene against its budget
  const info = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, dpr: sizing.ratio, shadows: renderer.shadowMap.enabled });

  // Everything sent to the graphics chip before it's first seen (lib/three/
  // gpuWork), with progress for the page's loading screen; a scene with its
  // own passes says where it draws (api.target) and draws them (api.draw).
  // (the buffers made first while nothing's been drawn, behind the loading
  // screen, so its own passes are sized as they'll be drawn)
  const prepare = (onProgress, { alive = () => true } = {}) => {
    if (!drawn) sizing.fit();
    return prepareScene({ renderer, roots: [scene], scene, camera, target: api.target ?? undefined, render: () => draw(16), onProgress, alive: () => alive() && !lost });
  };

  api = { renderer, scene, camera, resize, project, render, dispose, precompile, prepare, info, coarse, draw: null, onResize: null, target: undefined, get size() { return sizing.size; }, get lost() { return lost; } };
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
