import { describe, expect, it, vi } from 'vitest';
import { validateModule, validateWorld } from '../../../runtime/module';
import { WORLD_MB } from '../../worlds/worlds';
import { budget, device } from '../../../lib/device';

// the drawing, stood in for (its face as scene.js's createGame returns it)
const api = { setArea: vi.fn(() => Promise.resolve()), precompile: vi.fn(() => Promise.resolve()), resize: vi.fn(), lowerQuality: vi.fn(), dispose: vi.fn() };
const createGame = vi.fn(async () => api);
vi.mock('./scene', () => ({ createGame }));

const { default: cybertron } = await import('./module');

// a runtime as far as the world reads it
const fakeRt = ({ rect = { width: 800, height: 450 } } = {}) => ({
  gfx: { renderer: {}, lost: false, size: { w: 1, h: 1 }, setSize(w, h) { this.size = { w: Math.round(w), h: Math.round(h) }; } },
  host: { getBoundingClientRect: () => rect },
});

describe('Cybertron’s world as a module', () => {
  it('is a classic module with the route’s download, at the tier’s ratio, its canvas kept, never calibrated', () => {
    const mod = validateModule(cybertron);
    expect(mod).toMatchObject({ id: 'cybertron', shading: 'glsl', mb: WORLD_MB['/cybertron'], antialias: false, sharpness: 'own', canvas: 'screen', calibrate: false });
    expect(mod.label).toMatch(/Cybertron/);
    expect(mod.ratio).toBe(budget(device().tier).ratio);
  });

  it('draws on the runtime’s renderer and runs the page’s frame from its draw, only while it’s set', async () => {
    const rt = fakeRt();
    const frame = { current: null };
    const world = validateWorld(await cybertron.create(rt, { frame }));
    expect(createGame).toHaveBeenCalledWith(rt.gfx, { tier: device().tier });
    expect(world.api).toBe(api);
    expect(world.wants()).toBe(false);
    world.draw({ dt: 0.016, now: 10 });
    const tick = vi.fn();
    frame.current = tick;
    expect(world.wants()).toBe(true);
    world.draw({ dt: 0.016, now: 1234 });
    expect(tick).toHaveBeenCalledWith(1234);
    // (a page that adopted it hands it its own)
    const next = { current: vi.fn() };
    world.update({ frame: next });
    world.draw({ dt: 0.016, now: 1250 });
    expect(next.current).toHaveBeenCalledWith(1250);
    expect(tick).toHaveBeenCalledTimes(1);
  });

  it('is set up by its page in its prepare, the canvas at the box’s size first', async () => {
    const rt = fakeRt({ rect: { width: 1280.4, height: 799.6 } });
    const order = [];
    api.resize.mockImplementation(() => order.push('resize'));
    const setup = { current: vi.fn(async (a) => order.push(a === api ? 'setup' : 'wrong')) };
    const world = await cybertron.create(rt, { setup });
    await world.prepare(() => {}, { alive: () => true });
    expect(rt.gfx.size).toEqual({ w: 1280, h: 800 });
    expect(api.resize).toHaveBeenCalledWith(1280, 800);
    expect(order).toEqual(['resize', 'setup']);
  });

  it('hands the governor’s level to the scene, and lets the scene go with it', async () => {
    const world = await cybertron.create(fakeRt(), {});
    world.lowerQuality(3);
    expect(api.lowerQuality).toHaveBeenCalledWith(3);
    world.resize(640, 360);
    expect(api.resize).toHaveBeenCalledWith(640, 360);
    world.dispose();
    expect(api.dispose).toHaveBeenCalled();
  });
});
