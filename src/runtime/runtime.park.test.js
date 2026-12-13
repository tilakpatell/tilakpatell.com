import { describe, expect, it, vi } from 'vitest';
import { createRuntime } from './runtime';

// A world parked under a page that does not show it (./park.js): kept whole,
// still, out of the page; adopted again by the page that shows it.
const fakeBackend = () => ({ backend: 'webgl', renderer: { r: true }, canvas: { remove: vi.fn(), parentNode: null }, size: { w: 1, h: 1 }, ratio: 2, setSize: vi.fn(), setRatio: vi.fn(), snapshot: vi.fn(() => ({ set: vi.fn(), remove: vi.fn() })), dispose: vi.fn() });
const fakeHost = () => ({ prepend: vi.fn(), getBoundingClientRect: () => ({ width: 640, height: 360 }), appendChild: vi.fn() });
const fakeWorld = (extra = {}) => ({ resize: vi.fn(), draw: vi.fn(), dispose: vi.fn(), wants: () => true, ...extra });

function make(overrides = {}) {
  let fn = null;
  let can = () => true;
  const ctl = { kick: vi.fn(), stop: vi.fn() };
  const loop = { create: (step, opts) => ((fn = step), (can = opts.can), ctl), tick: (now) => (can() ? fn(now) : 'held'), ctl };
  const input = { attach: vi.fn(), detach: vi.fn(), unbind: vi.fn(), sample: vi.fn(() => ({ keys: new Set() })) };
  const audio = { fadeOut: vi.fn() };
  const assets = { owner: vi.fn(), drop: vi.fn() };
  const onPark = vi.fn();
  const rt = createRuntime({ makeBackend: vi.fn(() => fakeBackend()), loop: loop.create, input, quality: { frame: vi.fn(() => null), ratio: 2, budget: { ratio: 2 }, level: 0 }, audio, assets, gpu: false, onPark, ...overrides });
  return { rt, loop, input, audio, assets, onPark };
}
const drawing = async (world = fakeWorld(), mod = { id: 'universe', park: true, create: () => world }) => {
  const made = make();
  await made.rt.mount(mod, {}, fakeHost());
  made.loop.tick(16);
  expect(made.rt.status).toBe('on');
  return { ...made, world, mod };
};

describe('rt.park', () => {
  it('keeps the world whole and still: nothing disposed, no frame drawn, its page let go', async () => {
    const world = fakeWorld({ park: vi.fn(), setVisible: vi.fn() });
    const { rt, loop, input, audio, assets, onPark } = await drawing(world);
    expect(rt.park()).toBe(true);
    expect(rt.parked).toBe(true);
    expect(rt.current.world).toBe(world);
    expect(rt.status).toBe('on'); // (the page that adopts it shows no loading page)
    expect(world.dispose).not.toHaveBeenCalled();
    expect(audio.fadeOut).not.toHaveBeenCalled(); // (its sounds are wired to the bus: stopped by the world, not cut off)
    expect(assets.drop).not.toHaveBeenCalled();
    expect(world.park).toHaveBeenCalledWith(true);
    expect(world.setVisible).toHaveBeenLastCalledWith(false);
    expect(input.detach).toHaveBeenCalled();
    expect(loop.ctl.stop).toHaveBeenCalled();
    expect(rt.gfx.canvas.remove).toHaveBeenCalled();
    expect(rt.host).toBe(null);
    expect(rt.current.host).toBe(null);
    expect(onPark).toHaveBeenLastCalledWith(true);
    // asked for a frame all the same (a resize, a wake as the tab comes back): none is drawn
    world.draw.mockClear();
    rt.invalidate();
    rt.resize(800, 600);
    expect(loop.tick(32)).toBe('held');
    expect(world.draw).not.toHaveBeenCalled();
  });

  it('a world not yet drawing is let go instead', async () => {
    const world = fakeWorld();
    const { rt } = make();
    await rt.mount({ id: 'universe', park: true, create: () => world }, {}, fakeHost());
    expect(rt.status).toBe('ready');
    expect(rt.park()).toBe(false);
    expect(world.dispose).toHaveBeenCalled();
    expect(rt.current).toBe(null);
    expect(rt.parked).toBe(false);
  });

  it('adopt shows it again in the new page’s box, on its next frame, with no leap in time', async () => {
    const world = fakeWorld({ park: vi.fn(), setVisible: vi.fn() });
    const { rt, loop, input, mod, onPark } = await drawing(world);
    rt.park();
    const host = fakeHost();
    input.attach.mockClear();
    loop.ctl.kick.mockClear();
    expect(rt.adopt(mod, host)).toBe(true);
    expect(rt.parked).toBe(false);
    expect(host.prepend).toHaveBeenCalledWith(rt.gfx.canvas);
    expect(input.attach).toHaveBeenCalled();
    expect(world.park).toHaveBeenLastCalledWith(false);
    expect(world.setVisible).toHaveBeenLastCalledWith(true);
    expect(loop.ctl.kick).toHaveBeenCalled();
    expect(onPark).toHaveBeenLastCalledWith(false);
    world.draw.mockClear();
    loop.tick(600_000); // (ten minutes on)
    expect(world.draw).toHaveBeenCalledTimes(1);
    expect(world.draw.mock.calls[0][0].dt).toBe(0.016);
    expect(rt.gfx.setSize).toHaveBeenLastCalledWith(640, 360); // (the new box's size, taken at that frame)
    expect(rt.status).toBe('on');
  });

  it('another world’s mount takes the renderer: the parked one is disposed', async () => {
    const world = fakeWorld();
    const { rt, onPark } = await drawing(world);
    rt.park();
    await rt.mount({ id: 'earth', create: () => fakeWorld() }, {}, fakeHost());
    expect(world.dispose).toHaveBeenCalled();
    expect(rt.parked).toBe(false);
    expect(rt.current.module.id).toBe('earth');
    expect(onPark).toHaveBeenLastCalledWith(false);
  });

  it('letGoParked lets a parked world go, and only a parked one', async () => {
    const world = fakeWorld();
    const { rt, mod } = await drawing(world);
    expect(rt.letGoParked('unseen')).toBe(false);
    expect(world.dispose).not.toHaveBeenCalled();
    rt.park();
    expect(rt.letGoParked('unseen')).toBe(true);
    expect(world.dispose).toHaveBeenCalled();
    expect(rt.current).toBe(null);
    expect(rt.status).toBe('idle');
    expect(rt.parked).toBe(false);
    expect(rt.adopt(mod, fakeHost())).toBe(false);
  });

  it('a reload asked of a parked world (a quality level it cannot retune) lets it go: there is no page to make it in', async () => {
    const world = fakeWorld();
    const { rt } = await drawing(world);
    rt.park();
    expect(await rt.reload()).toBe(false);
    expect(world.dispose).toHaveBeenCalled();
    expect(rt.current).toBe(null);
    expect(rt.status).toBe('idle');
  });

  it('a context lost while parked lets it go', async () => {
    const world = fakeWorld();
    const { rt } = await drawing(world);
    rt.park();
    rt.lost();
    expect(world.dispose).toHaveBeenCalled();
    expect(rt.parked).toBe(false);
    expect(rt.status).toBe('lost');
  });
});
