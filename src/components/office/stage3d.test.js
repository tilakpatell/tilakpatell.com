import { beforeEach, describe, expect, it, vi } from 'vitest';

// the renderer needs a browser; a stand-in records what's asked of it, in
// order, beside the scene's own sizing and drawing
const log = [];
vi.mock('three', async (orig) => {
  const THREE = await orig();
  class WebGLRenderer {
    shadowMap = { enabled: false };
    info = { render: { calls: 0, triangles: 0 }, memory: { geometries: 0, textures: 0 } };
    setPixelRatio(pr) {
      log.push(['setPixelRatio', pr]);
    }
    setSize(w, h) {
      log.push(['setSize', w, h]);
    }
    setDrawingBufferSize(w, h, pr) {
      log.push(['canvas', w, h, pr]);
    }
    render() {
      log.push(['render']);
    }
    dispose() {}
    lost = 0;
    getContext() {
      return { isContextLost: () => this.lost > 0 };
    }
    forceContextLoss() {
      this.lost += 1;
    }
  }
  return { ...THREE, WebGLRenderer };
});
// (the ladder's sharpness rungs are a weak device's, Low and Mid: these tests
// stand on one, but for the test that says High and Ultra keep theirs)
const device = { sharp: false };
vi.mock('../../lib/device', async (orig) => ({ ...(await orig()), pixelRatio: () => 2, holdsSharp: () => device.sharp }));
vi.mock('../../lib/three/frameGuard', () => ({ guard: () => ({}) }));
const released = [];
const freed = [];
vi.mock('../../lib/three/renderer', () => ({
  quiet: (r) => r,
  precompile: () => Promise.resolve(),
  releaseContext: (r) => released.push(r),
  disposeTree: (root) => freed.push(root),
}));
const outlived = [];
vi.mock('../../lib/three/outlivers', () => ({
  outlivers: () => ({ note() {}, release: () => outlived.push('released') }),
}));
vi.mock('../../lib/three/gpuWork', () => ({
  prepareScene: async ({ render }) => {
    log.push(['prepare']);
    render();
  },
}));

const { createStage } = await import('./stage3d');
const listeners = {};
const canvas = {
  addEventListener(type, fn) {
    listeners[type] = fn;
  },
  removeEventListener(type) {
    delete listeners[type];
  },
};

describe('the office stage’s size', () => {
  beforeEach(() => {
    log.length = 0;
  });

  it('notes a new size when asked and makes it at the next frame drawn, the canvas once', () => {
    const stage = createStage(canvas);
    log.length = 0;
    stage.resize(800.4, 600);
    expect(log).toEqual([]);
    expect(stage.size).toEqual({ w: 800, h: 600 });
    expect(stage.camera.aspect).toBeCloseTo(800 / 600);
    stage.render();
    expect(log).toEqual([['canvas', 800, 600, 2], ['render']]);
    stage.render();
    expect(log).toEqual([['canvas', 800, 600, 2], ['render'], ['render']]);
  });

  it('sizes a scene’s own passes in the frame that makes the canvas, before they draw', () => {
    const stage = createStage(canvas);
    stage.onResize = (w, h, pr) => log.push(['passes', w, h, pr]);
    stage.draw = () => log.push(['draw']);
    log.length = 0;
    stage.resize(640, 480);
    stage.resize(1280, 720);
    expect(log).toEqual([]);
    stage.render();
    expect(log).toEqual([['canvas', 1280, 720, 2], ['passes', 1280, 720, 2], ['draw']]);
  });

  it('makes a quality step’s resolution at the next frame drawn, not after the slow one that asked for it', () => {
    const stage = createStage(canvas);
    stage.resize(800, 600);
    stage.render();
    log.length = 0;
    // (three seconds' warming not judged, then a window of two seconds)
    for (let i = 0; i < 90; i++) stage.render(60);
    expect(stage.info().dpr).toBeCloseTo(1.7);
    const at = log.findIndex((e) => e[0] === 'canvas');
    expect(log[at]).toEqual(['canvas', 800, 600, 1.7]);
    expect(log[at + 1]).toEqual(['render']);
    expect(log.filter((e) => e[0] === 'canvas')).toHaveLength(1);
  });

  it('makes the size before the loading screen’s draws, while nothing’s been drawn', async () => {
    const stage = createStage(canvas);
    stage.resize(800, 600);
    log.length = 0;
    await stage.prepare();
    expect(log).toEqual([['canvas', 800, 600, 2], ['prepare'], ['render']]);
  });
});

describe('the office stage’s ladder', () => {
  beforeEach(() => {
    log.length = 0;
  });

  it('sheds a scene’s glow first, then sharpness in its buffers alone, and tells the scene', () => {
    const slow = [];
    const stage = createStage(canvas, { onSlow: (l) => slow.push(l) });
    stage.onResize = (w, h, pr) => log.push(['passes', w, h, pr]);
    stage.draw = () => log.push(['draw']);
    const bloom = { enabled: true };
    stage.usePasses({ bloom });
    stage.resize(800, 600);
    stage.render();
    expect(stage.info().rung).toBe('full');
    for (let i = 0; i < 90; i++) stage.render(60);
    expect(bloom.enabled).toBe(false);
    expect(stage.info().rung).toBe('bloom');
    expect(slow).toEqual([1]);
    log.length = 0;
    for (let i = 0; i < 40; i++) stage.render(60);
    expect(stage.info().rung).toBe('ratio');
    expect(stage.info().dpr).toBeCloseTo(1.7);
    // (the canvas kept at its ratio; the scene’s passes made at the new one)
    expect(log.filter((e) => e[0] === 'canvas')).toEqual([]);
    expect(log.find((e) => e[0] === 'passes')).toEqual(['passes', 800, 600, 1.7]);
  });

  it('climbs back once frames run clean, the glow last back on', () => {
    const stage = createStage(canvas);
    stage.onResize = () => {};
    stage.draw = () => {};
    const bloom = { enabled: true };
    stage.usePasses({ bloom });
    stage.resize(800, 600);
    for (let i = 0; i < 130; i++) stage.render(60);
    expect(stage.info().rung).toBe('ratio');
    for (let i = 0; i < 2000 && stage.info().rung !== 'full'; i++) stage.render(10);
    expect(stage.info().rung).toBe('full');
    expect(bloom.enabled).toBe(true);
    expect(stage.info().dpr).toBe(2);
  });

  it('on a device that keeps its sharpness, sheds the glow and the shadows and never a pixel', () => {
    device.sharp = true;
    try {
      const stage = createStage(canvas);
      stage.onResize = (w, h, pr) => log.push(['passes', w, h, pr]);
      stage.draw = () => {};
      const bloom = { enabled: true };
      stage.usePasses({ bloom });
      stage.renderer.shadowMap.enabled = true;
      stage.usePasses({ bloom });
      stage.resize(800, 600);
      stage.render();
      log.length = 0;
      for (let i = 0; i < 600; i++) stage.render(60);
      expect(bloom.enabled).toBe(false);
      expect(stage.renderer.shadowMap.enabled).toBe(false);
      expect(stage.info().rung).toBe('shadows');
      expect(stage.info().dpr).toBe(2);
      expect(log.filter((e) => e[0] === 'canvas' || e[0] === 'passes')).toEqual([]);
    } finally {
      device.sharp = false;
    }
  });

  it('turns shadows off at their rung and back on with the climb', () => {
    const stage = createStage(canvas);
    stage.resize(800, 600);
    for (let i = 0; i < 130 && stage.info().rung !== 'shadows'; i++) stage.render(60);
    expect(stage.info().rung).toBe('shadows');
    expect(stage.renderer.shadowMap.enabled).toBe(false);
    for (let i = 0; i < 2000 && stage.info().rung !== 'full'; i++) stage.render(10);
    expect(stage.renderer.shadowMap.enabled).toBe(true);
  });
});

describe('the office stage’s shadows', () => {
  it('never turns on shadows its scene turned off (Albuquerque on Mid)', () => {
    const stage = createStage(canvas);
    stage.renderer.shadowMap.enabled = false;
    stage.resize(800, 600);
    for (let i = 0; i < 200; i++) stage.render(60);
    for (let i = 0; i < 3000 && stage.info().rung !== 'full'; i++) stage.render(10);
    expect(stage.info().rung).toBe('full');
    expect(stage.renderer.shadowMap.enabled).toBe(false);
  });
});

describe('the office stage’s end', () => {
  beforeEach(() => {
    released.length = 0;
    freed.length = 0;
    outlived.length = 0;
  });

  it('frees the scene with its maps, lets go of what outlives it, and gives its context back, once', () => {
    const stage = createStage(canvas);
    stage.dispose();
    stage.dispose();
    expect(freed).toEqual([stage.scene]);
    expect(outlived).toEqual(['released']);
    expect(released).toHaveLength(1);
    released[0].forceContextLoss();
    expect(stage.renderer.lost).toBe(1);
    expect(listeners.webglcontextlost).toBeUndefined();
  });

  it('leaves the context alone once another stage has taken its canvas (a view mounted twice)', () => {
    const first = createStage(canvas);
    const second = createStage(canvas);
    first.dispose();
    released[0].forceContextLoss();
    expect(first.renderer.lost).toBe(0);
    expect(second.renderer.lost).toBe(0);
  });

  it('gives nothing back for a context already lost', () => {
    const stage = createStage(canvas);
    listeners.webglcontextlost({ preventDefault() {} });
    stage.dispose();
    expect(released).toEqual([]);
  });
});
