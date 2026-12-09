/* global window, WebGL2RenderingContext, WebGLRenderingContext, HTMLImageElement, HTMLCanvasElement, GPUDevice, GPURenderPassEncoder, GPURenderBundleEncoder */
// What a measuring script records in the page, and where a phase's
// main-thread time went: scripts/perf-probe.mjs's, shared with the checks
// that stand at fixed poses (scripts/hogwarts-check.mjs). `recorder` is put
// in the page whole (addInitScript), so it reads nothing outside itself.

// ── what's recorded in the page ──
// A rAF of its own (one a frame), the GL calls that cost (shader links,
// uploads) counted and timed per frame, draws and triangles counted, and
// the browser's long animation frames with the scripts in them.
export function recorder() {
  const zero = () => ({ links: 0, compiles: 0, glMs: 0, drawMs: 0, tex: 0, texBytes: 0, buf: 0, bufBytes: 0, draws: 0, tris: 0, slow: '', sized: new Set(), main: 0, pipes: 0 });
  let cur = zero();
  // (mid: the shaders three made in the middle of a frame so far, as the
  // frame guard counts them in development: lib/three/frameGuard.js)
  // (the fields' order is scripts/lib/perf-stats.mjs's F)
  const frames = []; // [t, links, texUploads, texMB, bufMB, draws, tris, glMs, drawMs, slow, mid, sizes, main, gpu, pipes, progs]
  const stacks = new Map(); // a slow GL call's callers → ms
  const loaf = [];
  // (programs live: GL's made less deleted, and WebGPU's pipelines made,
  // which three keeps for the page's life)
  let glLive = 0;
  let gpuMade = 0;
  // (the chip's own time where the runtime keeps the G1 clock, lib/three/
  // gpuTime: a 'nodes' world on WebGPU; null anywhere else, never 0)
  const gpuNow = () => {
    const clock = window.__RUNTIME__?.gpuClock;
    return clock?.available ? (clock.last ?? null) : null;
  };
  // Every requestAnimationFrame callback timed: the main thread's share of a
  // frame, whoever's loop it is (the runtime's, three's setAnimationLoop, a
  // world's own), where a long frame's attribution (LoAF) says only that a
  // frame was long. The recorder's own tick goes through the untouched one.
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) =>
    raf((t) => {
      const t0 = performance.now();
      try {
        return cb(t);
      } finally {
        cur.main += performance.now() - t0;
      }
    });
  const tick = () => {
    const c = cur;
    frames.push([performance.now(), c.links, c.tex, c.texBytes / 1048576, c.bufBytes / 1048576, c.draws, c.tris, c.glMs, c.drawMs, c.slow, window.__tpGuardSlips ?? 0, c.sized.size, c.main, gpuNow(), c.pipes, glLive + gpuMade]);
    cur = zero();
    raf(tick);
  };
  raf(tick);
  const timed = (proto, name, add) => {
    const fn = proto[name];
    if (typeof fn !== 'function') return;
    proto[name] = function (...a) {
      const t0 = performance.now();
      try {
        return fn.apply(this, a);
      } finally {
        const ms = performance.now() - t0;
        cur.glMs += ms;
        // (the slowest call of the frame, named: what a stall waited in, and
        // whose canvas it was, where the page draws on more than one)
        const who = this?.canvas?.className ? `@${String(this.canvas.className).split(' ')[0]}` : '';
        if (ms > 20 && !cur.slow.includes(`${name}${who} `)) cur.slow += `${name}${who} ${Math.round(ms)}ms `;
        // (who asked, for the slow ones: the stack's first frames outside three)
        if (ms > 20) {
          const at = (new Error().stack ?? '')
            .split('\n')
            .slice(2)
            .map((l) => l.trim().replace(/^at /, '').replace(/\(?https?:\/\/[^/]+\//, '(').replace(/\?[^:)]*/, ''))
            .filter((l) => !l.includes('recorder') && !l.includes('three.core') && !l.includes('deps/three.js'))
            .slice(0, 3)
            .join(' < ');
          const key = `${name}${who}: ${at}`;
          stacks.set(key, (stacks.get(key) ?? 0) + ms);
        }
        add?.(a);
      }
    };
  };
  // (TRACE times the draws too: a draw whose shader is still linking waits
  // for it, and that wait shows here; it costs a little on every draw)
  const trace = Boolean(window.__probeTrace);
  const counted = (proto, name, add) => {
    const fn = proto[name];
    if (typeof fn !== 'function') return;
    // (add is called on the object called, so an encoder's counts can be its own)
    proto[name] = trace
      ? function (...a) {
          add.call(this, a);
          const t0 = performance.now();
          try {
            return fn.apply(this, a);
          } finally {
            cur.drawMs += performance.now() - t0;
          }
        }
      : function (...a) {
          add.call(this, a);
          return fn.apply(this, a);
        };
  };
  const side = (s) => (s ? [s.width ?? s.naturalWidth ?? s.videoWidth ?? 0, s.height ?? s.naturalHeight ?? s.videoHeight ?? 0] : [0, 0]);
  const texBytes = (a) => {
    // (target, level, internal, w, h, border, format, type, pixels) or (target, level, internal, format, type, source)
    if (a.length >= 8 && typeof a[3] === 'number' && typeof a[4] === 'number') return a[3] * a[4] * 4;
    const [w, h] = side(a[a.length - 1] instanceof HTMLImageElement || typeof a[a.length - 1] === 'object' ? a[a.length - 1] : null);
    return w * h * 4;
  };
  const TRIANGLES = 4;
  // (a WebGL canvas given a new width or height: its drawing buffer made
  // again, which waits on the graphics chip, a stall with no GL call in it;
  // counted once a canvas a frame)
  const webgl = new WeakSet();
  // (the kinds of context the page made, for a world off the runtime, which
  // has no rt.gfx to say what it drew on)
  const kinds = new Set();
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...a) {
    const ctx = getContext.call(this, type, ...a);
    if (ctx && /webgl/.test(type)) webgl.add(this);
    if (ctx && /webgl|webgpu/.test(type)) kinds.add(type);
    return ctx;
  };
  for (const k of ['width', 'height']) {
    const d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, k);
    Object.defineProperty(HTMLCanvasElement.prototype, k, {
      configurable: true,
      enumerable: d.enumerable,
      get() {
        return d.get.call(this);
      },
      set(v) {
        if (!webgl.has(this) || d.get.call(this) === v >>> 0) {
          d.set.call(this, v);
          return;
        }
        const t0 = performance.now();
        d.set.call(this, v);
        const ms = performance.now() - t0;
        cur.sized.add(this);
        cur.glMs += ms;
        if (ms > 20) cur.slow += `canvas ${k} ${Math.round(ms)}ms `;
      },
    });
  }
  for (const C of [typeof WebGL2RenderingContext !== 'undefined' ? WebGL2RenderingContext : null, typeof WebGLRenderingContext !== 'undefined' ? WebGLRenderingContext : null]) {
    if (!C) continue;
    const p = C.prototype;
    timed(p, 'linkProgram', () => (cur.links += 1));
    timed(p, 'compileShader', () => (cur.compiles += 1));
    timed(p, 'getProgramParameter');
    timed(p, 'getShaderParameter');
    timed(p, 'texImage2D', (a) => {
      cur.tex += 1;
      cur.texBytes += texBytes(a);
    });
    timed(p, 'texSubImage2D', (a) => {
      // (target, level, x, y, w, h, format, type, pixels) or (target, level, x, y, format, type, source)
      cur.tex += 1;
      cur.texBytes += a.length >= 9 ? (a[4] || 0) * (a[5] || 0) * 4 : texBytes(a.slice(0, 2).concat(a.slice(4)));
    });
    timed(p, 'texImage3D', (a) => {
      cur.tex += 1;
      cur.texBytes += (a[3] || 0) * (a[4] || 0) * (a[5] || 1) * 4;
    });
    timed(p, 'texStorage2D', (a) => {
      cur.tex += 1;
      cur.texBytes += (a[3] || 0) * (a[4] || 0) * 4 * 1.33;
    });
    timed(p, 'compressedTexImage2D', (a) => {
      cur.tex += 1;
      cur.texBytes += a[6]?.byteLength ?? 0;
    });
    timed(p, 'compressedTexSubImage2D', (a) => {
      cur.tex += 1;
      cur.texBytes += a[8]?.byteLength ?? 0;
    });
    timed(p, 'generateMipmap');
    timed(p, 'bufferData', (a) => {
      cur.buf += 1;
      cur.bufBytes += typeof a[1] === 'number' ? a[1] : (a[1]?.byteLength ?? 0);
    });
    timed(p, 'bufferSubData', (a) => {
      cur.buf += 1;
      // (what goes up, not the array it's taken from: three sends a range of
      // an attribute as srcOffset and length, in elements, and counting the
      // whole array overstated a frame's uploads twenty-fold)
      const src = a[2];
      const bpe = src?.BYTES_PER_ELEMENT ?? 1;
      cur.bufBytes += a[4] ? a[4] * bpe : Math.max(0, (src?.byteLength ?? 0) - (a[3] ?? 0) * bpe);
    });
    timed(p, 'readPixels');
    counted(p, 'drawElements', (a) => {
      cur.draws += 1;
      if (a[0] === TRIANGLES) cur.tris += a[1] / 3;
    });
    counted(p, 'drawArrays', (a) => {
      cur.draws += 1;
      if (a[0] === TRIANGLES) cur.tris += a[2] / 3;
    });
    counted(p, 'drawElementsInstanced', (a) => {
      cur.draws += 1;
      if (a[0] === TRIANGLES) cur.tris += (a[1] / 3) * a[4];
    });
    counted(p, 'drawArraysInstanced', (a) => {
      cur.draws += 1;
      if (a[0] === TRIANGLES) cur.tris += (a[2] / 3) * a[3];
    });
    counted(p, 'createProgram', () => (glLive += 1));
    counted(p, 'deleteProgram', (a) => a[0] && (glLive -= 1));
  }
  // The same on WebGPU: pipelines made (each a shader build and a driver
  // compile: a hitch when it comes in play, the every-world hand-off's item
  // 1), draws and triangles from the pass encoders, and a render bundle's
  // draws counted on every frame that executes it (encoded once, drawn each
  // time). A pipeline's topology is kept so only triangle lists count as
  // triangles, as GL's TRIANGLES does.
  if (typeof GPUDevice !== 'undefined') {
    const topology = new WeakMap(); // pipeline → its primitive topology
    const using = new WeakMap(); // encoder → the topology of its pipeline
    const inBundle = new WeakMap(); // bundle encoder, then bundle → { draws, tris }
    const kept = (d) => d?.primitive?.topology ?? 'triangle-list';
    for (const name of ['createRenderPipeline', 'createComputePipeline']) {
      const fn = GPUDevice.prototype[name];
      if (typeof fn !== 'function') continue;
      GPUDevice.prototype[name] = function (d, ...a) {
        cur.pipes += 1;
        gpuMade += 1;
        const t0 = performance.now();
        const made = fn.call(this, d, ...a);
        const ms = performance.now() - t0;
        cur.glMs += ms;
        if (ms > 20) cur.slow += `${name} ${Math.round(ms)}ms `;
        if (name === 'createRenderPipeline') topology.set(made, kept(d));
        return made;
      };
    }
    for (const name of ['createRenderPipelineAsync', 'createComputePipelineAsync']) {
      const fn = GPUDevice.prototype[name];
      if (typeof fn !== 'function') continue;
      GPUDevice.prototype[name] = function (d, ...a) {
        cur.pipes += 1;
        gpuMade += 1;
        const made = fn.call(this, d, ...a);
        if (name === 'createRenderPipelineAsync') made.then((pl) => topology.set(pl, kept(d))).catch(() => {});
        return made;
      };
    }
    const into = (counts, verts, instances) => {
      counts.draws += 1;
      counts.tris += (verts / 3) * (instances ?? 1);
    };
    const encoders = [typeof GPURenderPassEncoder !== 'undefined' ? GPURenderPassEncoder : null, typeof GPURenderBundleEncoder !== 'undefined' ? GPURenderBundleEncoder : null];
    for (const E of encoders) {
      if (!E) continue;
      const q = E.prototype;
      const bundle = E !== encoders[0];
      const counts = (enc) => {
        if (!bundle) return cur;
        let c = inBundle.get(enc);
        if (!c) inBundle.set(enc, (c = { draws: 0, tris: 0 }));
        return c;
      };
      counted(q, 'setPipeline', function (a) {
        using.set(this, topology.get(a[0]) ?? 'triangle-list');
      });
      for (const [name, verts, inst] of [
        ['draw', 0, 1],
        ['drawIndexed', 0, 1],
      ]) {
        counted(q, name, function (a) {
          const c = counts(this);
          if ((using.get(this) ?? 'triangle-list') === 'triangle-list') into(c, a[verts] || 0, a[inst]);
          else c.draws += 1;
        });
      }
      for (const name of ['drawIndirect', 'drawIndexedIndirect']) {
        counted(q, name, function () {
          counts(this).draws += 1;
        });
      }
      if (bundle) {
        const finish = q.finish;
        q.finish = function (...a) {
          const made = finish.apply(this, a);
          inBundle.set(made, inBundle.get(this) ?? { draws: 0, tris: 0 });
          return made;
        };
      }
    }
    if (encoders[0]) {
      counted(encoders[0].prototype, 'executeBundles', (a) => {
        for (const b of a[0] ?? []) {
          const c = inBundle.get(b);
          if (!c) continue;
          cur.draws += c.draws;
          cur.tris += c.tris;
        }
      });
    }
  }
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        loaf.push({
          t: e.startTime,
          ms: Math.round(e.duration),
          block: Math.round(e.blockingDuration ?? 0),
          scripts: (e.scripts ?? [])
            .filter((s) => s.duration > 8)
            .map((s) => ({ ms: Math.round(s.duration), fn: s.sourceFunctionName || s.invoker || '', url: (s.sourceURL || '').replace(/^.*\/(src|node_modules)\//, '$1/').replace(/\?.*$/, ''), at: s.sourceCharPosition })),
        });
      }
    }).observe({ type: 'long-animation-frame', buffered: true });
  } catch {
    /* no LoAF in this browser */
  }
  window.__probe = {
    take() {
      return { frames, loaf, kinds: [...kinds], origin: performance.timeOrigin, heap: performance.memory?.usedJSHeapSize ?? null, stacks: [...stacks.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8) };
    },
  };
}

// ── where a phase's main-thread time went (PROFILE=1): the heaviest
// functions by self time, named with their file ──
export function hot(profile, top = 12) {
  const self = new Map();
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const dt = profile.timeDeltas ?? [];
  for (let i = 0; i < profile.samples.length; i++) {
    const n = byId.get(profile.samples[i]);
    if (!n) continue;
    const { functionName, url, lineNumber } = n.callFrame;
    if (functionName === '(idle)' || functionName === '(program)') continue;
    const key = `${functionName || '(anon)'}@${(url || '').replace(/^.*\/(src|node_modules|deps)\//, '').replace(/\?.*$/, '')}:${lineNumber + 1}`;
    self.set(key, (self.get(key) ?? 0) + (dt[i] ?? 0) / 1000);
  }
  return [...self.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, top)
    .map(([k, ms]) => `${Math.round(ms)}ms ${k}`)
    .join(' | ');
}
