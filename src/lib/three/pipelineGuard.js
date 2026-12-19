// No frame waits for a shader on WebGPU. three's node renderer builds an
// object's shader the first time it is drawn (TSL to WGSL: 30 to 90 ms of
// JavaScript for a lit level material on Hoth, where every instanced mesh
// is its own program) and then makes its render pipeline with
// `device.createRenderPipeline`, where the browser compiles it for the
// chip and the frame waits again. A level streaming in brings a few new
// materials a frame, so the world hitched for seconds while it loaded
// (Hoth at ultra: 14 s of the 20 s load inside such frames, and a 4.5 s one
// as the first soldiers arrived), and again whenever something new came
// into view. The classic renderer has lib/three/frameGuard for this; this
// is the node renderer's, in three parts, the first two paths three has already:
//
// - Shaders are built off the frame. An object whose shader is neither
//   built nor cached under its key is left out of the frame, and once the
//   frame is over its build is queued with `Nodes.getForRenderDeferred`
//   (`buildAsync`: one at a time, yielding to the browser between its
//   stages); it is drawn from the frame its shader lands in. The builder
//   asks its renderer for the render target and the MRT as it builds (tone
//   mapping, the colour space, the outputs), and off the frame those are
//   not the object's pass, so each deferred build is given a stand-in
//   renderer that answers with the pass the object was drawn in and hands
//   everything else to the real one, whose own state is never touched. A
//   pass's override material (the shadow depth material, whose nodes three
//   swaps per object inside the draw) and a post pass's own quad keep the
//   frame's build: an override read later would be another object's, and
//   the chain's quads are few, built once.
// - Pipelines are made asynchronously. `compileAsync` makes them through
//   `createRenderPipelineAsync`, and `_renderObjectDirect` skips the draw
//   of an object whose pipeline is not ready (`Pipelines.isReady`). The
//   guard turns that on for every draw: `Pipelines.getForRender`, asked
//   with no promise list (the frame's own path), is given one.
//
// - Nothing is built to be thrown away. Disposing a material three has a
//   render object for asks that object for its bindings, and one the guard
//   held out has none: three would build its shader in that call. Such an
//   object is forgotten without it.
//
// Each landing asks for a frame (`invalidate`), so a still world shows
// what it held back.
//
// On the WebGL 2 backend too, but `framed`: only what is drawn inside
// `holding(fn)` is held back, which the runtime puts round each frame's
// step and draw (src/runtime/runtime.js), where the next frame draws it
// again. three's WebGL 2 backend, given a promise list, links a program in
// the background where the browser has KHR_parallel_shader_compile (and
// `Pipelines.isReady` holds the draw until it has), and the shaders are the
// same JavaScript to build on either backend. A draw made once outside the
// frames (a PMREM bake, which would be held and never drawn again, so its
// environment stayed empty: the risk the P5 lane's review found; a world's
// calibration) builds and links in the call, as the WebGL 2 backend always
// did. Kept to WebGPU, the WebGL 2 fallback (Firefox, an older Safari, a chip
// refused WebGPU) built every new material inside the frame it was first
// drawn in: on the Road's seam into Weathertop, 2.4 s of the main thread's
// 3.8 s in frames, 34 of them over 100 ms (lab/road/probe-hitch.mjs).
//
// guardPipelines(renderer, { invalidate, run, framed }) → { pending(), held(), holding(fn, a, b, c, d), dispose() } | null
//   (`framed`, on the WebGL 2 backend by default: hold back only inside holding(), which returns fn(a, b, c, d))
// guardOf(renderer) → the guard on a renderer, or null (a world's waiting
//   screen reads pending() and held() to know when its first frames will not hitch)
// rendererAs(renderer, pass) → the stand-in: getMRT() and getRenderTarget() answer the pass's, the rest is the renderer's

// builds three runs back to back before the chain breaks for a timer
// task: a run is the most the page waits for a turn (four builds of 40
// to 90 ms)
const RUN = 4;

export const guardOf = (renderer) => renderer?._pipelines?.__guard ?? null;

export function rendererAs(renderer, pass) {
  // (a build that draws for itself, as the PMREM generator does, saves
  // the target it is told and puts it back after: told the pass's, it
  // would put the pass's on the real renderer between frames, so a set of
  // the pass's target is the real one's own target back)
  let before = { target: undefined, mrt: undefined };
  const setTarget = (t, ...rest) => {
    if (t === pass.target && before.target !== undefined) {
      renderer.setRenderTarget(before.target, ...rest);
      before.target = undefined;
      return;
    }
    if (before.target === undefined) before.target = renderer.getRenderTarget();
    renderer.setRenderTarget(t, ...rest);
  };
  const setMRT = (m) => {
    if (m === pass.mrt && before.mrt !== undefined) {
      renderer.setMRT(before.mrt);
      before.mrt = undefined;
      return;
    }
    if (before.mrt === undefined) before.mrt = renderer.getMRT();
    renderer.setMRT(m);
  };
  return new Proxy(renderer, {
    get(target, key) {
      if (key === 'getMRT') return () => pass.mrt;
      if (key === 'getRenderTarget') return () => pass.target;
      if (key === 'setRenderTarget') return setTarget;
      if (key === 'setMRT') return setMRT;
      const v = Reflect.get(target, key);
      return typeof v === 'function' ? v.bind(target) : v;
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
}

export function guardPipelines(renderer, { invalidate = null, run = RUN, framed = Boolean(renderer?.backend?.isWebGLBackend) } = {}) {
  const pipelines = renderer?._pipelines;
  if (!pipelines || typeof pipelines.getForRender !== 'function') return null;
  if (pipelines.__guard) return pipelines.__guard;
  // (inside holding(fn): framed, nothing is held back outside one)
  let framing = 0;
  const holds = () => !framed || framing > 0;
  const origGet = pipelines.getForRender;
  // (the draw's own entry, after three has swapped in a pass's override
  // material: the render object looked up here is the one three draws)
  const origDraw = renderer._renderObjectDirect;
  let pending = 0;
  let held = 0;
  let armed = false;
  const landed = () => {
    pending--;
    invalidate?.();
  };
  // (one array for every lookup: this runs once per render object per pass,
  // thousands of times a frame, and a fresh [] each time was that many
  // arrays for the collector; both backends push their promises into it
  // before getForRender returns and keep no hold on it)
  const made = [];
  pipelines.getForRender = function (renderObject, promises = null) {
    if (promises !== null || !holds()) return origGet.call(this, renderObject, promises);
    made.length = 0;
    const pipeline = origGet.call(this, renderObject, made);
    for (let i = 0; i < made.length; i++) {
      pending++;
      made[i].then(landed, landed);
    }
    made.length = 0;
    return pipeline;
  };
  const nodes = renderer._nodes;
  const objects = renderer._objects;
  const deferred = Boolean(nodes?.getForRenderDeferred && nodes._createNodeBuilder && nodes.nodeBuilderCache && objects?.get && typeof origDraw === 'function');
  const handled = renderer._handleObjectFunction === origDraw;
  const origCreate = nodes?._createNodeBuilder;
  // (a deferred build's builder sees the pass the object was drawn in)
  const createAs = function (ro, material) {
    const builder = origCreate.call(this, ro, material);
    if (builder && ro?.__pass) builder.renderer = rendererAs(renderer, ro.__pass);
    return builder;
  };
  // The builds are queued once the frame is over, so the frame's own draw
  // never starts one. three's buildAsync yields between its stages with
  // scheduler.yield(), whose continuations go ahead of any new task of
  // their priority, and its chain goes on to the next queued build in the
  // microtask of the last one's landing: the whole queue was one run of
  // continuations until the last build landed, and for those seconds
  // nothing of normal priority ran: not React's commits (the HUD stood on
  // the spawn screen 6 to 9 s after the deploy the sim had taken at once),
  // not a timer. The chain is kept (a build handed over on its own, from a
  // timer or a frame callback, took 150 to 300 ms where the chain's take
  // 40, and Hoth's props stayed out of the picture for half a minute) and
  // broken every RUN builds for a timer task instead (processInRuns).
  const queued = [];
  let scheduled = false;
  const queue = (ro) => {
    queued.push(ro);
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      const list = queued.splice(0);
      for (const r of list) nodes.getForRenderDeferred(r);
    });
  };
  // three's chain goes on to the next queued build in the microtask of the
  // last one's landing; every RUN builds it goes on from a timer task
  // instead, in line with the page's own, so React commits and timers fire
  // within a run's worth
  const origProcess = nodes?._processBuildQueue;
  let done = 0;
  const processInRuns = function () {
    if (this._buildInProgress) return;
    if (this._buildQueue.length === 0) {
      done = 0;
      return;
    }
    if (done >= run) {
      // (the build the timer starts is the first of the next run)
      done = 1;
      setTimeout(() => origProcess.call(this), 0);
      return;
    }
    done++;
    origProcess.call(this);
  };
  // (a frame asked for once the held objects may have landed)
  const rearm = () => {
    if (armed || typeof requestAnimationFrame !== 'function') return;
    armed = true;
    requestAnimationFrame(() => {
      armed = false;
      if (held) {
        held = 0;
        invalidate?.();
      }
    });
  };
  if (deferred) {
    renderer._renderObjectDirect = function (object, material, scene, camera, lightsNode, group, clippingContext, passId) {
      const inFrame = material === scene?.overrideMaterial || object === scene || object?.isQuadMesh === true;
      if (!inFrame && holds()) {
        const ro = objects.get(object, material, scene, camera, lightsNode, this._currentRenderContext, clippingContext, passId);
        const built = nodes.get(ro).nodeBuilderState !== undefined || nodes.nodeBuilderCache.has(nodes.getForRenderCacheKey(ro));
        if (!built) {
          held++;
          rearm();
          if (ro.__pass === undefined) {
            ro.__pass = { mrt: this._mrt ?? null, target: this._renderTarget ?? null };
            queue(ro);
          }
          return undefined;
        }
      }
      return origDraw.call(this, object, material, scene, camera, lightsNode, group, clippingContext, passId);
    };
    // (three keeps the entry in a field of its own, set at construction)
    if (handled) renderer._handleObjectFunction = renderer._renderObjectDirect;
    nodes._createNodeBuilder = createAs;
    if (typeof origProcess === 'function') nodes._processBuildQueue = processInRuns;
  }
  // A render object held out of every frame was never built, and three's
  // Bindings.deleteForRender asks it for its bindings to destroy them,
  // which builds its shader there and then to throw it away (a soldier's
  // first cut disposed as the level's cut lands: each held material of the
  // body, in each pass, built in the one task: 2.5 s on Hoth's built site,
  // where the level's cut arrives before the first one's builds have run).
  // One with no bindings and no builder state has nothing to destroy, and
  // is forgotten as it is.
  const bindings = renderer._bindings;
  const origDelete = bindings?.deleteForRender;
  const deleteBuilt = function (ro) {
    if (!ro._bindings && !ro._nodeBuilderState && nodes?.get(ro).nodeBuilderState === undefined) return this.delete(ro);
    return origDelete.call(this, ro);
  };
  if (typeof origDelete === 'function' && typeof bindings.delete === 'function') bindings.deleteForRender = deleteBuilt;
  // three keeps a scene's lights in one node, and a render over puts back
  // what it held before (Lighting's beginRender and finishRender, for a
  // render inside a render). So between frames a scene drawn once a frame
  // holds no lights, and a shader built off the frame was built unlit:
  // every lit material of Middle-earth's chapters drew black on WebGPU,
  // their ground only the house look's shade (the Road kept its lights
  // because compileAsync sets them and puts nothing back). The lights a
  // frame's render drew under stay in the scene's node once that scene's
  // render is over (a chain's passes draw the scene inside the render of
  // their quad, a scene of its own); a render of the same scene inside
  // one still gives back the outer's.
  const lighting = renderer.lighting;
  const origBegin = lighting?.beginRender;
  const origFinish = lighting?.finishRender;
  const depth = new WeakMap(); // scene → its renders under way
  const own = (scene) => Boolean(scene?.isScene || scene?.isGroup);
  const beginCounting = function (scene) {
    if (own(scene)) depth.set(scene, (depth.get(scene) ?? 0) + 1);
    return origBegin.call(this, scene);
  };
  const finishKeeping = function (scene) {
    const drawn = this.getNode(scene).getLights();
    origFinish.call(this, scene);
    if (!own(scene)) return;
    const d = Math.max(0, (depth.get(scene) ?? 1) - 1);
    depth.set(scene, d);
    if (d === 0) this.getNode(scene).setLights(drawn);
  };
  if (deferred && typeof origBegin === 'function' && typeof origFinish === 'function') {
    lighting.beginRender = beginCounting;
    lighting.finishRender = finishKeeping;
  }
  const guard = {
    pending: () => pending,
    held: () => held,
    // (up to four values handed on, not gathered: the runtime calls it every frame)
    holding(fn, a, b, c, d) {
      framing++;
      try {
        return fn(a, b, c, d);
      } finally {
        framing--;
      }
    },
    dispose() {
      if (pipelines.getForRender === guard.wrappedGet) pipelines.getForRender = origGet;
      if (deferred && renderer._renderObjectDirect === guard.wrappedDraw) {
        renderer._renderObjectDirect = origDraw;
        if (renderer._handleObjectFunction === guard.wrappedDraw) renderer._handleObjectFunction = origDraw;
        if (nodes._createNodeBuilder === createAs) nodes._createNodeBuilder = origCreate;
        if (nodes._processBuildQueue === processInRuns) nodes._processBuildQueue = origProcess;
      }
      if (bindings && bindings.deleteForRender === deleteBuilt) bindings.deleteForRender = origDelete;
      if (lighting && lighting.finishRender === finishKeeping) {
        lighting.beginRender = origBegin;
        lighting.finishRender = origFinish;
      }
      delete pipelines.__guard;
    },
  };
  guard.wrappedGet = pipelines.getForRender;
  guard.wrappedDraw = renderer._renderObjectDirect;
  pipelines.__guard = guard;
  return guard;
}
