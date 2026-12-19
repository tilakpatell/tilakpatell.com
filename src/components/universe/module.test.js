import { describe, expect, it, vi } from 'vitest';
import { WORLD_MB } from '../worlds/worlds';
import universe from './module';

// the scene, stood in for: what fromScene hands it, and what it hands back
const made = [];
const create = vi.fn((canvas, ctx) => {
  const s = { ctx, render: vi.fn(() => true), resize: vi.fn(), update: vi.fn(), dispose: vi.fn(), lowerQuality: vi.fn(), dive: vi.fn(() => 1600) };
  made.push(s);
  return s;
});
vi.mock('./scene', () => ({ create: (...a) => create(...a) }));

const fakeRt = () => {
  const emitted = [];
  return { emitted, gfx: { canvas: { c: 1 }, renderer: {} }, host: {}, events: { emit: (type, data) => emitted.push({ type, ...data }) }, invalidate: vi.fn(), lost: vi.fn() };
};

describe('the universe map as a world module', () => {
  it('a glsl module, as heavy as the worlds list says, with a 4K target at Ultra, softened through its own post and calibrated by itself', () => {
    expect(universe).toMatchObject({ id: 'universe', shading: 'glsl', mb: WORLD_MB['/universe'], ultra4k: true, sharpness: 'own', canvas: 'screen', calibrate: false });
  });

  it("makes its scene on the runtime's canvas, with the runtime to hand and the page's props", async () => {
    const rt = fakeRt();
    const w = await universe.create(rt, { selected: 'marvel', reduced: true });
    const s = made.at(-1);
    expect(create).toHaveBeenCalledWith(rt.gfx.canvas, expect.objectContaining({ rt, selected: 'marvel', reduced: true, el: rt.host }));
    expect(w.scene).toBe(s);
    expect(w.scene.dive('marvel')).toBe(1600);
    w.draw({ dt: 0.016, now: 16 });
    expect(s.render).toHaveBeenCalledWith(16, 16);
    w.lowerQuality(2);
    expect(s.lowerQuality).toHaveBeenCalledWith(2);
    w.dispose();
    expect(s.dispose).toHaveBeenCalled();
  });

  it("keeps what it says quiet till its page listens (the scene's onEvent is the runtime's)", async () => {
    const rt = fakeRt();
    const w = await universe.create(rt, {});
    made.at(-1).ctx.onEvent({ type: 'launch' });
    expect(rt.emitted).toEqual([]);
    w.attached();
    expect(rt.emitted).toEqual([{ type: 'launch' }]);
  });

  // (every step costs it a pass or a shadow's sharpness: a second's hitch never steps it, a step settles before
  // another, and a climb back waits twelve seconds of clean frames: lib/three/pace.test.js's settled pace)
  it('paces itself slowly: four slow runs to step, two and a half seconds between, twelve to climb', () => {
    expect(universe.pace).toEqual({ target: 1000 / 60, strikes: 4, climb: true, settle: 2500, wait: 12000 });
  });

  it('says where its flight was, for a lost context made good again (runtime.js’s lost())', async () => {
    const w = await universe.create(fakeRt(), {});
    expect(w.snapshotState()).toBe(null);
    made.at(-1).snapshotState = () => ({ kind: 'xwing', x: 1, y: 2, z: 3, heading: 0 });
    expect(w.snapshotState()).toEqual({ kind: 'xwing', x: 1, y: 2, z: 3, heading: 0 });
  });
});
