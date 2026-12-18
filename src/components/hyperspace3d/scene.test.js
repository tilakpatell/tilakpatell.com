import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { T } from './timeline';

const state = vi.hoisted(() => ({
  renderers: [],
  shaderFail: false,
  customDispose: vi.fn(),
  customUniforms: null,
}));

vi.mock('../../lib/device', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    device: () => ({ detail: 'low' }),
    holdsSharp: () => true,
  };
});

vi.mock('../../lib/jumpShip', () => ({
  jumpShip: () => null,
}));

vi.mock('../../lib/three/gpuWork', () => ({
  uploadSlices: () => Promise.resolve(),
  warmDraw: (_r, fn) => {
    fn();
    return Promise.resolve();
  },
}));

vi.mock('../../lib/three/renderer', () => ({
  maxRatio: (r) => r,
  precompile: () => Promise.resolve(),
  createRenderer: (canvas) => {
    const renderer = {
      autoClear: true,
      debug: { checkShaderErrors: state.shaderFail, onShaderError: null },
      setClearColor: vi.fn(),
      setClearAlpha: vi.fn(),
      getDrawingBufferSize: (v) => v.set(1920, 1080),
      render: vi.fn(() => {
        if (state.shaderFail && renderer.debug.onShaderError) {
          renderer.debug.onShaderError(
            { getShaderInfoLog: () => 'err', getProgramInfoLog: () => 'err' },
            {},
            {},
            {},
          );
        }
      }),
    };
    const gl = {
      canvas,
      lost: false,
      ratio: 1.5,
      renderer,
      setRatio: vi.fn(),
      setSize: vi.fn(),
      dispose: vi.fn(),
    };
    state.renderers.push(gl);
    return gl;
  },
}));

vi.mock('./tunnelStage', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    tunnelMaker: (name) => {
      if (name === 'custom') {
        return ({ view }) => {
          state.customUniforms = actual.blueTunnel({ view, load: () => ({ done: Promise.resolve(), cancel() {}, dispose() {} }) }).uniforms;
          return {
            name: 'custom',
            uniforms: state.customUniforms,
            frag: actual.blueTunnel({ view, load: () => ({ done: Promise.resolve(), cancel() {}, dispose() {} }) }).frag,
            update: ({ clock, amount, hole }) => {
              state.customUniforms.uTime.value = clock;
              state.customUniforms.uAmount.value = amount;
              state.customUniforms.uHole.value = hole;
            },
            light: () => actual.tunnelLight(0, 1),
            dispose: state.customDispose,
          };
        };
      }
      return actual.tunnelMaker(name);
    },
  };
});

describe('hyperspace3d scene', () => {
  let rafQueue;
  let nextRafId;
  let createdCanvases;
  let origDoc;
  let origWin;
  let origRaf;
  let origCaf;

  beforeEach(() => {
    vi.resetModules();
    state.renderers.length = 0;
    state.shaderFail = false;
    state.customDispose.mockClear();
    state.customUniforms = null;
    rafQueue = new Map();
    nextRafId = 1;
    createdCanvases = [];

    origDoc = globalThis.document;
    origWin = globalThis.window;
    origRaf = globalThis.requestAnimationFrame;
    origCaf = globalThis.cancelAnimationFrame;

    globalThis.document = {
      createElement: () => {
        let filterValue = '';
        const style = {};
        Object.defineProperty(style, 'backdropFilter', {
          get: () => filterValue,
          set: (v) => {
            filterValue = v;
            throw new Error('backdropFilter should never be mutated');
          },
          enumerable: true,
        });
        const el = {
          className: '',
          dataset: {},
          style,
          setAttribute: vi.fn(),
          remove: vi.fn(),
        };
        createdCanvases.push(el);
        return el;
      },
      body: { appendChild: vi.fn() },
    };
    globalThis.window = {
      innerWidth: 1920,
      innerHeight: 1080,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    globalThis.requestAnimationFrame = (cb) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    };
    globalThis.cancelAnimationFrame = (id) => {
      rafQueue.delete(id);
    };
  });

  afterEach(() => {
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = origCaf;
    vi.clearAllMocks();
  });

  const flushMicrotasks = async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  };

  const stepRaf = (now) => {
    const entries = [...rafQueue.entries()];
    rafQueue.clear();
    for (const [, cb] of entries) cb(now);
  };

  const stepFrames = (fromNow, toNow) => {
    for (let now = fromNow; now < toNow; ) {
      now = Math.min(toNow, now + 16);
      stepRaf(now);
    }
  };

  it('stops cleanly without a TDZ ReferenceError when a custom tunnel is active', async () => {
    const { run } = await import('./scene');
    const jump = run({ tunnel: 'custom', seed: 7 });
    await flushMicrotasks();
    expect(() => jump.stop()).not.toThrow();
    expect(state.customDispose).toHaveBeenCalledTimes(1);
  });

  it('disposes custom tunnel when shaders fail in dev check', async () => {
    state.shaderFail = true;
    const { run } = await import('./scene');
    expect(() => run({ tunnel: 'custom', seed: 3 })).toThrow('hyperspace shaders failed');
    expect(state.customDispose).toHaveBeenCalledTimes(1);
  });

  it('opens uHole on ordinary exit with amount=1 outside the hole, radial flash, and no backdropFilter', async () => {
    const { run } = await import('./scene');
    const onDone = vi.fn();
    const onExit = vi.fn();
    const jump = run({ onDone, onExit });
    await flushMicrotasks();

    // First frame at t = 0
    stepRaf(1000);
    const gl = state.renderers[0];
    const [renderedScene] = gl.renderer.render.mock.calls.at(-1);
    const meshes = renderedScene.children.filter((c) => c.isMesh);
    const tunnelMesh = meshes.find((m) => m.material.uniforms?.uHole);
    const flashMesh = meshes.find((m) => m.material.uniforms?.uFlash);

    expect(flashMesh.material.uniforms.uView).toBeDefined();
    expect(flashMesh.material.fragmentShader).toContain('exp(-r2 / 0.14)');
    expect(flashMesh.material.fragmentShader).toContain('0.35 * exp(-r2 / 0.95)');

    // Inside tunnel (by 1420 ms streaks have melted cleanly to 0 over the clouds)
    stepFrames(1000, 1000 + 1420);
    const starsMesh = meshes.find((m) => m.material.uniforms?.uTravel);
    expect(tunnelMesh.material.uniforms.uHole.value).toBe(0);
    expect(tunnelMesh.material.uniforms.uAmount.value).toBe(1);
    expect(starsMesh.visible).toBe(false);

    // Mid-exit (T.tunnel .. T.end): uHole expands smoothly and clearAlpha = 0
    const midOut = T.tunnel + (T.end - T.tunnel) * 0.5;
    stepFrames(1000 + 1420, 1000 + midOut);
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(tunnelMesh.material.uniforms.uHole.value).toBeGreaterThan(0.5);
    expect(tunnelMesh.material.uniforms.uAmount.value).toBe(1);
    expect(gl.renderer.setClearAlpha).toHaveBeenLastCalledWith(0);

    // End of exit (T.end): uHole past corners, onDone called
    stepFrames(1000 + midOut, 1000 + T.end);
    expect(tunnelMesh.material.uniforms.uHole.value).toBeGreaterThan(3);
    expect(onDone).toHaveBeenCalledTimes(1);

    expect(() => jump.stop()).not.toThrow();
  });

  it('keeps entry opaque from frame 1 until T.tunnel, then clears alpha as uHole opens', async () => {
    const { run } = await import('./scene');
    const jump = run({ entry: true });
    await flushMicrotasks();

    // Frame 1 starts at T.drift for entry
    stepRaf(1000);
    const gl = state.renderers[0];
    expect(gl.renderer.setClearAlpha).toHaveBeenLastCalledWith(1);

    // Just before T.tunnel: still opaque; past T.tunnel, out > 0 -> clearAlpha = 0
    stepFrames(1000, 1000 + T.tunnel - T.drift - 10);
    expect(gl.renderer.setClearAlpha).toHaveBeenLastCalledWith(1);
    stepFrames(1000 + T.tunnel - T.drift - 10, 1000 + T.tunnel - T.drift + 20);
    expect(gl.renderer.setClearAlpha).toHaveBeenLastCalledWith(0);

    jump.stop();
  });
});
