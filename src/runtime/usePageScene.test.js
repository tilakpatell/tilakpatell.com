import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.resetModules();
  vi.doUnmock('../lib/handheld');
});

const load = async (handheld) => {
  vi.resetModules();
  vi.doMock('../lib/handheld', () => ({ handheld: () => handheld }));
  const pages = await import('./pageWorld');
  const mod = await import('./usePageScene');
  return { ...mod, pages };
};

// views as ./views.js has them: each keeps how often it was drawn
const fakeViews = () => {
  const made = [];
  return {
    made,
    add(el, { ratio }) {
      const v = { el, ratio, size: { w: 0, h: 0 }, draws: 0, resize: (w, h) => (v.size = { w, h }), setRatio: (r) => (v.ratio = r), draw: () => (v.draws += 1), dispose() {} };
      made.push(v);
      return v;
    },
    enter() {},
    frame() {},
    flush() {},
    resize() {},
    dispose() {},
  };
};
const fakeRenderer = () => ({ drawn: 0, autoClear: true, render() {}, getRenderTarget: () => null, setClearColor() {} });

describe('usePageScene: where page scenes draw', () => {
  it('draws them on the pages’ world, not on a handheld', async () => {
    expect((await load(false)).onRuntimeHere()).toBe(true);
    expect((await load(true)).onRuntimeHere()).toBe(false);
  });

  it('wants the world while a scene is open, and lets go when it goes', async () => {
    const { worldDrive, pages } = await load(false);
    const link = worldDrive.open({ frame: () => false, canvas: {} });
    expect(pages.wanted()).toBe(1);
    pages.refuse('test');
    await expect(link.ctx).rejects.toThrow('test');
    link.dispose();
    expect(pages.wanted()).toBe(0);
  });

  it('draws a frame on a tick, a kick inside it folded in, and the view drawn after', async () => {
    const { worldDrive, pages } = await load(false);
    const views = fakeViews();
    vi.doMock('./views', () => ({ createViews: () => views }));
    const canvas = { id: 'c' };
    let kickInside = false;
    let gl = null;
    const link = worldDrive.open({
      frame: () => {
        gl.renderer.render('scene', 'camera');
        if (kickInside) link.kick();
        return false;
      },
      canvas,
    });
    // (the world comes up after the scene asked for it)
    const rt = { gfx: { renderer: fakeRenderer() }, invalidate: vi.fn() };
    const world = await pages.default.create(rt);
    const ctx = await link.ctx;
    gl = ctx.createRenderer(canvas, { ratio: 1 });
    link.kick();
    expect(rt.invalidate).toHaveBeenCalled();
    expect(world.wants()).toBe(true);
    // a frame that asks for no more, drawn into its view after
    world.step(0, null, 1000);
    link.after();
    expect(views.made[0].draws).toBe(1);
    expect(world.wants()).toBe(false);
    // a kick from inside the frame keeps the tick on
    kickInside = true;
    link.kick();
    world.step(0, null, 1016);
    expect(world.wants()).toBe(true);
    link.dispose();
    expect(world.wants()).toBe(false);
    expect(pages.wanted()).toBe(0);
    vi.doUnmock('./views');
  });

  it('sizes the scene again when its view’s ratio has moved, as it last asked', async () => {
    const { worldDrive, pages } = await load(false);
    const views = fakeViews();
    vi.doMock('./views', () => ({ createViews: () => views }));
    const link = worldDrive.open({ frame: () => false, canvas: {} });
    const v = { resize: vi.fn() };
    // (no renderer yet: nothing to size)
    link.before(v);
    expect(v.resize).not.toHaveBeenCalled();
    await pages.default.create({ gfx: { renderer: fakeRenderer() }, invalidate() {} });
    const gl = (await link.ctx).createRenderer({}, { ratio: 1 });
    gl.setSize(320.5, 200);
    link.before(v);
    expect(v.resize).not.toHaveBeenCalled();
    views.made[0].ratio = 0.5;
    link.before(v);
    expect(v.resize).toHaveBeenCalledWith(320.5, 200);
    link.dispose();
    vi.doUnmock('./views');
  });
});
