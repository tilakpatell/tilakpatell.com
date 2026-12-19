import { afterEach, describe, expect, it, vi } from 'vitest';

// the world a stage is made on: its renderer, its views and its chain, recorded
const world = { current: null };
vi.mock('../module', async (original) => ({ ...(await original()), engineNow: () => world.current }));
// (a device row for a test, or the real one)
const fitNow = { current: null };
vi.mock('../../../lib/device', async (original) => {
  const m = await original();
  return { ...m, budget: () => fitNow.current ?? m.budget() };
});
const HIGH = { tier: 'high', ratio: 2, minRatio: 1.25, antialias: true, samples: 4, shadows: true, shadowMap: 2048, bloom: 1, aniso: 16, stars: 1 };
const { createStage } = await import('./stage');

const fakeWorld = () => {
  const built = [];
  const drawn = [];
  const renderer = { shadowMap: { enabled: false }, render: vi.fn() };
  const view = {
    resize: vi.fn(),
    setRatio: vi.fn(),
    draw: (fn) => (fn(), drawn.push('draw')),
    drawNow: (fn) => (fn(), drawn.push('drawNow')),
    dispose: vi.fn(),
  };
  const gfx = {
    renderer,
    post: (passes) => {
      const p = {
        passes,
        render: vi.fn(),
        ready: Promise.resolve(),
        compile: () => Promise.resolve(),
        dispose: vi.fn(),
      };
      built.push(p);
      return p;
    },
    compile: vi.fn(() => Promise.resolve()),
    upload: vi.fn(),
  };
  const stages = [];
  return {
    built,
    drawn,
    view,
    stages,
    renderer,
    rt: { gfx },
    views: { add: vi.fn(() => view), enter: vi.fn() },
    stage: (s) => (stages.push(s), () => {}),
  };
};

afterEach(() => {
  world.current = null;
  fitNow.current = null;
  vi.restoreAllMocks();
});

describe('a Middle-earth stage on the node renderer', () => {
  it('draws through the node chain: the scene, bloom, the grade', () => {
    const w = (world.current = fakeWorld());
    const s = createStage({}, { soft: false, occlusion: false });
    expect(w.built[0].passes.map((p) => p.kind)).toEqual(['render', 'bloom', 'grade', 'output']);
    expect(typeof w.built[0].passes[2].node).toBe('function');
    s.resize(400, 200);
    s.render(16);
    expect(w.built[0].render).toHaveBeenCalledOnce();
    expect(w.drawn).toEqual(['draw']);
  });

  it('draws a room in place of its own scene, through a chain of the room’s own, kept for the next time', () => {
    const w = (world.current = fakeWorld());
    const s = createStage({}, { soft: false, occlusion: false });
    const room = { isScene: true, name: 'room' };
    s.show(room);
    expect(w.built[1].passes[0].scene).toBe(room);
    s.render(16);
    expect(w.built[1].render).toHaveBeenCalledOnce();
    expect(w.built[0].render).not.toHaveBeenCalled();
    expect(s.shown).toBe(room);
    s.show(null);
    s.render(16);
    expect(w.built[0].render).toHaveBeenCalledOnce();
    s.show(room);
    expect(w.built).toHaveLength(2);
    // (the bloom's rung builds both again; letting the stage go lets both go)
    s.setLevel('bloom');
    expect(w.built).toHaveLength(4);
    expect(w.built[1].dispose).toHaveBeenCalledOnce();
    s.render(16);
    expect(w.built[3].render).toHaveBeenCalledOnce();
    s.dispose();
    expect(w.built[2].dispose).toHaveBeenCalledOnce();
    expect(w.built[3].dispose).toHaveBeenCalledOnce();
  });

  it('glows as UnrealBloomPass did: its strength three times over, the panel’s writes reaching the chain', () => {
    const w = (world.current = fakeWorld());
    // (held to a selective HDR glow: strength 0.12-0.20 on the node bloom, a threshold of 2.2-2.8)
    const s = createStage({}, { soft: false, occlusion: false, bloom: { strength: 0.5, radius: 0.4, threshold: 1 } });
    expect(w.built[0].passes[1].strength).toBeCloseTo(0.06 * 3);
    expect(w.built[0].passes[1].threshold).toBeCloseTo(2.4);
    const bloom = { strength: { value: 0.18 }, radius: { value: 0.4 }, threshold: { value: 2.4 } };
    w.built[0].parts = { bloom };
    s.bloomPass.strength = 0.5;
    s.bloomPass.radius = 0.6;
    expect(s.bloomPass.strength).toBe(0.5);
    expect(bloom.strength.value).toBeCloseTo(1.5);
    expect(bloom.radius.value).toBe(0.6);
  });

  it('uploads WebGPU pictures and warms the live frame without compiling against a temporary render target', async () => {
    const w = (world.current = fakeWorld());
    w.rt.gfx.backend = 'webgpu';
    w.renderer.setRenderTarget = vi.fn();
    const s = createStage({});
    w.built[0].parts = { scenePass: { renderTarget: {} } };
    await s.prepare();
    expect(w.rt.gfx.upload).toHaveBeenCalledWith(s.scene);
    expect(w.rt.gfx.compile).not.toHaveBeenCalled();
    expect(w.renderer.setRenderTarget).not.toHaveBeenCalled();
    // (the warm draw, then the first)
    expect(w.drawn).toEqual(['drawNow', 'drawNow']);
  });

  it('compiles WebGL for the scene pass target and restores the previous target, including on a failure', async () => {
    const w = (world.current = fakeWorld());
    const s = createStage({}, { soft: false });
    const target = { isRenderTarget: true };
    w.built[0].parts = { scenePass: { renderTarget: target } };
    w.rt.gfx.backend = 'nodes-webgl';
    const previous = {};
    let current = previous;
    w.renderer.getRenderTarget = () => current;
    w.renderer.setRenderTarget = (t) => (current = t);
    const seen = [];
    w.rt.gfx.compile = vi.fn(() => (seen.push(current), Promise.resolve()));
    await s.precompile();
    expect(seen).toEqual([target]);
    expect(current).toBe(previous);
    w.rt.gfx.compile.mockImplementation(() => {
      throw new Error('compile failed');
    });
    await expect(s.precompile()).rejects.toThrow('compile failed');
    expect(current).toBe(previous);
  });

  it('draws a soft stage straight to its view, and takes the bloom out on its rung', () => {
    const w = (world.current = fakeWorld());
    const soft = createStage({}, { soft: true });
    expect(w.built).toHaveLength(0);
    soft.render(16);
    expect(w.renderer.render).toHaveBeenCalledOnce();
    const s = createStage({ occlusion: false }, {});
    const first = w.built.at(-1);
    s.setLevel('bloom');
    expect(first.dispose).toHaveBeenCalled();
    expect(w.built.at(-1).passes.find((p) => p.kind === 'bloom').enabled).toBe(false);
    expect(s.quality).toBe('bloom');
  });

  it('draws occlusion after the scene and before bloom where a stage asks on High and Ultra, and nowhere else', () => {
    const w = (world.current = fakeWorld());
    fitNow.current = { ...HIGH, tier: 'mid', samples: 2, shadowMap: 1024, bloom: 0.5 };
    createStage({}, { occlusion: true });
    expect(w.built.at(-1).passes.map((p) => p.kind)).not.toContain('ao');
    fitNow.current = HIGH;
    createStage({}, { occlusion: false });
    expect(w.built.at(-1).passes.map((p) => p.kind)).not.toContain('ao');
    const s = createStage({}, { occlusion: { radius: 2 } });
    const passes = w.built.at(-1).passes;
    expect(passes.map((p) => p.kind)).toEqual(['render', 'ao', 'bloom', 'grade', 'output']);
    expect(passes[1].radius).toBe(2);
    expect(s.occlusion).toBe(true);
  });

  it('draws occlusion by default on High and Ultra, and tone-maps once: the renderer’s own tone mapping is off with a chain', () => {
    const w = (world.current = fakeWorld());
    fitNow.current = HIGH;
    createStage({}, {});
    expect(w.built.at(-1).passes.map((p) => p.kind)).toEqual(['render', 'ao', 'bloom', 'grade', 'output']);
    expect(w.views.add.mock.calls.at(-1)[1].state.toneMapping).toBe(0);
    // (a soft stage has no chain: three's AgX is its one tone map)
    createStage({}, { soft: true });
    expect(w.views.add.mock.calls.at(-1)[1].state.toneMapping).toBe(6);
  });

  it('sheds the occlusion first, then the shadows through the town’s own shed, before any sharpness', () => {
    fitNow.current = HIGH;
    const w = (world.current = fakeWorld());
    w.renderer.shadowMap.enabled = true;
    const s = createStage({}, { occlusion: true, shadows: true });
    const shed = vi.fn();
    // (a lit stage with no occlusion climbs the same ladder: its shadows before its sharpness)
    expect(createStage({}, { lit: true }).quality).toBe('full');
    s.onShadows = shed;
    s.setLevel(1);
    expect(s.quality).toBe('ao');
    expect(s.occlusion).toBe(false);
    expect(w.built.at(-1).passes.map((p) => p.kind)).toEqual(['render', 'bloom', 'grade', 'output']);
    expect(shed).not.toHaveBeenCalled();
    expect(s.shadows).toBe(true);
    s.setLevel(2);
    expect(s.quality).toBe('shadows');
    expect(shed).toHaveBeenCalledOnce();
    // (no material made again: the renderer's maps stay as they were)
    expect(w.renderer.shadowMap.enabled).toBe(true);
    expect(s.shadows).toBe(false);
    s.setLevel(2);
    expect(shed).toHaveBeenCalledOnce();
    const lit = createStage({}, { lit: true });
    lit.setLevel(2);
    expect(lit.quality).toBe('shadows');
  });

  it('compiles and uploads through the runtime’s own, then draws its first frame onto its canvas', async () => {
    const w = (world.current = fakeWorld());
    const s = createStage({ occlusion: false }, {});
    const steps = [];
    await s.prepare((f, step) => steps.push(step));
    expect(w.rt.gfx.upload).toHaveBeenCalledWith(s.scene);
    expect(w.rt.gfx.compile).toHaveBeenCalled();
    expect(w.drawn).toEqual(['drawNow', 'drawNow']);
    expect(steps.at(-1)).toBe('first draw');
  });

  it('warms the whole scene after the compile, its hidden sets shown, into one pixel, before the first draw', async () => {
    const THREE = await import('three');
    const w = (world.current = fakeWorld());
    const order = [];
    w.rt.gfx.compile = vi.fn(() => (order.push('compile'), Promise.resolve()));
    w.renderer.setScissor = vi.fn((...a) => order.push(`scissor ${a.join(',')}`));
    w.renderer.setScissorTest = vi.fn();
    const s = createStage({}, { soft: false });
    // (an inn, hidden until it is walked into)
    const inn = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    inn.visible = false;
    s.scene.add(inn);
    w.built[0].render = vi.fn(() => order.push(`frame ${inn.visible ? 'inn shown' : 'inn hidden'}`));
    const steps = [];
    await s.prepare((k, step) => steps.push(step));
    // (the pixel set again inside the view's draw, which clears the whole canvas first)
    expect(order.filter((o) => o !== 'compile')).toEqual(['scissor 0,0,1,1', 'scissor 0,0,1,1', 'frame inn shown', 'frame inn hidden']);
    expect(order.indexOf('compile')).toBeLessThan(order.indexOf('frame inn shown'));
    expect(inn.visible).toBe(false);
    expect(w.renderer.setScissorTest.mock.calls.at(-1)).toEqual([false]);
    expect(steps).toContain('shaders');
    // (nothing of the stage's own drawn while it warms)
    expect(w.drawn).toEqual(['drawNow', 'drawNow']);
  });

  it('warms nothing for a stage let go during its compile', async () => {
    const w = (world.current = fakeWorld());
    const s = createStage({}, { soft: false });
    let live = true;
    w.rt.gfx.compile = vi.fn(() => ((live = false), Promise.resolve()));
    await s.prepare(null, { alive: () => live });
    expect(w.drawn).toEqual([]);
  });

  function presentation(backend = 'webgpu') {
    const w = (world.current = fakeWorld());
    const graphicsCanvas = { width: 1200, height: 800 };
    Object.assign(w.rt.gfx, { backend, canvas: graphicsCanvas });
    w.view.buffer = [900, 600];
    const data = new Uint8ClampedArray(8 * 8 * 4);
    const ctx = { clearRect: vi.fn(), drawImage: vi.fn(), getImageData: () => ({ data }) };
    const canvas = { ownerDocument: { createElement: () => ({ getContext: () => ctx }) } };
    const s = createStage(canvas);
    const presented = vi.fn();
    const failed = vi.fn();
    const cancel = s.whenPresented(presented, failed);
    return { s, ctx, data, graphicsCanvas, presented, failed, cancel };
  }

  it.each(['webgpu', 'nodes-webgl'])('waits for a visible gameplay frame on %s and samples only while warming', async (backend) => {
    const { s, ctx, data, graphicsCanvas, presented, failed } = presentation(backend);
    await s.prepare();
    expect(ctx.drawImage).not.toHaveBeenCalled();
    // Bright transparent pixels and the grade's dark dither still make a blank frame.
    data.set([255, 255, 255, 0, 4, 4, 4, 255]);
    const clock = vi.spyOn(performance, 'now').mockReturnValue(100);
    s.render(16);
    expect(presented).not.toHaveBeenCalled();
    expect(ctx.drawImage.mock.calls[0].slice(0, 5)).toEqual(backend === 'webgpu' ? [graphicsCanvas, 0, 0, 1200, 800] : [graphicsCanvas, 0, 200, 900, 600]);
    clock.mockReturnValue(120);
    s.render(16);
    expect(ctx.drawImage).toHaveBeenCalledTimes(1);
    data.set([30, 100, 35, 255]);
    // A slow frame or a resumed tab may arrive after the deadline with a complete picture.
    clock.mockReturnValue(65000);
    s.render(50);
    expect(presented).toHaveBeenCalledOnce();
    expect(failed).not.toHaveBeenCalled();
    s.render(1000);
    expect(ctx.drawImage).toHaveBeenCalledTimes(2);
  });

  it('reports a failed chapter after sustained blank draws, and releases a cancelled listener', () => {
    const blank = presentation();
    const clock = vi.spyOn(performance, 'now').mockReturnValue(100);
    blank.s.render(16);
    clock.mockReturnValue(60101);
    blank.s.render(50);
    expect(blank.failed).toHaveBeenCalledOnce();
    expect(blank.presented).not.toHaveBeenCalled();
    blank.s.render(60001);
    expect(blank.ctx.drawImage).toHaveBeenCalledTimes(2);
    const other = presentation();
    other.cancel();
    other.s.render(60001);
    expect(other.ctx.drawImage).not.toHaveBeenCalled();
    expect(other.failed).not.toHaveBeenCalled();
  });

  it('reveals a working canvas when the browser forbids readback and reports a rendering failure separately', () => {
    const blocked = presentation();
    blocked.ctx.getImageData = () => { throw new Error('readback disabled'); };
    blocked.s.render();
    expect(blocked.presented).toHaveBeenCalledOnce();
    expect(blocked.failed).not.toHaveBeenCalled();
    const broken = presentation();
    const error = new Error('frame failed');
    world.current.built[0].render.mockImplementation(() => { throw error; });
    broken.s.render();
    expect(broken.failed).toHaveBeenCalledWith(error);
    expect(broken.presented).not.toHaveBeenCalled();
  });

  it('gives a rung back after ninety fast frames in a row, and not to jittery ones', () => {
    fitNow.current = HIGH;
    const w = (world.current = fakeWorld());
    w.renderer.shadowMap.enabled = true;
    const s = createStage({}, { shadows: true, occlusion: false });
    const room = { isScene: true, traverse: vi.fn() };
    s.show(room);
    s.show(null);
    s.setLevel('bloom');
    expect(w.renderer.shadowMap.enabled).toBe(false);
    expect(room.traverse).toHaveBeenCalledTimes(1);
    // (a slow frame every so often: never ninety in a row)
    for (let i = 0; i < 400; i++) s.render(i % 60 === 59 ? 24 : 8);
    expect(s.quality).toBe('bloom');
    for (let i = 0; i < 90; i++) s.render(8);
    expect(s.quality).toBe('shadows');
    expect(w.built.at(-1).passes.find((p) => p.kind === 'bloom').enabled).toBe(true);
    expect(w.renderer.shadowMap.enabled).toBe(false);
    for (let i = 0; i < 90; i++) s.render(8);
    expect(s.quality).toBe('ratio');
    expect(w.renderer.shadowMap.enabled).toBe(true);
    expect(room.traverse).toHaveBeenCalledTimes(2);
  });

  it('recovers at 60 Hz, where every frame interval is 16.7 ms, and not at 30 Hz', () => {
    fitNow.current = HIGH;
    world.current = fakeWorld();
    const s = createStage({}, { shadows: true, occlusion: false });
    s.setLevel('bloom');
    for (let i = 0; i < 200; i++) s.render(20);
    expect(s.quality).toBe('bloom');
    for (let i = 0; i < 90; i++) s.render(1000 / 60);
    expect(s.quality).toBe('shadows');
  });

  it('recovers on request through the town’s own shed, and waits longer once it has had to shed again', () => {
    fitNow.current = HIGH;
    const w = (world.current = fakeWorld());
    w.renderer.shadowMap.enabled = true;
    const s = createStage({}, { shadows: true, occlusion: false });
    const shed = vi.fn();
    s.onShadows = shed;
    s.setLevel('shadows');
    s.setLevel('full');
    expect(s.quality).toBe('shadows');
    s.setLevel('full', { recover: true });
    expect(s.quality).toBe('full');
    expect(shed.mock.calls).toEqual([[false], [true]]);
    expect(s.shadows).toBe(true);
    s.setLevel('shadows');
    for (let i = 0; i < 90; i++) s.render(8);
    expect(s.quality).toBe('shadows');
    for (let i = 0; i < 90; i++) s.render(8);
    expect(s.quality).toBe('ratio');
  });

  it('never gives back past a weak device’s floor', () => {
    fitNow.current = { ...HIGH, tier: 'low', bloom: 0 };
    const w = (world.current = fakeWorld());
    const s = createStage({ occlusion: false }, {});
    for (let i = 0; i < 300; i++) s.render(8);
    s.setLevel('full', { recover: true });
    expect(s.quality).toBe('bloom');
    expect(w.built.at(-1).passes.find((p) => p.kind === 'bloom').enabled).toBe(false);
  });
});
