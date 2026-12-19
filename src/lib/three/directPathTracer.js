// Zero-rewrite `?pt=` hook for full-screen WebGPU `'nodes'` scenes that draw directly via
// `renderer.render(scene, camera)` instead of `gfx.post(...)`. Intercepts only top-level
// screen draws with a `PerspectiveCamera` and no active renderTarget or overrideMaterial.
import { createLivePathTracer, readPathTracerMode } from './livePathTracer';

export function installDirectRenderPathTracer(renderer, opts = {}) {
  if (!renderer?.backend?.isWebGPUBackend || typeof renderer.render !== 'function') return () => {};
  const modeCfg = opts.mode
    ? readPathTracerMode({ search: `?pt=${encodeURIComponent(opts.mode)}`, hash: '', stored: '' })
    : readPathTracerMode();
  if (!modeCfg.enabled) return () => {};
  const rawRender = renderer.render;
  const origRender = rawRender.bind(renderer);
  let ctrl = null;
  let boundScene = null;
  let boundCamera = null;
  let inPt = false;
  let disposed = false;

  renderer.render = function patchedRender(scene, camera, ...rest) {
    if (
      disposed ||
      inPt ||
      !scene ||
      !camera?.isPerspectiveCamera ||
      scene.overrideMaterial ||
      renderer.getRenderTarget?.() !== null
    ) {
      return origRender(scene, camera, ...rest);
    }
    if (!ctrl || boundScene !== scene || boundCamera !== camera) {
      ctrl?.dispose?.();
      boundScene = scene;
      boundCamera = camera;
      ctrl = createLivePathTracer(renderer, scene, camera, {
        ...modeCfg,
        ...opts,
        maxSamples: opts.maxSamples ?? modeCfg.targetSamples,
      });
      if (typeof window !== 'undefined') window.__WEBGPU_PT__ = ctrl;
    }
    inPt = true;
    try {
      const el = renderer.domElement;
      if (ctrl.renderFrame(el?.width || 0, el?.height || 0)) return undefined;
    } finally {
      inPt = false;
    }
    return origRender(scene, camera, ...rest);
  };

  return () => {
    disposed = true;
    ctrl?.dispose?.();
    ctrl = null;
    renderer.render = rawRender;
  };
}
