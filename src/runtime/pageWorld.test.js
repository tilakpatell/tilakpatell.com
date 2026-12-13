import { afterEach, describe, expect, it, vi } from 'vitest';
import pageWorld, { askAgain, makeWorld, onWanted, refuse, reset, viewRenderer, want, wanted, whenUp } from './pageWorld';

// A renderer that records what it's asked to draw, with the state views.js
// reads and three's setRenderTarget.
const fakeRenderer = () => {
  const r = {
    drawn: [],
    target: null,
    autoClear: true,
    outputColorSpace: '',
    toneMapping: 0,
    toneMappingExposure: 1,
    clear: null,
    sized: [],
    render(scene, camera) {
      r.drawn.push({ scene, camera, target: r.target, autoClear: r.autoClear });
    },
    getRenderTarget: () => r.target,
    setRenderTarget(t) {
      r.target = t;
    },
    setClearColor(c, a) {
      r.clear = [c, a];
    },
    setSize: (w, h) => r.sized.push([w, h]),
    setPixelRatio: () => r.sized.push('ratio'),
  };
  return r;
};

// views as ./views.js has them, keeping what each view was asked
const fakeViews = () => {
  const made = [];
  const entered = [];
  return {
    made,
    entered,
    frames: 0,
    flushes: 0,
    add(el, { ratio, opaque }) {
      const v = {
        el,
        ratio,
        opaque,
        size: { w: 0, h: 0 },
        draws: [],
        gone: false,
        resize(w, h) {
          v.size = { w, h };
        },
        setRatio(r) {
          v.ratio = r;
        },
        draw(fn) {
          v.draws.push(fn);
          fn();
        },
        dispose() {
          v.gone = true;
        },
      };
      made.push(v);
      return v;
    },
    enter(el) {
      entered.push(el);
    },
    frame() {
      this.frames += 1;
    },
    flush() {
      this.flushes += 1;
    },
    resize() {},
    dispose() {},
  };
};

const fakeRt = () => {
  const gfx = { renderer: fakeRenderer(), lost: false };
  return { gfx, invalidate: vi.fn() };
};

const world = () => {
  const rt = fakeRt();
  const views = fakeViews();
  return { rt, views, w: makeWorld(rt, { createViews: () => views, doc: null }) };
};

afterEach(() => reset());

describe('the pages’ world: who waits for it and who wants it', () => {
  it('hands the world to every scene waiting once it’s up, and at once after', async () => {
    const early = whenUp();
    const rt = fakeRt();
    vi.doMock('./views', () => ({ createViews: () => fakeViews() }));
    const made = await pageWorld.create(rt);
    await expect(early).resolves.toBe(made);
    await expect(whenUp()).resolves.toBe(made);
    vi.doUnmock('./views');
  });

  it('refuses the scenes waiting when it won’t come, until it’s asked again', async () => {
    const early = whenUp();
    refuse('failed');
    await expect(early).rejects.toThrow('failed');
    await expect(whenUp()).rejects.toThrow('failed');
    askAgain();
    let settled = false;
    whenUp().then(
      () => (settled = true),
      () => (settled = true),
    );
    await Promise.resolve();
    expect(settled).toBe(false);
  });

  it('counts the scenes that want it, each letting go once', () => {
    const heard = [];
    const off = onWanted((n) => heard.push(n));
    const a = want();
    const b = want();
    expect(wanted()).toBe(2);
    a();
    a();
    b();
    expect(wanted()).toBe(0);
    expect(heard).toEqual([1, 2, 1, 0]);
    off();
    want();
    expect(heard).toHaveLength(4);
  });
});

describe('the pages’ world: its ticks', () => {
  it('runs each tick that’s on, in its view, until it says it’s done', () => {
    const { w, views } = world();
    const el = { id: 'a' };
    const seen = [];
    let frames = 2;
    const t = w.tick((ms, now) => {
      seen.push([ms, now]);
      frames -= 1;
      return frames > 0;
    }, { el });
    expect(w.wants()).toBe(false);
    t.start();
    expect(w.wants()).toBe(true);
    w.step(0, null, 1000);
    w.step(0, null, 1020);
    w.step(0, null, 1040);
    expect(seen).toEqual([
      [16, 1000],
      [20, 1020],
    ]);
    expect(views.entered).toEqual([el, el]);
    expect(t.on).toBe(false);
    expect(w.wants()).toBe(false);
  });

  it('keeps a long gap to 50 ms, and one scene’s failure to itself', () => {
    const { w } = world();
    const seen = [];
    const bad = w.tick(() => {
      throw new Error('boom');
    });
    const good = w.tick((ms) => {
      seen.push(ms);
      return true;
    });
    bad.start();
    good.start();
    w.step(0, null, 100);
    w.step(0, null, 600);
    expect(seen).toEqual([16, 50]);
    expect(bad.on).toBe(false);
    expect(good.on).toBe(true);
  });

  it('asks the runtime for a frame when a tick starts, and none once disposed', () => {
    const { w, rt } = world();
    const t = w.tick(() => true);
    t.start();
    expect(rt.invalidate).toHaveBeenCalledTimes(1);
    w.dispose();
    t.start();
    expect(rt.invalidate).toHaveBeenCalledTimes(1);
  });
});

describe('a scene’s renderer, a view of the world’s', () => {
  it('keeps what the scene draws to the screen and draws it into its view, its autoClear as it was', () => {
    const { w, views, rt } = world();
    const gl = viewRenderer(w, { id: 'canvas' }, { alpha: true, ratio: 1.75 });
    const real = rt.gfx.renderer;
    const view = views.made[0];
    expect(view.opaque).toBe(false);
    expect(real.clear).toEqual([0, 0]);
    gl.renderer.autoClear = false;
    gl.renderer.render('scene', 'camera');
    expect(real.drawn).toHaveLength(0);
    real.autoClear = true;
    expect(gl.draw()).toBe(true);
    expect(real.drawn).toEqual([{ scene: 'scene', camera: 'camera', target: null, autoClear: false }]);
    expect(real.autoClear).toBe(true);
    expect(view.draws).toHaveLength(1);
    // (nothing drawn this frame: nothing to draw into the view)
    expect(gl.draw()).toBe(false);
  });

  it('keeps each view’s tone its own: a scene that sets its own sets it for itself', () => {
    const { w, rt } = world();
    const real = rt.gfx.renderer;
    const tones = [];
    const draw = real.render;
    real.render = (scene, camera) => {
      tones.push([scene, real.toneMapping, real.toneMappingExposure]);
      draw(scene, camera);
    };
    const plain = viewRenderer(w, {}, {});
    const neutral = viewRenderer(w, {}, {});
    // (the cartridges set theirs on the renderer they were given)
    neutral.renderer.toneMapping = 7;
    neutral.renderer.toneMappingExposure = 1.2;
    expect(neutral.renderer.toneMapping).toBe(7);
    expect(plain.renderer.toneMapping).toBe(0);
    neutral.renderer.render('cards', 'camera');
    plain.renderer.render('plane', 'camera');
    neutral.draw();
    plain.draw();
    // (and into a target, as a bake draws)
    real.target = 'buffer';
    plain.renderer.render('bake', 'camera');
    expect(tones).toEqual([
      ['cards', 7, 1.2],
      ['plane', 0, 1],
      ['bake', 0, 1],
    ]);
  });

  it('draws into a render target at once', () => {
    const { w, rt } = world();
    const gl = viewRenderer(w, {}, {});
    rt.gfx.renderer.target = 'buffer';
    gl.renderer.render('scene', 'camera');
    expect(rt.gfx.renderer.drawn).toEqual([{ scene: 'scene', camera: 'camera', target: 'buffer', autoClear: true }]);
  });

  it('reads the view’s size and ratio, and never sizes the world’s canvas', () => {
    const { w, views, rt } = world();
    const gl = viewRenderer(w, {}, { ratio: 1 });
    const view = views.made[0];
    gl.setSize(300.4, 150);
    expect(view.size).toEqual({ w: 300, h: 150 });
    expect(gl.asked).toEqual({ w: 300.4, h: 150 });
    expect(gl.drawnAt).toBe(view.ratio);
    gl.renderer.setSize(10, 10);
    gl.renderer.setPixelRatio(3);
    expect(rt.gfx.renderer.sized).toEqual([]);
    expect(gl.renderer.getPixelRatio()).toBe(view.ratio);
    const into = { set: (a, b) => [a, b] };
    expect(gl.renderer.getSize(into)).toEqual([300, 150]);
    view.ratio = 0.5;
    expect(gl.ratio).toBe(0.5);
    expect(gl.drawnAt).not.toBe(gl.ratio);
  });

  it('steps its sharpness down with the world’s level, and says it’s slow past the last step', () => {
    const { w, views } = world();
    const onSlow = vi.fn();
    viewRenderer(w, {}, { ratio: 1, onSlow });
    const view = views.made[0];
    const full = view.ratio;
    w.lowerQuality(1);
    expect(view.ratio).toBeCloseTo(full * 0.75);
    expect(onSlow).not.toHaveBeenCalled();
    w.lowerQuality(2);
    expect(onSlow).toHaveBeenCalledTimes(1);
  });

  it('tells the scene it’s lost when the world’s context goes, and lets its view go', () => {
    const { w, views, rt } = world();
    const onLost = vi.fn();
    const gl = viewRenderer(w, {}, { onLost });
    rt.gfx.lost = true;
    w.dispose();
    expect(onLost).toHaveBeenCalledTimes(1);
    expect(gl.lost).toBe(true);
    gl.dispose();
    expect(views.made[0].gone).toBe(true);
  });
});
