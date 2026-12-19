import { describe, expect, it, vi } from 'vitest';
import { fakeGl } from '../lib/three/gpuFake.fixture';
import { createRuntime, FRAME_TRIES } from './runtime';

// stand-ins: a backend, a loop the test ticks, a host box, and a world
const fakeBackend = () => ({
  backend: 'webgl',
  renderer: { r: true },
  canvas: { remove: vi.fn(), parentNode: null },
  size: { w: 1, h: 1 },
  ratio: 2,
  setSize: vi.fn(),
  setRatio: vi.fn(),
  snapshot: vi.fn(() => ({ set: vi.fn(), remove: vi.fn() })),
  lost: false,
  dispose: vi.fn(),
});
const fakeLoop = () => {
  let fn = null;
  let can = () => true;
  const ctl = { kick: vi.fn(), stop: vi.fn() };
  return {
    create: (step, opts) => {
      fn = step;
      can = opts?.can ?? can;
      return ctl;
    },
    tick: (now) => (can() ? fn(now) : false),
    ctl,
  };
};
const fakeHost = () => ({ prepend: vi.fn(), getBoundingClientRect: () => ({ width: 640, height: 360 }), appendChild: vi.fn() });
const fakeWorld = (extra = {}) => ({ resize: vi.fn(), draw: vi.fn(), dispose: vi.fn(), ...extra });
const fakeInput = () => ({ attach: vi.fn(), detach: vi.fn(), unbind: vi.fn(), sample: vi.fn(() => ({ keys: new Set() })) });
const fakeQuality = () => ({ frame: vi.fn(() => null), ratio: 2, budget: { ratio: 2 }, level: 0, on: () => () => {} });
const fakeAudio = () => ({ fadeOut: vi.fn() });
const fakeAssets = () => ({ owner: vi.fn(), drop: vi.fn() });

function make(overrides = {}) {
  const loop = fakeLoop();
  const makeBackend = vi.fn(() => fakeBackend());
  const input = fakeInput();
  const quality = fakeQuality();
  const audio = fakeAudio();
  const assets = fakeAssets();
  const rt = createRuntime({ makeBackend, loop: loop.create, input, quality, audio, assets, gpu: false, ...overrides });
  return { rt, loop, makeBackend, input, quality, audio, assets };
}
const flush = async (n = 6) => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};
const settled = () => new Promise((r) => setTimeout(r, 0)); // (every microtask run: a build that's done has asked for its cover)

describe('createRuntime', () => {
  it('mounts: loading, ready after create, on after the first frame, in frame order', async () => {
    const { rt, loop, makeBackend, input } = make();
    const order = [];
    const world = fakeWorld({ step: vi.fn(() => order.push('step')), draw: vi.fn(() => order.push('draw')), wants: () => true });
    const mod = { id: 'a', create: vi.fn(() => world) };
    const host = fakeHost();
    const statuses = [];
    rt.on((s) => statuses.push(s));
    const p = rt.mount(mod, { x: 1 }, host);
    expect(rt.status).toBe('loading');
    await p;
    expect(rt.status).toBe('ready');
    expect(makeBackend).toHaveBeenCalledWith('webgl', expect.anything());
    expect(host.prepend).toHaveBeenCalledWith(rt.gfx.canvas);
    expect(world.resize).toHaveBeenCalledWith(640, 360);
    expect(mod.create.mock.calls[0][1]).toEqual({ x: 1 });
    expect(input.attach).toHaveBeenCalled();
    expect(loop.tick(16)).toBe(true);
    expect(rt.status).toBe('on');
    expect(order).toEqual(['step', 'draw']);
    expect(world.draw.mock.calls[0][0]).toMatchObject({ dt: 0.016, now: 16, renderer: rt.gfx.renderer });
    expect(statuses).toEqual(['loading', 'ready', 'on']);
    expect(rt.current.module).toBe(mod); // the very object the page mounted, so useWorld can tell its own
  });

  it('copies one freshly drawn frame for an overlay while the world keeps stepping', async () => {
    const { rt, loop } = make();
    const world = fakeWorld({ step: vi.fn() });
    await rt.mount({ id: 'universe', create: () => world }, {}, fakeHost());
    const overlay = fakeHost();
    const release = rt.snapshotTo(overlay);
    expect(rt.gfx.snapshot).not.toHaveBeenCalled();
    loop.tick(16);
    expect(world.draw).toHaveBeenCalledBefore(rt.gfx.snapshot);
    expect(rt.gfx.snapshot).toHaveBeenCalledWith(overlay);
    loop.tick(32);
    expect(world.step).toHaveBeenCalledTimes(2);
    expect(rt.gfx.snapshot).toHaveBeenCalledTimes(1);
    release();
    expect(rt.gfx.snapshot.mock.results[0].value.remove).toHaveBeenCalledOnce();
  });

  it('cancels an overlay closed before the next frame', async () => {
    const { rt, loop } = make();
    await rt.mount({ id: 'universe', create: () => fakeWorld() }, {}, fakeHost());
    const release = rt.snapshotTo(fakeHost());
    release();
    loop.tick(16);
    expect(rt.gfx.snapshot).not.toHaveBeenCalled();
  });

  it('behind ?debug, asks a world placed and ready for its tune() and shows it under the module’s id; letting it go hides it', async () => {
    const shown = [];
    const debug = { on: true, show: vi.fn((id, groups) => shown.push([id, groups])), hide: vi.fn() };
    const { rt } = make({ debug });
    const groups = [{ name: 'look', items: [] }];
    let ready = false;
    const world = fakeWorld({ ready: Promise.resolve().then(() => (ready = true)), tune: vi.fn(() => (ready ? groups : null)) });
    await rt.mount({ id: 'earth', create: () => world }, {}, fakeHost());
    expect(rt.debug).toBe(debug);
    expect(shown).toEqual([['earth', groups]]);
    rt.unmount();
    expect(debug.hide).toHaveBeenCalled();
  });

  it('without ?debug never asks a world for its tune(), and a tune() that throws costs the panel, not the world', async () => {
    const off = { on: false, show: vi.fn(), hide: vi.fn() };
    const tune = vi.fn(() => []);
    const { rt } = make({ debug: off });
    await rt.mount({ id: 'a', create: () => fakeWorld({ tune }) }, {}, fakeHost());
    expect(tune).not.toHaveBeenCalled();
    expect(off.show).not.toHaveBeenCalled();
    const on = { on: true, show: vi.fn(), hide: vi.fn() };
    const { rt: rt2, loop } = make({ debug: on });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await rt2.mount({ id: 'b', create: () => fakeWorld({ tune: () => { throw new Error('no'); } }) }, {}, fakeHost())).toBe(true);
    warn.mockRestore();
    expect(on.show).toHaveBeenCalledWith('b', null);
    expect(loop.tick(16)).toBe(true);
    expect(rt2.status).toBe('on');
  });

  it("waits for a world's prepare before showing it, and tells its progress", async () => {
    const { rt } = make();
    let finish;
    const seen = [];
    rt.events.on('prepare', (e) => seen.push([e.module, e.value, e.step]));
    const world = fakeWorld({
      prepare: vi.fn((report) => {
        report(0.5, 'shaders');
        return new Promise((r) => (finish = r));
      }),
    });
    const p = rt.mount({ id: 'p', create: () => world }, {}, fakeHost());
    await settled();
    expect(world.prepare).toHaveBeenCalled();
    expect(rt.status).toBe('loading');
    finish();
    await p;
    expect(rt.status).toBe('ready');
    expect(seen).toEqual([
      ['p', 0.5, 'shaders'],
      ['p', 1, 'first draw'],
    ]);
  });

  it.each([true, false])('holds the first full draw for its fence and ignores a stale one (leave %s)', async (leave) => {
    vi.useFakeTimers();
    try {
      const gl = fakeGl();
      const { rt, loop } = make({ makeBackend: () => ({ ...fakeBackend(), renderer: { getContext: () => gl } }) });
      const world = fakeWorld({ prepare: async () => {} });
      const host = { ...fakeHost(), dataset: {} };
      const progress = [];
      rt.events.on('prepare', ({ value }) => progress.push(value));
      await rt.mount({ id: 'first', fenceFirstDraw: true, create: () => world }, {}, host);
      loop.tick(16);
      expect(rt.status).toBe('ready');
      expect(host.dataset.fresh).toBeDefined();
      expect(progress).not.toContain(1);
      rt.invalidate();
      loop.tick(32);
      expect(world.draw).toHaveBeenCalledOnce();
      if (leave) rt.unmount();
      else {
        expect(await rt.handover({ id: 'bad', create: () => { throw new Error('no'); } }, {}, host)).toBe(false);
        expect(rt.status).toBe('ready');
      }
      await vi.advanceTimersByTimeAsync(50);
      expect(rt.status).toBe(leave ? 'idle' : 'on');
      expect(host.dataset.fresh).toBeUndefined();
      expect(gl.deleted).toBe(1);
      expect(progress.includes(1)).toBe(!leave);
    } finally {
      vi.useRealTimers();
    }
  });

  it('releases an abandoned flight without waiting for an unfinished download', async () => {
    const { rt } = make();
    const wait = Promise.withResolvers();
    const world = fakeWorld({ prepare: vi.fn(() => wait.promise) });
    const loaded = rt.mount({ id: 'map', fenceFirstDraw: true, create: () => world }, {}, fakeHost());
    await settled();
    expect(world.prepare).toHaveBeenCalledOnce();
    rt.unmount();
    await settled();
    expect(world.dispose).toHaveBeenCalledOnce();
    wait.resolve();
    await loaded;
    expect(world.dispose).toHaveBeenCalledOnce();
    expect(rt.status).toBe('idle');
  });

  it('drops a world still preparing when something newer is mounted', async () => {
    const { rt } = make();
    let alive = null;
    const first = fakeWorld({
      prepare: vi.fn((report, opts) => {
        alive = opts.alive;
        return new Promise(() => {});
      }),
    });
    rt.mount({ id: 'old', create: () => first }, {}, fakeHost());
    await settled();
    const second = fakeWorld();
    await rt.mount({ id: 'new', create: () => second }, {}, fakeHost());
    expect(alive()).toBe(false);
    expect(rt.current.world).toBe(second);
  });

  it('a module with a label makes the canvas a picture', async () => {
    const { rt } = make();
    const canvas = { remove: vi.fn(), parentNode: null, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
    const gfx = fakeBackend();
    gfx.canvas = canvas;
    const { rt: rt2 } = make({ makeBackend: () => gfx });
    await rt2.mount({ id: 'a', label: 'The Earth in 3D', create: () => fakeWorld() }, {}, fakeHost());
    expect(canvas.attrs).toEqual({ role: 'img', 'aria-label': 'The Earth in 3D' });
    await rt2.mount({ id: 'b', create: () => fakeWorld() }, {}, fakeHost());
    expect(canvas.attrs).toEqual({});
    expect(rt.status).toBe('idle');
  });

  it('a mount during loading wins: the first world is disposed, never drawn', async () => {
    const { rt, loop } = make();
    const first = fakeWorld();
    const second = fakeWorld({ wants: () => true });
    let release;
    const slow = { id: 'slow', create: () => new Promise((r) => (release = r)) };
    const quick = { id: 'quick', create: () => second };
    const p1 = rt.mount(slow, {}, fakeHost());
    await flush(); // slow's create has begun
    const p2 = rt.mount(quick, {}, fakeHost());
    await p2;
    release(first);
    await p1;
    await flush();
    expect(first.dispose).toHaveBeenCalled();
    loop.tick(16);
    expect(first.draw).not.toHaveBeenCalled();
    expect(second.draw).toHaveBeenCalled();
    expect(rt.current.module.id).toBe('quick');
  });

  it('two mounts while the backend is made share it: one context, and the one kept is the one given the ratio', async () => {
    const quality = fakeQuality();
    quality.ratioUnder = vi.fn((cap) => Math.min(cap ?? Infinity, 2));
    const made = [];
    const makeBackend = vi.fn(() => {
      let resolve;
      const p = new Promise((r) => (resolve = r));
      made.push({ gfx: fakeBackend(), resolve });
      return p;
    });
    const { rt, loop } = make({ quality, makeBackend });
    const mod = { id: 'galaxy', ratio: 1.5, create: () => fakeWorld({ wants: () => true }) };
    // (React's second run of an effect in development mounts the same module again at once)
    const p1 = rt.mount(mod, {}, fakeHost());
    const p2 = rt.mount(mod, {}, fakeHost());
    await flush();
    expect(makeBackend).toHaveBeenCalledTimes(1);
    made[0].resolve(made[0].gfx);
    expect(await p1).toBe(false);
    expect(await p2).toBe(true);
    expect(rt.gfx).toBe(made[0].gfx);
    expect(made[0].gfx.setRatio).toHaveBeenCalledWith(1.5);
    expect(made[0].gfx.dispose).not.toHaveBeenCalled();
    loop.tick(16);
    expect(rt.status).toBe('on');
  });

  it('a backend of another kind asked for meanwhile wins, whichever arrives first, and the other goes', async () => {
    const made = {};
    const makeBackend = vi.fn((kind) => {
      let resolve;
      const p = new Promise((r) => (resolve = r));
      made[kind] = { gfx: { ...fakeBackend(), backend: kind }, resolve };
      return p;
    });
    const { rt } = make({ makeBackend, gpu: true });
    const p1 = rt.mount({ id: 'old', create: () => fakeWorld() }, {}, fakeHost());
    const p2 = rt.mount({ id: 'new', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost());
    await flush();
    expect(makeBackend.mock.calls.map((c) => c[0])).toEqual(['webgl', 'webgpu']);
    made.webgpu.resolve(made.webgpu.gfx);
    expect(await p2).toBe(true);
    made.webgl.resolve(made.webgl.gfx);
    expect(await p1).toBe(false);
    await flush();
    expect(rt.gfx).toBe(made.webgpu.gfx);
    expect(made.webgpu.gfx.setRatio).toHaveBeenCalled();
    expect(made.webgl.gfx.dispose).toHaveBeenCalled(); // (not left holding a context)
    expect(made.webgpu.gfx.dispose).not.toHaveBeenCalled();
  });

  it('a backend that fails to make fails the mount, and the next mount tries again', async () => {
    let fails = true;
    const makeBackend = vi.fn(() => (fails ? Promise.reject(new Error('no context')) : fakeBackend()));
    const { rt } = make({ makeBackend });
    expect(await rt.mount({ id: 'a', create: () => fakeWorld() }, {}, fakeHost())).toBe(false);
    expect(rt.status).toBe('failed');
    fails = false;
    expect(await rt.mount({ id: 'a', create: () => fakeWorld() }, {}, fakeHost())).toBe(true);
    expect(makeBackend).toHaveBeenCalledTimes(2);
  });

  it('keeps why a world failed, a WebAssembly module by name, until one comes up', async () => {
    const { rt, loop } = make();
    const wasm = Object.assign(new Error('rapier: WebAssembly did not come up in time'), { name: 'WasmError', module: 'rapier' });
    expect(await rt.mount({ id: 'bf', create: () => Promise.reject(wasm) }, {}, fakeHost())).toBe(false);
    expect(rt.status).toBe('failed');
    expect(rt.failure).toEqual({ world: 'bf', name: 'WasmError', message: wasm.message, module: 'rapier' });
    expect(await rt.mount({ id: 'a', create: () => fakeWorld() }, {}, fakeHost())).toBe(true);
    loop.tick(16);
    expect(rt.status).toBe('on');
    expect(rt.failure).toBe(null);
  });

  // (the owner's report of 2026-12-15: the flat map came up over the dead world's last frame, frozen)
  it("takes a failed world's canvas off the page, so nothing frozen stays under the page's fallback", async () => {
    const backend = fakeBackend();
    const { rt, loop } = make({ makeBackend: vi.fn(() => backend) });
    await rt.mount({ id: 'a', create: () => fakeWorld({ draw: () => { throw new Error('boom'); } }) }, {}, fakeHost());
    for (let i = 1; i <= FRAME_TRIES; i++) loop.tick(16 * i);
    expect(rt.status).toBe('failed');
    expect(backend.canvas.remove).toHaveBeenCalled();
  });

  it("takes a lost world's canvas off the page", async () => {
    const backend = fakeBackend();
    const { rt } = make({ makeBackend: vi.fn(() => backend) });
    await rt.mount({ id: 'a', create: () => fakeWorld() }, {}, fakeHost());
    rt.lost();
    expect(rt.status).toBe('lost');
    expect(backend.canvas.remove).toHaveBeenCalled();
  });

  it('keeps why a frame failed', async () => {
    const { rt, loop } = make();
    const trap = Object.assign(new Error('unreachable'), { name: 'RuntimeError' });
    expect(await rt.mount({ id: 'a', create: () => fakeWorld({ draw: () => { throw trap; } }) }, {}, fakeHost())).toBe(true);
    for (let i = 1; i <= FRAME_TRIES; i++) loop.tick(16 * i);
    expect(rt.status).toBe('failed');
    expect(rt.failure).toMatchObject({ world: 'a', name: 'RuntimeError', module: null });
  });

  it("marks a fresh mount's box until its first frame (its canvas fades in), and a handover's never", async () => {
    const { rt, loop } = make();
    const host = { ...fakeHost(), dataset: {} };
    const p = rt.mount({ id: 'a', create: () => fakeWorld({ wants: () => true, handoff: () => null }) }, {}, host);
    expect(host.dataset.fresh).toBe('');
    await p;
    expect(host.dataset.fresh).toBe(''); // (placed, not yet drawn)
    loop.tick(16);
    expect(host.dataset).not.toHaveProperty('fresh');
    // a handover into another box (the surface's, as the ship lands): no mark, so no dip under its cover
    const host2 = { ...fakeHost(), dataset: {} };
    const h = rt.handover({ id: 'b', create: () => fakeWorld({ wants: () => true }) }, {}, host2);
    expect(host2.dataset).not.toHaveProperty('fresh');
    await settled();
    loop.tick(32);
    await h;
    loop.tick(48);
    expect(host2.dataset).not.toHaveProperty('fresh');
    // a mount that never draws (failed, or left) doesn't leave its box marked
    const host3 = { ...fakeHost(), dataset: {} };
    await rt.mount({ id: 'bad', create: () => { throw new Error('no'); } }, {}, host3);
    expect(host3.dataset).not.toHaveProperty('fresh');
    const host4 = { ...fakeHost(), dataset: {} };
    rt.mount({ id: 'slow', create: () => new Promise(() => {}) }, {}, host4);
    expect(host4.dataset.fresh).toBe('');
    rt.unmount();
    expect(host4.dataset).not.toHaveProperty('fresh');
  });

  it("a box's resize is applied at the start of the next frame, before its draw, and only if the size changed", async () => {
    const order = [];
    const gfx = fakeBackend();
    gfx.setSize = vi.fn((w, h) => {
      gfx.size.w = w;
      gfx.size.h = h;
      order.push(`setSize ${w}x${h}`);
    });
    const { rt, loop } = make({ makeBackend: () => gfx });
    rt.resize(800, 450); // (no world yet: nothing)
    expect(gfx.setSize).not.toHaveBeenCalled();
    const world = fakeWorld({ wants: () => true, resize: vi.fn((w, h) => order.push(`resize ${w}x${h}`)), draw: vi.fn(() => order.push('draw')) });
    await rt.mount({ id: 'a', create: () => world }, {}, fakeHost());
    expect(order).toEqual(['setSize 640x360', 'resize 640x360']); // (placed at once: it has to be sized before it draws)
    loop.tick(16);
    order.length = 0;
    // from a ResizeObserver, which runs after the frame's drawn: resized
    // then, the buffer would be shown cleared until the next one
    rt.resize(800, 450);
    expect(order).toEqual([]);
    loop.tick(33);
    expect(order).toEqual(['setSize 800x450', 'resize 800x450', 'draw']);
    order.length = 0;
    rt.resize(800.3, 449.8); // (the same box, rounded: a ResizeObserver's first call repeats it)
    loop.tick(50);
    expect(order).toEqual(['draw']);
    order.length = 0;
    rt.resize(700, 400);
    rt.resize(720, 405); // (only the last before a frame counts)
    loop.tick(66);
    expect(order).toEqual(['setSize 720x405', 'resize 720x405', 'draw']);
  });

  it("the last world's box out of sight doesn't keep the next world from drawing", async () => {
    const { rt, loop } = make();
    await rt.mount({ id: 'a', create: () => fakeWorld() }, {}, fakeHost());
    rt.setVisible(false); // (its box scrolled away)
    rt.unmount();
    const next = fakeWorld({ wants: () => true, setVisible: vi.fn() });
    await rt.mount({ id: 'b', create: () => next }, {}, fakeHost());
    expect(next.setVisible).toHaveBeenLastCalledWith(true);
    expect(loop.tick(16)).toBe(true);
    expect(next.draw).toHaveBeenCalled();
    expect(rt.status).toBe('on');
    // and its own box going out of sight still stops it
    rt.setVisible(false);
    expect(loop.tick(32)).toBe(false);
    expect(next.draw).toHaveBeenCalledTimes(1);
  });

  // (the owner's report of 2026-12-15: one bad frame put the Universe on its flat map for good; a frame that
  // throws is reported and the next one drawn, and only FRAME_TRIES in a row fail the world)
  it('a frame that throws once is reported, and the world draws on', async () => {
    const { rt, loop } = make();
    let throws = 1;
    const world = fakeWorld({ draw: vi.fn(() => { if (throws-- > 0) throw new Error('boom'); }) });
    await rt.mount({ id: 'a', create: () => world }, {}, fakeHost());
    expect(loop.tick(16)).toBe(true);
    expect(rt.status).not.toBe('failed');
    expect(rt.failure).toMatchObject({ world: 'a', message: 'boom' });
    expect(loop.tick(32)).toBe(true);
    expect(world.draw).toHaveBeenCalledTimes(2);
    expect(world.dispose).not.toHaveBeenCalled();
    expect(rt.current).not.toBe(null);
  });

  it('frames that throw short of FRAME_TRIES in a row, with good ones between, never fail it', async () => {
    const { rt, loop } = make();
    let n = 0;
    const world = fakeWorld({ draw: vi.fn(() => { if (++n % 3 !== 0) throw new Error('boom'); }) });
    await rt.mount({ id: 'a', create: () => world }, {}, fakeHost());
    for (let t = 16; t < 16 * 30; t += 16) loop.tick(t);
    expect(rt.status).not.toBe('failed');
    expect(world.dispose).not.toHaveBeenCalled();
  });

  it('a frame that keeps throwing fails the world, FRAME_TRIES in a row', async () => {
    const { rt, loop } = make();
    const world = fakeWorld({ draw: () => { throw new Error('boom'); } });
    await rt.mount({ id: 'a', create: () => world }, {}, fakeHost());
    for (let i = 1; i < FRAME_TRIES; i++) expect(loop.tick(16 * i)).toBe(true);
    expect(rt.status).not.toBe('failed');
    expect(loop.tick(16 * FRAME_TRIES)).toBe(false);
    expect(rt.status).toBe('failed');
    expect(world.dispose).toHaveBeenCalled();
    expect(rt.current).toBe(null);
  });

  it('a world at rest asks for no more frames until kicked', async () => {
    const { rt, loop } = make();
    let want = false;
    const world = fakeWorld({ wants: () => want });
    await rt.mount({ id: 'a', create: () => world }, {}, fakeHost());
    expect(loop.tick(16)).toBe(false);
    want = true;
    expect(loop.tick(32)).toBe(true);
    expect(world.draw.mock.calls[1][0].dt).toBeCloseTo(0.016);
  });

  it('a world at rest woken (invalidate) draws one frame for it, and one more only if asked during it', async () => {
    const { rt, loop } = make();
    let asked = false;
    const world = fakeWorld({ wants: () => false, draw: vi.fn(() => asked && rt.invalidate()) });
    await rt.mount({ id: 'a', create: () => world }, {}, fakeHost());
    expect(loop.tick(16)).toBe(false);
    rt.invalidate();
    // (the frame the wake asked for is this one: no second after it; the
    // universe map's eased orbits drew one step further for every wake)
    expect(loop.tick(32)).toBe(false);
    asked = true;
    rt.invalidate();
    expect(loop.tick(48)).toBe(true);
  });

  it('dt is clamped to 50 ms', async () => {
    const { rt, loop } = make();
    const world = fakeWorld({ wants: () => true });
    await rt.mount({ id: 'a', create: () => world }, {}, fakeHost());
    loop.tick(16);
    loop.tick(5000);
    expect(world.draw.mock.calls[1][0].dt).toBe(0.05);
  });

  it('the first frame waits for ready, then the world is told its props again', async () => {
    const { rt } = make();
    let ready;
    const world = fakeWorld({ ready: new Promise((r) => (ready = r)), update: vi.fn() });
    const p = rt.mount({ id: 'a', create: () => world }, { n: 1 }, fakeHost());
    await flush();
    expect(rt.status).toBe('loading');
    ready();
    await p;
    expect(rt.status).toBe('ready');
    expect(world.update).toHaveBeenCalledWith({ n: 1 });
  });

  it('keeps the old world when the next world requires a successful first draw', async () => {
    const { rt, loop } = make();
    const old = fakeWorld({ wants: () => true });
    await rt.mount({ id: 'old', create: () => old }, {}, fakeHost());
    loop.tick(0);
    const next = fakeWorld({ requirePrepare: true, prepare: async () => { throw new Error('no ground'); } });
    const onBuilt = vi.fn();
    expect(await rt.handover({ id: 'next', create: () => next }, {}, fakeHost(), { onBuilt })).toBe(false);
    expect(next.dispose).toHaveBeenCalledOnce();
    expect(onBuilt).not.toHaveBeenCalled();
    expect(rt.current.world).toBe(old);
  });

  it('handover keeps the old world drawing until the new one is ready, then fades it out', async () => {
    const { rt, loop, audio, assets } = make();
    const old = fakeWorld({ wants: () => true, handoff: () => ({ pose: 7 }) });
    await rt.mount({ id: 'old', create: () => old }, {}, fakeHost());
    loop.tick(0);
    let readyNew;
    const next = fakeWorld({ wants: () => true, ready: new Promise((r) => (readyNew = r)) });
    const nextMod = { id: 'next', create: vi.fn(() => next) };
    const host2 = fakeHost();
    const p = rt.handover(nextMod, { a: 1 }, host2, { fade: 600 });
    await flush();
    expect(nextMod.create.mock.calls[0][1]).toEqual({ a: 1, from: { pose: 7 } });
    loop.tick(100);
    expect(old.draw).toHaveBeenCalledTimes(2); // still the old world, and seen: no cover over it yet
    expect(next.draw).not.toHaveBeenCalled();
    expect(rt.gfx.snapshot).not.toHaveBeenCalled();
    readyNew();
    await settled();
    loop.tick(150); // the old world's last frame, kept as the cover
    expect(old.draw).toHaveBeenCalledTimes(3);
    const snap = rt.gfx.snapshot.mock.results[0].value;
    expect(await p).toBe(true);
    expect(old.dispose).toHaveBeenCalled();
    expect(audio.fadeOut).toHaveBeenCalled();
    expect(assets.drop).toHaveBeenCalledWith('old');
    expect(host2.prepend).toHaveBeenCalledWith(rt.gfx.canvas);
    expect(rt.current.module.id).toBe('next');
    loop.tick(200);
    expect(next.draw).toHaveBeenCalledTimes(1);
    expect(snap.set).toHaveBeenLastCalledWith(1);
    loop.tick(500);
    expect(snap.set).toHaveBeenLastCalledWith(0.5);
    loop.tick(900);
    expect(snap.remove).toHaveBeenCalled();
    expect(rt.status).toBe('on');
  });

  it('a handover to a world on another kind of backend is refused, and the old world draws on (the galaxy landing on a nodes surface)', async () => {
    const { rt, loop, makeBackend } = make();
    const galaxy = fakeWorld({ wants: () => true });
    await rt.mount({ id: 'galaxy', create: () => galaxy }, {}, fakeHost());
    loop.tick(0);
    const surface = { id: 'surface', shading: 'nodes', create: vi.fn(() => fakeWorld()) };
    expect(rt.canHandOver(surface)).toBe(false);
    expect(rt.canHandOver({ id: 'classic', create: () => fakeWorld() })).toBe(true);
    expect(await rt.handover(surface, {}, fakeHost())).toBe(false);
    // (nothing touched: the same backend, no new one asked for, nothing made)
    expect(makeBackend).toHaveBeenCalledTimes(1);
    expect(rt.gfx.dispose).not.toHaveBeenCalled();
    expect(surface.create).not.toHaveBeenCalled();
    loop.tick(16);
    loop.tick(32);
    expect(rt.status).toBe('on');
    expect(rt.current.module.id).toBe('galaxy');
    expect(galaxy.draw).toHaveBeenCalledTimes(3);
    // (a mount of it is how it comes up)
    expect(await rt.mount(surface, {}, fakeHost())).toBe(true);
    expect(makeBackend.mock.calls.map((c) => c[0])).toEqual(['webgl', 'nodes-webgl']);
  });

  it('a handover says whether its world is the one drawing now', async () => {
    const { rt, loop } = make();
    await rt.mount({ id: 'old', create: () => fakeWorld() }, {}, fakeHost());
    // something newer asked for while it was made: no
    let readyNew;
    const p = rt.handover({ id: 'next', create: () => fakeWorld({ ready: new Promise((r) => (readyNew = r)) }) }, {}, fakeHost());
    await settled();
    rt.unmount();
    readyNew();
    expect(await p).toBe(false);
    expect(rt.current).toBe(null);
    // failed: no, and the old world stays up with nothing over it
    const old = fakeWorld({ wants: () => true });
    expect(await rt.mount({ id: 'old', create: () => old }, {}, fakeHost())).toBe(true);
    expect(await rt.handover({ id: 'bad', create: () => { throw new Error('no'); } }, {}, fakeHost())).toBe(false);
    expect(rt.current.module.id).toBe('old');
    expect(rt.gfx.snapshot).not.toHaveBeenCalled();
    loop.tick(10);
    expect(old.draw).toHaveBeenCalled();
    // over: yes
    expect(await rt.handover({ id: 'next', create: () => fakeWorld() }, {}, fakeHost())).toBe(true);
    expect(rt.current.module.id).toBe('next');
    expect(old.dispose).toHaveBeenCalledTimes(1);
  });

  it('a handover off screen, where no frame comes, goes on without a cover after a moment', async () => {
    let seen = false;
    const { rt, loop } = make({ visible: () => seen });
    await rt.mount({ id: 'old', create: () => fakeWorld() }, {}, fakeHost());
    const next = fakeWorld({ wants: () => false });
    const t0 = Date.now();
    expect(await rt.handover({ id: 'next', create: () => next }, {}, fakeHost())).toBe(true);
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(rt.gfx.snapshot).not.toHaveBeenCalled();
    seen = true;
    expect(loop.tick(10)).toBe(false); // (no cover to fade, a world at rest)
    expect(next.draw).toHaveBeenCalledTimes(1);
  });

  it('a handover with `after` keeps the old world drawing until that is done, then takes the cover', async () => {
    const { rt, loop } = make();
    const old = fakeWorld({ wants: () => true });
    await rt.mount({ id: 'old', create: () => old }, {}, fakeHost());
    loop.tick(0);
    let done;
    const after = new Promise((r) => (done = r));
    const next = fakeWorld({ wants: () => true });
    const p = rt.handover({ id: 'next', create: () => next }, {}, fakeHost(), { fade: 600, after });
    await settled();
    loop.tick(100);
    loop.tick(200);
    expect(old.draw).toHaveBeenCalledTimes(3); // made, and still the old world's moment
    expect(rt.gfx.snapshot).not.toHaveBeenCalled();
    done();
    await settled();
    loop.tick(300); // the cover
    expect(rt.gfx.snapshot).toHaveBeenCalledTimes(1);
    expect(await p).toBe(true);
    loop.tick(400);
    expect(next.draw).toHaveBeenCalledTimes(1);
    expect(old.draw).toHaveBeenCalledTimes(4);
  });

  it('a handover no longer wanted lets its new world go: the old one draws on with its keys back', async () => {
    const { rt, loop, input } = make();
    input.bind = vi.fn();
    input.bindings = vi.fn(() => ({ actions: { old: ['KeyO'] }, axes: {} }));
    const old = fakeWorld({ wants: () => true });
    await rt.mount({ id: 'old', create: () => old }, {}, fakeHost());
    loop.tick(0);
    // not wanted by the time it is made
    const first = fakeWorld();
    const onBuilt = vi.fn();
    expect(await rt.handover({ id: 'next', create: () => first }, {}, fakeHost(), { wanted: () => false, onBuilt })).toBe(false);
    expect(first.dispose).toHaveBeenCalledTimes(1);
    expect(onBuilt).not.toHaveBeenCalled();
    expect(old.dispose).not.toHaveBeenCalled();
    expect(rt.current.world).toBe(old);
    expect(rt.loading).toBe(null);
    expect(rt.status).toBe('on');
    expect(input.bind).toHaveBeenLastCalledWith({ old: ['KeyO'] }, { axes: {} });
    // wanted as it is made, given up while `after` is waited on
    let on = true;
    let done;
    const second = fakeWorld();
    const p = rt.handover({ id: 'next', create: () => second }, {}, fakeHost(), { wanted: () => on, after: new Promise((r) => (done = r)) });
    await settled();
    on = false;
    done();
    expect(await p).toBe(false);
    expect(second.dispose).toHaveBeenCalledTimes(1);
    expect(rt.gfx.snapshot).not.toHaveBeenCalled();
    expect(rt.current.world).toBe(old);
    loop.tick(100);
    expect(old.draw.mock.calls.length).toBeGreaterThan(1);
    // and one still wanted takes over as ever
    const third = fakeWorld({ wants: () => true });
    const q = rt.handover({ id: 'next', create: () => third }, {}, fakeHost(), { wanted: () => true });
    await settled();
    loop.tick(200);
    expect(await q).toBe(true);
    expect(rt.current.world).toBe(third);
    expect(old.dispose).toHaveBeenCalledTimes(1);
  });

  it('a handoff that throws still hands over with from null', async () => {
    const { rt } = make();
    const old = fakeWorld({ handoff: () => { throw new Error('no'); } });
    await rt.mount({ id: 'old', create: () => old }, {}, fakeHost());
    const create = vi.fn(() => fakeWorld());
    await rt.handover({ id: 'next', create }, { b: 2 }, fakeHost());
    expect(create.mock.calls[0][1]).toEqual({ b: 2, from: null });
    expect(old.dispose).toHaveBeenCalled();
  });

  it('a handover with nothing mounted is a mount', async () => {
    const { rt } = make();
    const create = vi.fn(() => fakeWorld());
    await rt.handover({ id: 'next', create }, {}, fakeHost());
    expect(create.mock.calls[0][1]).toEqual({ from: null });
    expect(rt.status).toBe('ready');
  });

  it('unmount disposes, clears input and fades audio, keeps the canvas', async () => {
    const { rt, input, audio, assets } = make();
    const world = fakeWorld();
    await rt.mount({ id: 'a', create: () => world }, {}, fakeHost());
    rt.unmount();
    expect(world.dispose).toHaveBeenCalled();
    expect(input.detach).toHaveBeenCalled();
    expect(input.unbind).toHaveBeenCalled();
    expect(audio.fadeOut).toHaveBeenCalled();
    expect(assets.drop).toHaveBeenCalledWith('a');
    expect(rt.gfx.dispose).not.toHaveBeenCalled();
    expect(rt.status).toBe('idle');
    expect(rt.current).toBe(null);
  });

  it('unmount lets go of the page the world was in: its box, the canvas out of a box no longer shown, and the renderer’s draws noted', async () => {
    const { rt } = make();
    await rt.mount({ id: 'a', create: () => fakeWorld() }, {}, fakeHost());
    rt.gfx.leave = vi.fn();
    expect(rt.host).not.toBe(null);
    rt.unmount();
    expect(rt.host).toBe(null);
    expect(rt.gfx.canvas.remove).toHaveBeenCalled();
    expect(rt.gfx.leave).toHaveBeenCalled();
  });

  it('a canvas whose box is still on the page stays in it at unmount', async () => {
    const { rt } = make();
    await rt.mount({ id: 'a', create: () => fakeWorld() }, {}, fakeHost());
    rt.gfx.canvas.isConnected = true;
    rt.unmount();
    expect(rt.gfx.canvas.remove).not.toHaveBeenCalled();
  });

  it('the next world’s first frame lets go of the last one’s draws (gfx.sweep)', async () => {
    const { rt, loop } = make();
    await rt.mount({ id: 'a', create: () => fakeWorld() }, {}, fakeHost());
    rt.unmount();
    rt.gfx.sweep = vi.fn();
    await rt.mount({ id: 'b', create: () => fakeWorld() }, {}, fakeHost());
    expect(rt.gfx.sweep).not.toHaveBeenCalled();
    loop.tick(16);
    expect(rt.gfx.sweep).toHaveBeenCalledTimes(1);
    loop.tick(32);
    expect(rt.gfx.sweep).toHaveBeenCalledTimes(1);
  });

  it('a lost context sets lost, and a later mount makes a new backend', async () => {
    const { rt, makeBackend } = make();
    const world = fakeWorld();
    await rt.mount({ id: 'a', create: () => world }, {}, fakeHost());
    const first = rt.gfx;
    makeBackend.mock.calls[0][1].onLost();
    expect(rt.status).toBe('lost');
    expect(world.dispose).toHaveBeenCalled();
    expect(first.dispose).toHaveBeenCalled();
    await rt.mount({ id: 'a', create: () => fakeWorld() }, {}, fakeHost());
    expect(makeBackend).toHaveBeenCalledTimes(2);
    expect(rt.status).toBe('ready');
  });

  it('a WebGPU loss with a world up: lost, recoverable, and the loss told once with its kind', async () => {
    const onLoss = vi.fn();
    const { rt, makeBackend } = make({ gpu: true, onLoss });
    await rt.mount({ id: 'n', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost());
    expect(rt.recoverable).toBe(false);
    makeBackend.mock.calls[0][1].onLost({ reason: 'unknown', message: 'DXGI_ERROR_DEVICE_HUNG', adapter: { vendor: 'amd', architecture: 'rdna-3' } });
    expect(rt.status).toBe('lost');
    expect(rt.recoverable).toBe(true);
    expect(rt.lostModule).toBe('n');
    expect(onLoss).toHaveBeenCalledTimes(1);
    expect(onLoss).toHaveBeenCalledWith(expect.objectContaining({ kind: 'webgpu', reason: 'unknown', adapter: { vendor: 'amd', architecture: 'rdna-3' } }));
  });

  it('a loss while the world is still being made ends that make quietly: lost, not failed', async () => {
    const { rt, makeBackend } = make({ gpu: true });
    let finish;
    const pending = new Promise((r) => (finish = r));
    const late = fakeWorld();
    const mounting = rt.mount({ id: 'n', shading: 'nodes', create: () => pending }, {}, fakeHost());
    await flush();
    makeBackend.mock.calls[0][1].onLost({ reason: 'unknown' });
    finish(late);
    expect(await mounting).toBe(false);
    expect(rt.status).toBe('lost');
    expect(rt.current).toBe(null);
    expect(late.dispose).toHaveBeenCalled();
    // (and the next mount comes up on WebGL 2)
    await rt.mount({ id: 'n', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost());
    expect(makeBackend.mock.calls[1][0]).toBe('nodes-webgl');
    expect(rt.status).toBe('ready');
  });

  it('the visit’s first loss on WebGL is recoverable (a driver’s reset), its second is not', async () => {
    const { rt, makeBackend } = make();
    await rt.mount({ id: 'g', create: () => fakeWorld() }, {}, fakeHost());
    makeBackend.mock.calls[0][1].onLost();
    expect(rt.status).toBe('lost');
    expect(rt.recoverable).toBe(true);
    expect(rt.lostModule).toBe('g');
    await rt.mount({ id: 'g', create: () => fakeWorld() }, {}, fakeHost());
    expect(makeBackend.mock.calls[1][0]).toBe('webgl');
    expect(rt.status).toBe('ready');
    makeBackend.mock.calls[1][1].onLost();
    expect(rt.recoverable).toBe(false);
  });

  it('a loss on WebGL 2 has nowhere left to go: not recoverable', async () => {
    const { rt, makeBackend } = make({ gpu: true });
    await rt.mount({ id: 'n', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost());
    makeBackend.mock.calls[0][1].onLost();
    await rt.mount({ id: 'n', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost());
    makeBackend.mock.calls[1][1].onLost();
    expect(rt.recoverable).toBe(false);
  });

  // (the owner's word: WebGPU wherever a GPU is detected, tried; WebGL 2 when that fails)
  it('a WebGPU device that cannot be made is WebGL 2 at once, for the page, not a failed mount', async () => {
    const makeBackend = vi.fn((kind) => (kind === 'webgpu' ? Promise.reject(new Error('requestDevice failed')) : fakeBackend()));
    const { rt } = make({ gpu: true, makeBackend });
    expect(await rt.mount({ id: 'n', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost())).toBe(true);
    expect(makeBackend.mock.calls.map((c) => c[0])).toEqual(['webgpu', 'nodes-webgl']);
    expect(rt.status).toBe('ready');
    // (and the next world goes straight to WebGL 2)
    await rt.mount({ id: 'm', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost());
    expect(makeBackend.mock.calls.map((c) => c[0])).toEqual(['webgpu', 'nodes-webgl']);
  });

  it('?gpu=webgpu asked for WebGPU outright: a device that cannot be made fails the mount, not WebGL 2', async () => {
    const makeBackend = vi.fn((kind) => (kind === 'webgpu' ? Promise.reject(new Error('requestDevice failed')) : fakeBackend()));
    const { rt } = make({ gpu: true, makeBackend, override: 'webgpu' });
    expect(await rt.mount({ id: 'n', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost())).toBe(false);
    expect(makeBackend.mock.calls.map((c) => c[0])).toEqual(['webgpu']);
    expect(rt.status).toBe('failed');
  });

  it('a WebGL 2 backend that cannot be made either fails the mount, once', async () => {
    const makeBackend = vi.fn(() => Promise.reject(new Error('no context')));
    const { rt } = make({ gpu: true, makeBackend });
    expect(await rt.mount({ id: 'n', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost())).toBe(false);
    expect(makeBackend.mock.calls.map((c) => c[0])).toEqual(['webgpu', 'nodes-webgl']);
    expect(rt.status).toBe('failed');
  });

  it('a chip lost twice this week starts on WebGL 2 (lost at creation)', async () => {
    const { rt, makeBackend } = make({ gpu: true, lost: true });
    await rt.mount({ id: 'n', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost());
    expect(makeBackend.mock.calls[0][0]).toBe('nodes-webgl');
  });

  it('a nodes module without a gpu mounts on nodes-webgl', async () => {
    const { rt, makeBackend } = make({ gpu: false });
    await rt.mount({ id: 'n', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost());
    expect(makeBackend.mock.calls[0][0]).toBe('nodes-webgl'); // (never the classic renderer: it can't draw nodes)
    expect(rt.status).toBe('ready');
  });

  it('a webgpu loss comes back on nodes-webgl, and a loss there stays there', async () => {
    const { rt, makeBackend } = make({ gpu: true });
    await rt.mount({ id: 'n', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost());
    expect(makeBackend.mock.calls[0][0]).toBe('webgpu');
    makeBackend.mock.calls[0][1].onLost();
    await rt.mount({ id: 'n', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost());
    expect(makeBackend.mock.calls[1][0]).toBe('nodes-webgl');
    makeBackend.mock.calls[1][1].onLost();
    await rt.mount({ id: 'n', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost());
    expect(makeBackend.mock.calls[2][0]).toBe('nodes-webgl');
    // and a glsl world after all that is on the classic renderer, as ever
    await rt.mount({ id: 'g', create: () => fakeWorld() }, {}, fakeHost());
    expect(makeBackend.mock.calls[3][0]).toBe('webgl');
  });

  // (the owner's ruling on lane T2: no Star Wars world draws on the classic
  // renderer, whatever its level; a module that says it brings a classic
  // path is not taken at its word)
  it('a nodes module is made on the node renderer at every quality level, and a change of level never remakes it on another', async () => {
    const quality = { ...fakeQuality(), detail: 'high', retune: vi.fn((l) => (quality.detail = l)) };
    const { rt, makeBackend } = make({ gpu: false, quality });
    const surface = { id: 's', shading: 'nodes', classic: true, create: () => fakeWorld({ onQuality: vi.fn() }) }; // (a world that retunes in place)
    await rt.mount(surface, {}, fakeHost());
    for (const level of ['low', 'mid', 'high', 'ultra', 'low']) expect(rt.requality(level)).not.toBe('reload');
    expect(makeBackend.mock.calls.map((c) => c[0])).toEqual(['nodes-webgl']);
    for (const level of ['low', 'mid']) {
      quality.detail = level;
      await rt.mount({ ...surface, id: `s-${level}` }, {}, fakeHost());
    }
    expect(makeBackend.mock.calls.map((c) => c[0])).toEqual(['nodes-webgl']);
  });

  it('WebGPU at low and mid where the browser has it, and the node renderer over WebGL 2 where it will not start: never the classic renderer', async () => {
    for (const detail of ['low', 'mid']) {
      const quality = { ...fakeQuality(), detail };
      const ok = make({ gpu: true, quality });
      await ok.rt.mount({ id: 's', shading: 'nodes', classic: true, create: () => fakeWorld() }, {}, fakeHost());
      expect(ok.makeBackend.mock.calls.map((c) => c[0])).toEqual(['webgpu']);
      const makeBackend = vi.fn((kind) => (kind === 'webgpu' ? Promise.reject(new Error('no device')) : fakeBackend()));
      const { rt } = make({ gpu: true, quality, makeBackend });
      await rt.mount({ id: 's', shading: 'nodes', classic: true, create: () => fakeWorld() }, {}, fakeHost());
      expect(makeBackend.mock.calls.map((c) => c[0])).toEqual(['webgpu', 'nodes-webgl']);
      expect(rt.status).toBe('ready');
    }
  });

  it('settles on an even 30 when the frames stay under 50 fps with nothing left to lower, and starts at every beat', async () => {
    const loop = fakeLoop();
    loop.ctl.setCadence = vi.fn();
    const quality = fakeQuality();
    quality.floored = true;
    const { rt } = make({ loop: loop.create, quality });
    await rt.mount({ id: 'a', create: () => fakeWorld({ wants: () => true }) }, {}, fakeHost());
    expect(loop.ctl.setCadence).toHaveBeenLastCalledWith(1);
    for (let t = 0; t < 8000; t += 25) loop.tick(t);
    expect(loop.ctl.setCadence).toHaveBeenLastCalledWith(2);
  });

  it('a create that throws fails the mount', async () => {
    const { rt } = make();
    await rt.mount({ id: 'a', create: () => { throw new Error('nope'); } }, {}, fakeHost());
    expect(rt.status).toBe('failed');
    expect(rt.current).toBe(null);
  });

  it('a new quality level sets the ratio and tells the world', async () => {
    const quality = fakeQuality();
    quality.frame = vi.fn(() => 2);
    quality.ratio = 1.44;
    const { rt, loop } = make({ quality });
    const world = fakeWorld({ wants: () => true, lowerQuality: vi.fn() });
    await rt.mount({ id: 'a', create: () => world }, {}, fakeHost());
    loop.tick(16);
    expect(rt.gfx.setRatio).toHaveBeenCalledWith(1.44);
    expect(world.lowerQuality).toHaveBeenCalledWith(2);
  });

  it('a new quality level is set before the frame is drawn, so the resized buffer is never shown cleared', async () => {
    const order = [];
    const quality = fakeQuality();
    let next = null;
    quality.frame = vi.fn(() => {
      const l = next;
      next = null;
      return l;
    });
    const gfx = fakeBackend();
    gfx.setRatio = vi.fn(() => order.push('setRatio'));
    const { rt, loop } = make({ quality, makeBackend: () => gfx });
    const world = fakeWorld({ wants: () => true, lowerQuality: vi.fn(() => order.push('lowerQuality')), draw: vi.fn(() => order.push('draw')) });
    await rt.mount({ id: 'a', create: () => world }, {}, fakeHost());
    loop.tick(16);
    order.length = 0;
    next = 1;
    loop.tick(33);
    expect(order).toEqual(['setRatio', 'lowerQuality', 'draw']);
  });

  it('a frame whose draw throws after a level change still fails the world', async () => {
    const quality = fakeQuality();
    quality.frame = vi.fn(() => 1);
    const { rt, loop } = make({ quality });
    const world = fakeWorld({ lowerQuality: vi.fn(), draw: () => { throw new Error('boom'); } });
    await rt.mount({ id: 'a', create: () => world }, {}, fakeHost());
    for (let i = 1; i < FRAME_TRIES; i++) loop.tick(16 * i);
    expect(loop.tick(16 * FRAME_TRIES)).toBe(false);
    expect(world.lowerQuality).toHaveBeenCalledWith(1);
    expect(rt.status).toBe('failed');
    expect(world.dispose).toHaveBeenCalled();
  });

  it('each world gives the governor a fresh start: reset and held before its ratio is set, so that ratio is the sharpest', async () => {
    const order = [];
    const quality = fakeQuality();
    let scale = 0.72; // (the last world had it softened)
    quality.ratioUnder = (cap) => Math.min(cap ?? Infinity, 2) * scale;
    quality.reset = vi.fn(() => {
      order.push('reset');
      scale = 1;
    });
    quality.hold = vi.fn((ms) => order.push(`hold ${ms}`));
    const gfx = fakeBackend();
    gfx.setRatio = vi.fn((r) => order.push(`setRatio ${r}`));
    const { rt } = make({ quality, makeBackend: () => gfx });
    await rt.mount({ id: 'galaxy', ratio: 1.5, create: () => fakeWorld() }, {}, fakeHost());
    expect(order).toEqual(['reset', 'hold 3000', 'setRatio 1.5']);
  });

  // This replaced a test that pinned a kick after the new ratio was set
  // under the old world. The kick only helped a handover begun outside a
  // frame. A take-off begins inside the surface's own draw, so the build
  // resumed after that draw, in the same task, with the next frame already
  // queued, and the resize showed the cleared buffer for a frame. The new
  // world's fresh start now waits for the cover instead.
  it("a handover begun inside the old world's draw leaves its canvas alone: the new world's fresh start and ratio come under the cover", async () => {
    const order = [];
    const quality = fakeQuality();
    let scale = 1;
    quality.ratioUnder = (cap) => Math.min(cap ?? Infinity, 2) * scale;
    quality.reset = vi.fn(() => {
      order.push('reset');
      scale = 1;
    });
    quality.hold = vi.fn((ms) => order.push(`hold ${ms}`));
    const gfx = fakeBackend();
    gfx.setRatio = vi.fn((r) => order.push(`setRatio ${r}`));
    gfx.setSize = vi.fn((w, h) => order.push(`setSize ${w}x${h}`));
    gfx.snapshot = vi.fn(() => {
      order.push('snapshot');
      return { set: vi.fn(), remove: vi.fn() };
    });
    const { rt, loop } = make({ quality, makeBackend: () => gfx });
    let board = false;
    const galaxy = fakeWorld({ wants: () => true, draw: vi.fn(() => order.push('draw galaxy')) });
    const surface = fakeWorld({
      wants: () => true,
      draw: vi.fn(() => {
        order.push('draw surface');
        // (taking off: the surface's draw emits 'leaving', and the page hands over there and then)
        if (board) {
          board = false;
          rt.handover({ id: 'galaxy', ratio: 1.5, create: () => galaxy }, {}, fakeHost());
        }
      }),
    });
    await rt.mount({ id: 'surface', ratio: 1.5, create: () => surface }, {}, fakeHost());
    loop.tick(0);
    scale = 0.85; // (it struggled: softened, and its canvas drawn at 1.275)
    board = true;
    order.length = 0;
    loop.tick(16);
    await settled(); // (the microtasks after the frame: still before the browser paints)
    expect(order).toEqual(['draw surface']); // nothing written to the canvas it has just drawn
    loop.tick(33); // the old world's last frame, kept as the cover
    await settled();
    loop.tick(50);
    expect(order).toEqual(['draw surface', 'draw surface', 'snapshot', 'reset', 'hold 3000', 'setRatio 1.5', 'setSize 640x360', 'draw galaxy']);
  });

  it("the governor isn't fed the old world's frames while the next world is made", async () => {
    const { rt, loop, quality } = make();
    await rt.mount({ id: 'old', create: () => fakeWorld({ wants: () => true }) }, {}, fakeHost());
    loop.tick(0);
    expect(quality.frame).toHaveBeenCalledTimes(1);
    let readyNew;
    const p = rt.handover({ id: 'next', create: () => fakeWorld({ wants: () => true, ready: new Promise((r) => (readyNew = r)) }) }, {}, fakeHost());
    await flush();
    loop.tick(100);
    loop.tick(200); // (the old world drawing on, its frames carrying the new one's making)
    expect(quality.frame).toHaveBeenCalledTimes(1);
    readyNew();
    await settled();
    loop.tick(300); // (the cover)
    await p;
    loop.tick(400); // the new world's first frame: its own from here
    expect(quality.frame).toHaveBeenCalledTimes(2);
    expect(quality.frame).toHaveBeenLastCalledWith(400);
  });

  it('a module that softens through its own post chain keeps its canvas as it is, and is told the level', async () => {
    const quality = fakeQuality();
    let scale = 1;
    quality.ratioUnder = vi.fn((cap, { unscaled = false } = {}) => Math.min(cap ?? Infinity, 2) * (unscaled ? 1 : scale));
    quality.frame = vi.fn(() => {
      scale = 0.72;
      return 2;
    });
    const { rt, loop } = make({ quality });
    const world = fakeWorld({ wants: () => true, lowerQuality: vi.fn() });
    await rt.mount({ id: 'galaxy', ratio: 1.5, sharpness: 'own', create: () => world }, {}, fakeHost());
    expect(rt.gfx.setRatio).toHaveBeenLastCalledWith(1.5);
    loop.tick(16);
    expect(world.lowerQuality).toHaveBeenCalledWith(2);
    for (const [r] of rt.gfx.setRatio.mock.calls) expect(r).toBe(1.5); // (never the scaled 1.08)
    // a module without it is drawn at the scaled ratio, as before
    const plain = fakeWorld({ wants: () => true, lowerQuality: vi.fn() });
    scale = 1;
    await rt.mount({ id: 'surface', ratio: 1.5, create: () => plain }, {}, fakeHost());
    loop.tick(32);
    expect(rt.gfx.setRatio).toHaveBeenLastCalledWith(1.5 * 0.72);
    expect(plain.lowerQuality).toHaveBeenCalledWith(2);
  });

  it("a module that supersamples in its own passes is given a canvas of the screen's own pixels", async () => {
    const quality = fakeQuality();
    // (the least, 1.5, is the passes' to draw; the screen is 1×)
    quality.ratioUnder = vi.fn((cap, { screen = false } = {}) => Math.min(cap ?? Infinity, screen ? 1 : 1.5));
    const { rt, loop } = make({ quality });
    const world = fakeWorld({ wants: () => true });
    await rt.mount({ id: 'universe', ratio: 2, sharpness: 'own', canvas: 'screen', create: () => world }, {}, fakeHost());
    expect(quality.ratioUnder).toHaveBeenLastCalledWith(2, { unscaled: true, screen: true });
    expect(rt.gfx.setRatio).toHaveBeenLastCalledWith(1);
    loop.tick(16);
    // a module without it keeps the canvas it had, the least and all
    await rt.mount({ id: 'galaxy', ratio: 1.5, sharpness: 'own', create: () => fakeWorld() }, {}, fakeHost());
    expect(rt.gfx.setRatio).toHaveBeenLastCalledWith(1.5);
  });

  it('sizes the map for the mounted box and recomputes its target as the box rotates', async () => {
    const { rt, quality, loop } = make();
    quality.ratioUnder = vi.fn((cap, { ultra4k, viewport }) => ultra4k && viewport ? 3840 / Math.max(viewport.w, viewport.h) : 1);
    const world = fakeWorld({ wants: () => true });
    await rt.mount({ id: 'universe', ultra4k: true, canvas: 'screen', sharpness: 'own', create: () => world }, {}, fakeHost());
    expect(rt.gfx.setSize).toHaveBeenLastCalledWith(640, 360, 6);
    rt.resize(720, 1280);
    loop.tick(100);
    expect(rt.gfx.setSize).toHaveBeenLastCalledWith(720, 1280, 3);
  });

  it("a module's ratio caps the sharpness it's drawn at", async () => {
    const quality = fakeQuality();
    quality.ratioUnder = vi.fn((cap) => Math.min(cap ?? Infinity, 2));
    const { rt } = make({ quality });
    await rt.mount({ id: 'a', ratio: 1.5, create: () => fakeWorld() }, {}, fakeHost());
    expect(rt.gfx.setRatio).toHaveBeenLastCalledWith(1.5);
    await rt.mount({ id: 'b', create: () => fakeWorld() }, {}, fakeHost());
    expect(rt.gfx.setRatio).toHaveBeenLastCalledWith(2);
  });

  it('a handover keeps the keys the new world bound as it was made', async () => {
    const { rt, input } = make();
    input.bind = vi.fn();
    input.bindings = vi.fn(() => ({ actions: { old: ['KeyO'] }, axes: {} }));
    await rt.mount({ id: 'old', create: () => fakeWorld() }, {}, fakeHost());
    input.unbind.mockClear();
    let order = [];
    input.unbind.mockImplementation(() => order.push('unbind'));
    const create = vi.fn(() => {
      order.push('create');
      rt.input.bind({ fly: ['KeyW'] });
      return fakeWorld();
    });
    await rt.handover({ id: 'next', create }, {}, fakeHost());
    expect(order).toEqual(['unbind', 'create']); // (never unbound after it bound them)
    // and a handover that fails gives the old world its keys back
    order = [];
    await rt.handover({ id: 'bad', create: () => { throw new Error('no'); } }, {}, fakeHost());
    expect(input.bind).toHaveBeenLastCalledWith({ old: ['KeyO'] }, { axes: {} });
  });

  it('a handover that fails after the old world has already died reports failed instead of resurrecting it', async () => {
    const { rt, loop, input } = make();
    input.bind = vi.fn();
    input.bindings = vi.fn(() => ({ actions: { old: ['KeyO'] }, axes: {} }));
    let die = false;
    const old = fakeWorld({
      wants: () => true,
      draw() {
        if (die) throw new Error('dead');
      },
    });
    await rt.mount({ id: 'old', create: () => old }, {}, fakeHost());
    input.bind.mockClear();
    let rejectNext;
    const p = rt.handover(
      {
        id: 'next',
        create: () =>
          new Promise((_, rej) => {
            rejectNext = rej;
          }),
      },
      {},
      fakeHost(),
    );
    await settled();
    die = true;
    loop.tick(16);
    loop.tick(32);
    loop.tick(48); // three consecutive frame throws dispose old and clear current
    expect(rt.current).toBeNull();
    rejectNext(new Error('load failed'));
    expect(await p).toBe(false);
    expect(rt.status).toBe('failed');
    expect(input.bind).not.toHaveBeenCalled();
  });

  it('a held cover waits for the page to adopt the world, then fades in its box', async () => {
    const { rt, loop, input } = make();
    const old = fakeWorld({ wants: () => true });
    const host1 = fakeHost();
    await rt.mount({ id: 'old', create: () => old }, {}, host1);
    loop.tick(0);
    const nextMod = { id: 'next', create: () => fakeWorld({ wants: () => true }) };
    const p = rt.handover(nextMod, {}, host1, { fade: 600, held: true });
    await settled();
    loop.tick(16); // (the old world's last frame, kept as the cover)
    await p;
    const snap = rt.gfx.snapshot.mock.results[0].value;
    snap.el = { parentNode: host1 };
    loop.tick(100);
    loop.tick(700);
    expect(snap.set).not.toHaveBeenCalled(); // still covering: no page has it yet
    expect(snap.remove).not.toHaveBeenCalled();
    const host2 = fakeHost();
    expect(rt.adopt({ id: 'other' }, host2)).toBe(false);
    input.attach.mockClear();
    expect(rt.adopt(nextMod, host2)).toBe(true);
    expect(host2.prepend).toHaveBeenCalledWith(rt.gfx.canvas);
    expect(host2.appendChild).toHaveBeenCalledWith(snap.el);
    expect(input.attach).toHaveBeenCalledWith(expect.objectContaining({ host: host2 }));
    expect(rt.host).toBe(host2);
    loop.tick(800);
    loop.tick(1100);
    expect(snap.set).toHaveBeenLastCalledWith(0.5);
    loop.tick(1500);
    expect(snap.remove).toHaveBeenCalled();
  });

  it('a held cover gives up waiting after a few seconds', async () => {
    const { rt, loop } = make();
    await rt.mount({ id: 'old', create: () => fakeWorld({ wants: () => true }) }, {}, fakeHost());
    loop.tick(0);
    const p = rt.handover({ id: 'next', create: () => fakeWorld({ wants: () => true }) }, {}, fakeHost(), { fade: 600, held: true });
    await settled();
    loop.tick(16); // (the old world's last frame, kept as the cover)
    await p;
    const snap = rt.gfx.snapshot.mock.results[0].value;
    loop.tick(100);
    loop.tick(3200);
    loop.tick(3300);
    loop.tick(4000);
    expect(snap.remove).toHaveBeenCalled();
  });

  it('says which module is being made, so a page that leaves drops only its own', async () => {
    const { rt } = make();
    let done;
    const mod = { id: 'a', create: () => new Promise((r) => (done = r)) };
    expect(rt.loading).toBe(null);
    const p = rt.mount(mod, {}, fakeHost());
    expect(rt.loading).toBe(mod);
    await flush();
    done(fakeWorld());
    await p;
    expect(rt.loading).toBe(null);
    const bad = { id: 'b', create: () => { throw new Error('no'); } };
    await rt.mount(bad, {}, fakeHost());
    expect(rt.loading).toBe(null);
    const slow = { id: 'c', create: () => new Promise(() => {}) };
    rt.mount(slow, {}, fakeHost());
    rt.unmount();
    expect(rt.loading).toBe(null); // (dropped)
  });

  it('events reach the page and leave with the world', async () => {
    const { rt } = make();
    const fn = vi.fn();
    const off = rt.events.on('hud', fn);
    rt.events.emit('hud', { km: 1 });
    expect(fn).toHaveBeenCalledWith({ km: 1 });
    off();
    rt.events.emit('hud', { km: 2 });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('a world with an anchor moves the floating origin before its step, and the shift is an origin event', async () => {
    const { rt, loop } = make();
    const seen = [];
    rt.events.on('origin', (e) => seen.push(e));
    let pos = [10, 0, 10];
    const order = [];
    const world = fakeWorld({ anchor: () => pos, step: vi.fn(() => order.push(rt.origin.at[0])), wants: () => true });
    await rt.mount({ id: 'far', create: () => world }, {}, fakeHost());
    loop.tick(16);
    expect(seen).toEqual([]);
    pos = [rt.origin.cell + 1, 0, 0];
    loop.tick(32);
    expect(seen).toEqual([{ shift: [rt.origin.cell, 0, 0] }]);
    expect(order).toEqual([0, rt.origin.cell]); // (moved before the step that frame)
  });

  it('a new world starts at a zero origin; one without an anchor never moves it', async () => {
    const { rt, loop } = make();
    const world = fakeWorld({ anchor: () => [3 * rt.origin.cell, 0, 0], wants: () => true });
    await rt.mount({ id: 'far', create: () => world }, {}, fakeHost());
    loop.tick(16);
    expect(rt.origin.at[0]).toBe(3 * rt.origin.cell);
    await rt.mount({ id: 'near', create: () => fakeWorld({ wants: () => true }) }, {}, fakeHost());
    expect(rt.origin.at).toEqual([0, 0, 0]);
    loop.tick(32);
    expect(rt.origin.at).toEqual([0, 0, 0]);
  });

  it('carries the worker pool it is given', () => {
    const workers = { request: vi.fn() };
    expect(make({ workers }).rt.workers).toBe(workers);
  });
});

describe('the quality level changed while a world is up', () => {
  it('lets a world that can retune itself do so, with the ratio set again', async () => {
    const { rt, quality } = make();
    quality.retune = vi.fn();
    const world = fakeWorld({ onQuality: vi.fn() });
    await rt.mount({ id: 'a', create: () => world }, {}, fakeHost());
    rt.gfx.setRatio.mockClear();
    expect(rt.requality('ultra')).toBe('tuned');
    expect(quality.retune).toHaveBeenCalledWith('ultra');
    expect(world.onQuality).toHaveBeenCalledWith('ultra');
    expect(rt.gfx.setRatio).toHaveBeenCalled();
  });

  it('hands the level to a module’s own onQuality with the world', async () => {
    const { rt } = make();
    const world = fakeWorld();
    const mod = { id: 'a', create: () => world, onQuality: vi.fn() };
    await rt.mount(mod, {}, fakeHost());
    expect(rt.requality('low')).toBe('tuned');
    expect(mod.onQuality).toHaveBeenCalledWith('low', world, rt);
  });

  it('says a world that can’t retune needs a reload, and reloads it with what it had', async () => {
    const { rt } = make();
    const create = vi.fn(() => fakeWorld());
    const mod = { id: 'a', create };
    const host = fakeHost();
    await rt.mount(mod, { x: 1 }, host);
    expect(rt.requality('high')).toBe('reload');
    expect(await rt.reload()).toBe(true);
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1][1]).toEqual({ x: 1 });
    expect(rt.current.module).toBe(mod);
  });

  it('does nothing with no world up, or one still on its way, but the next world is built at the new level', async () => {
    const { rt, quality } = make();
    quality.retune = vi.fn();
    expect(rt.requality('high')).toBe('idle');
    expect(quality.retune).toHaveBeenCalledWith('high');
    expect(await rt.reload()).toBe(false);
    let finish;
    const p = rt.mount({ id: 'a', create: () => new Promise((r) => (finish = r)) }, {}, fakeHost());
    await flush();
    expect(rt.requality('high')).toBe('idle');
    finish(fakeWorld());
    await p;
  });

  it('a world whose retune throws is offered a reload instead', async () => {
    const { rt } = make();
    await rt.mount({ id: 'a', create: () => fakeWorld({ onQuality: () => { throw new Error('no'); } }) }, {}, fakeHost());
    expect(rt.requality('high')).toBe('reload');
  });

  it('hands the video settings to a world’s onVideo, or its module’s; a world without one needs a reload; none up is idle (lane V1)', async () => {
    const { rt } = make();
    expect(rt.revideo({ gi: 'low' })).toBe('idle');
    expect(rt.video).toEqual({ gi: 'low' });
    const world = fakeWorld({ onVideo: vi.fn() });
    await rt.mount({ id: 'a', create: () => world }, {}, fakeHost());
    expect(rt.revideo({ aa: 'smaa' })).toBe('tuned');
    expect(world.onVideo).toHaveBeenCalledWith({ aa: 'smaa' });
    rt.unmount();
    const mod = { id: 'b', create: () => fakeWorld(), onVideo: vi.fn() };
    await rt.mount(mod, {}, fakeHost());
    expect(rt.revideo({ aa: 'off' })).toBe('tuned');
    expect(mod.onVideo).toHaveBeenCalledWith({ aa: 'off' }, rt.current.world, rt);
    rt.unmount();
    await rt.mount({ id: 'c', create: () => fakeWorld() }, {}, fakeHost());
    expect(rt.revideo({ aa: 'off' })).toBe('reload');
  });

  it('asks the backend for HDR when the video settings say so (lane H1)', async () => {
    const { rt, makeBackend } = make({ video: { hdr: 'on' } });
    await rt.mount({ id: 'a', create: () => fakeWorld() }, {}, fakeHost());
    expect(makeBackend).toHaveBeenCalledWith('webgl', expect.objectContaining({ hdr: true }));
    rt.unmount();
    const { rt: rt2, makeBackend: mb2 } = make();
    await rt2.mount({ id: 'b', create: () => fakeWorld() }, {}, fakeHost());
    expect(mb2).toHaveBeenCalledWith('webgl', expect.objectContaining({ hdr: false }));
  });

  it('sets the sharpness and draws again', async () => {
    const { rt, quality } = make();
    quality.setSharpness = vi.fn();
    await rt.mount({ id: 'a', create: () => fakeWorld() }, {}, fakeHost());
    rt.gfx.setRatio.mockClear();
    rt.sharpen(1.5);
    expect(quality.setSharpness).toHaveBeenCalledWith(1.5);
    expect(rt.gfx.setRatio).toHaveBeenCalled();
  });
});

describe('calibration switched off (the QA scripts: ?calibrate=off)', () => {
  const tuneSteps = (rt) => {
    const steps = [];
    rt.events.on('prepare', (e) => e.step === 'tune' && steps.push(e));
    return steps;
  };

  it('calibrates a world on mount by default', async () => {
    const { rt, quality } = make();
    quality.setLevel = vi.fn();
    const steps = tuneSteps(rt);
    await rt.mount({ id: 'a', create: () => fakeWorld() }, {}, fakeHost());
    await settled();
    expect(steps).toHaveLength(1);
  });

  it('keeps a level under the name a module calibrates as, where it gives one', async () => {
    const kept = new Map();
    vi.stubGlobal('localStorage', { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) });
    try {
      const { rt, quality } = make();
      quality.setLevel = vi.fn();
      await rt.mount({ id: 'galaxy', calibrateAs: 'galaxy-fsr', create: () => fakeWorld() }, {}, fakeHost());
      await settled();
      await rt.mount({ id: 'plain', create: () => fakeWorld() }, {}, fakeHost());
      await settled();
      const keys = Object.keys(JSON.parse(kept.get('tp-calibration')));
      expect(keys.some((k) => k.includes('|galaxy-fsr|'))).toBe(true);
      expect(keys.some((k) => k.includes('|galaxy|'))).toBe(false);
      expect(keys.some((k) => k.includes('|plain|'))).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('skips the walk and leaves the world at its sharpest step', async () => {
    const { rt, quality } = make({ calibrate: false });
    quality.setLevel = vi.fn();
    const steps = tuneSteps(rt);
    await rt.mount({ id: 'a', create: () => fakeWorld() }, {}, fakeHost());
    await settled();
    expect(steps).toHaveLength(0);
    expect(quality.setLevel).not.toHaveBeenCalled();
  });
});

describe('the picture’s source and cadence (lane N2)', () => {
  const gpuMake = (overrides = {}) => {
    const gfx = { ...fakeBackend(), backend: 'webgpu' };
    const quality = { ...fakeQuality(), tier: 'ultra', setSource: vi.fn(), source: 'gpu', reset: vi.fn(), hold: vi.fn() };
    const loop = fakeLoop();
    loop.ctl.setCadence = vi.fn();
    const rt = createRuntime({ makeBackend: vi.fn(() => gfx), loop: loop.create, input: fakeInput(), quality, audio: fakeAudio(), assets: fakeAssets(), gpu: true, ...overrides });
    return { rt, gfx, quality, loop };
  };

  it('a node world on WebGPU takes the GPU clock, made once a renderer', async () => {
    const clock = { available: true, frame: vi.fn(), last: null };
    const gpuClock = vi.fn(() => clock);
    const { rt, quality, gfx } = gpuMake({ gpuClock });
    await rt.mount({ id: 'n', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost());
    await rt.mount({ id: 'm', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost());
    expect(gpuClock).toHaveBeenCalledTimes(1);
    expect(gpuClock).toHaveBeenCalledWith(gfx.renderer);
    expect(quality.setSource).toHaveBeenLastCalledWith('gpu', expect.objectContaining({ gpuTime: clock, fps: null, tier: null }));
    expect(rt.gpuClock).toBe(clock);
  });

  it('without a clock a node world keeps the pace, and the classic renderer says so', async () => {
    const { rt, quality } = gpuMake();
    await rt.mount({ id: 'n', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost());
    expect(quality.setSource).toHaveBeenLastCalledWith('cpu', expect.objectContaining({ gpuTime: null, fps: null, tier: null }));
    const q = { ...fakeQuality(), setSource: vi.fn() };
    const classic = make({ quality: q });
    await classic.rt.mount({ id: 'g', create: () => fakeWorld() }, {}, fakeHost());
    expect(q.setSource).toHaveBeenLastCalledWith('classic', expect.objectContaining({ gpuTime: null, fps: null, tier: null }));
  });

  it('tunes the pace to a module’s own as each world starts, and to the pace’s own for one without', async () => {
    const q = { ...fakeQuality(), tune: vi.fn() };
    const { rt } = make({ quality: q });
    const pace = { target: 1000 / 60, strikes: 2, climb: true };
    await rt.mount({ id: 'u', pace, create: () => fakeWorld() }, {}, fakeHost());
    expect(q.tune).toHaveBeenLastCalledWith(pace);
    await rt.mount({ id: 'g', create: () => fakeWorld() }, {}, fakeHost());
    expect(q.tune).toHaveBeenLastCalledWith(null);
  });

  it('lets the frames drawn under a cover over the page go by unjudged (a jump’s dark)', async () => {
    const { setScreenCover } = await import('../lib/screenCover');
    const q = { ...fakeQuality(), hold: vi.fn(), reset: vi.fn() };
    const { rt, loop } = make({ quality: q });
    await rt.mount({ id: 'u', create: () => fakeWorld() }, {}, fakeHost());
    q.hold.mockClear();
    loop.tick(100);
    expect(q.hold).not.toHaveBeenCalled();
    const jump = {};
    setScreenCover(jump, true);
    try {
      loop.tick(120);
      expect(q.hold).toHaveBeenCalledWith(300);
    } finally {
      setScreenCover(jump, false);
    }
    q.hold.mockClear();
    loop.tick(140);
    expect(q.hold).not.toHaveBeenCalled();
  });

  it('draws a world under a cover that hides the page whole at every fourth beat, its step at every one (coverBeat)', async () => {
    const { setScreenOpaque } = await import('../lib/screenCover');
    const step = vi.fn();
    const draw = vi.fn();
    const { rt, loop } = make();
    await rt.mount({ id: 'u', create: () => fakeWorld({ step, draw, wants: () => true }) }, {}, fakeHost());
    loop.tick(100); // (its first frame)
    step.mockClear();
    draw.mockClear();
    const film = {};
    setScreenOpaque(film, true);
    try {
      for (let i = 1; i <= 8; i++) loop.tick(100 + 16 * i);
      expect(step).toHaveBeenCalledTimes(8);
      expect(draw).toHaveBeenCalledTimes(2);
      // (a draw is given the time since the last one drawn: four beats)
      expect(draw.mock.calls[1][0].dt).toBeCloseTo(0.064);
    } finally {
      setScreenOpaque(film, false);
    }
    draw.mockClear();
    // (the cover lifting: drawn at once, and at every beat after)
    loop.tick(100 + 16 * 9);
    loop.tick(100 + 16 * 10);
    expect(draw).toHaveBeenCalledTimes(2);
  });

  it('draws a world with no step of its own at every beat under a whole cover: its draw is its simulation', async () => {
    const { setScreenOpaque } = await import('../lib/screenCover');
    const draw = vi.fn();
    const { rt, loop } = make();
    await rt.mount({ id: 'u', create: () => fakeWorld({ draw, wants: () => true }) }, {}, fakeHost());
    loop.tick(100);
    draw.mockClear();
    const veil = {};
    setScreenOpaque(veil, true);
    try {
      for (let i = 1; i <= 8; i++) loop.tick(100 + 16 * i);
      expect(draw).toHaveBeenCalledTimes(8);
    } finally {
      setScreenOpaque(veil, false);
    }
  });

  it('tells a world with no step which beats under a whole cover nobody sees: three in four, never the first nor one after it lifts', async () => {
    const { setScreenOpaque } = await import('../lib/screenCover');
    const draw = vi.fn();
    const { rt, loop } = make();
    await rt.mount({ id: 'u', create: () => fakeWorld({ draw, wants: () => true }) }, {}, fakeHost());
    loop.tick(100);
    expect(draw.mock.calls.at(-1)[0].unseen).toBe(false);
    draw.mockClear();
    const tunnel = {};
    setScreenOpaque(tunnel, true);
    try {
      for (let i = 1; i <= 8; i++) loop.tick(100 + 16 * i);
      expect(draw.mock.calls.map(([f]) => f.unseen)).toEqual([false, true, true, true, false, true, true, true]);
      // (every beat keeps its own time: the draw is the simulation)
      expect(draw.mock.calls[5][0].dt).toBeCloseTo(0.016);
    } finally {
      setScreenOpaque(tunnel, false);
    }
    draw.mockClear();
    loop.tick(100 + 16 * 9);
    loop.tick(100 + 16 * 10);
    expect(draw.mock.calls.map(([f]) => f.unseen)).toEqual([false, false]);
  });

  it('never says a beat unseen to a world that steps apart from its draw: its draw goes by instead', async () => {
    const { setScreenOpaque } = await import('../lib/screenCover');
    const draw = vi.fn();
    const { rt, loop } = make();
    await rt.mount({ id: 'u', create: () => fakeWorld({ step: vi.fn(), draw, wants: () => true }) }, {}, fakeHost());
    loop.tick(100);
    draw.mockClear();
    const tunnel = {};
    setScreenOpaque(tunnel, true);
    try {
      for (let i = 1; i <= 8; i++) loop.tick(100 + 16 * i);
      expect(draw.mock.calls.map(([f]) => f.unseen)).toEqual([false, false]);
    } finally {
      setScreenOpaque(tunnel, false);
    }
  });

  it('draws a world’s first frame under a whole cover all the same', async () => {
    const { setScreenOpaque } = await import('../lib/screenCover');
    const draw = vi.fn();
    const { rt, loop } = make();
    const jump = {};
    setScreenOpaque(jump, true);
    try {
      const shown = rt.mount({ id: 'u', create: () => fakeWorld({ step: vi.fn(), draw, wants: () => true }) }, {}, fakeHost());
      await flush();
      loop.tick(16);
      loop.tick(32); // (counted from here: the first beat under the cover is drawn too)
      await shown;
      expect(draw).toHaveBeenCalledTimes(2);
      expect(rt.status).toBe('on');
    } finally {
      setScreenOpaque(jump, false);
    }
  });

  it('never tunes the pace to a frame time for a visitor who pins 30', async () => {
    const q = { ...fakeQuality(), tune: vi.fn() };
    const { rt } = make({ quality: q, fps: 30 });
    await rt.mount({ id: 'u', pace: { target: 1000 / 60, climb: true }, create: () => fakeWorld() }, {}, fakeHost());
    expect(q.tune).toHaveBeenLastCalledWith(null);
  });

  it('a new level on the GPU clock never resizes the canvas', async () => {
    const { rt, quality, gfx, loop } = gpuMake();
    const world = fakeWorld({ lowerQuality: vi.fn() });
    await rt.mount({ id: 'n', shading: 'nodes', create: () => world }, {}, fakeHost());
    gfx.setRatio.mockClear();
    quality.frame = vi.fn(() => 1);
    loop.tick(100);
    expect(world.lowerQuality).toHaveBeenCalledWith(1);
    expect(gfx.setRatio).not.toHaveBeenCalled();
  });

  it('draws every second beat for a visitor who pins 30', async () => {
    const { rt, loop } = gpuMake({ fps: 30 });
    await rt.mount({ id: 'n', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost());
    expect(loop.ctl.setCadence).toHaveBeenLastCalledWith(2);
    const plain = gpuMake();
    await plain.rt.mount({ id: 'n', shading: 'nodes', create: () => fakeWorld() }, {}, fakeHost());
    expect(plain.loop.ctl.setCadence).toHaveBeenLastCalledWith(1);
  });
});

// A loss it can come back from (useWorld's recoverNow mounts the page's world
// again): the lost world's own state, its snapshotState(), kept for that mount
// to hand it, and its last picture held over the box till the world made again
// draws, then faded; never a loading screen over a flight.
describe('a lost world made again where it was', () => {
  it('keeps what the lost world said of itself, once, for the same module', async () => {
    const { rt, makeBackend } = make();
    const state = { kind: 'xwing', x: 1, y: 2, z: 3, heading: 0.5 };
    const world = fakeWorld({ snapshotState: vi.fn(() => state) });
    await rt.mount({ id: 'universe', create: () => world }, {}, fakeHost());
    makeBackend.mock.calls[0][1].onLost();
    expect(rt.recoverable).toBe(true);
    expect(world.snapshotState).toHaveBeenCalledTimes(1);
    expect(world.dispose).toHaveBeenCalled();
    expect(rt.consumeRecoveryState('galaxy')).toBe(null);
    expect(rt.consumeRecoveryState('universe')).toBe(state);
    expect(rt.consumeRecoveryState('universe')).toBe(null);
  });

  it('keeps nothing for a loss it cannot come back from, nor past a minute', async () => {
    const clock = vi.spyOn(performance, 'now');
    const { rt, makeBackend } = make();
    const kept = () => ({ x: 0, y: 0, z: 0, heading: 0 });
    await rt.mount({ id: 'universe', create: () => fakeWorld({ snapshotState: kept }) }, {}, fakeHost());
    clock.mockReturnValue(1000);
    makeBackend.mock.calls[0][1].onLost();
    clock.mockReturnValue(62000);
    expect(rt.consumeRecoveryState('universe')).toBe(null);
    clock.mockRestore();
    const second = fakeWorld({ snapshotState: vi.fn(kept) });
    await rt.mount({ id: 'universe', create: () => second }, {}, fakeHost());
    makeBackend.mock.calls[1][1].onLost();
    expect(rt.recoverable).toBe(false);
    expect(second.snapshotState).not.toHaveBeenCalled();
    expect(rt.consumeRecoveryState('universe')).toBe(null);
  });

  it('a world that cannot say its state is lost all the same', async () => {
    const { rt, makeBackend } = make();
    const world = fakeWorld({ snapshotState: () => { throw new Error('mid-dive'); } });
    await rt.mount({ id: 'universe', create: () => world }, {}, fakeHost());
    makeBackend.mock.calls[0][1].onLost();
    expect(rt.status).toBe('lost');
    expect(world.dispose).toHaveBeenCalled();
    expect(rt.consumeRecoveryState('universe')).toBe(null);
  });

  it('holds the lost world’s last picture over its box till the world made again draws, then fades it', async () => {
    const { rt, loop, makeBackend } = make();
    const host = fakeHost();
    await rt.mount({ id: 'universe', create: () => fakeWorld({ wants: () => true }) }, {}, host);
    loop.tick(0);
    const first = rt.gfx;
    const order = [];
    first.snapshot.mockImplementation(() => {
      order.push('snapshot');
      return { set: vi.fn(), remove: vi.fn() };
    });
    first.canvas.remove.mockImplementation(() => order.push('canvas off'));
    makeBackend.mock.calls[0][1].onLost();
    expect(order).toEqual(['snapshot', 'canvas off']);
    expect(first.snapshot).toHaveBeenCalledWith(host);
    const held = first.snapshot.mock.results[0].value;
    expect(held.remove).not.toHaveBeenCalled();
    await rt.mount({ id: 'universe', create: () => fakeWorld({ wants: () => true }) }, {}, host);
    expect(held.remove).not.toHaveBeenCalled();
    loop.tick(100);
    loop.tick(300);
    expect(held.set).toHaveBeenLastCalledWith(0.5);
    loop.tick(600);
    expect(held.remove).toHaveBeenCalled();
  });

  it('lets the held picture go for another module, a failed mount, or the page let go', async () => {
    const lose = async (rt, makeBackend, n) => {
      await rt.mount({ id: 'universe', create: () => fakeWorld() }, {}, fakeHost());
      makeBackend.mock.calls[n][1].onLost({ reason: 'unknown' });
      return makeBackend.mock.results[n].value;
    };
    {
      const { rt, makeBackend } = make({ gpu: true });
      const gfx = await lose(rt, makeBackend, 0);
      await rt.mount({ id: 'galaxy', create: () => fakeWorld() }, {}, fakeHost());
      expect(gfx.snapshot.mock.results[0].value.remove).toHaveBeenCalled();
    }
    {
      const { rt, makeBackend } = make({ gpu: true });
      const gfx = await lose(rt, makeBackend, 0);
      expect(await rt.mount({ id: 'universe', create: () => Promise.reject(new Error('no')) }, {}, fakeHost())).toBe(false);
      expect(rt.status).toBe('failed');
      expect(gfx.snapshot.mock.results[0].value.remove).toHaveBeenCalled();
    }
    {
      const { rt, makeBackend } = make({ gpu: true });
      const gfx = await lose(rt, makeBackend, 0);
      rt.unmount();
      expect(gfx.snapshot.mock.results[0].value.remove).toHaveBeenCalled();
    }
  });
});
