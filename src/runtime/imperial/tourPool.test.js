import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHECK_MS, IDLE_MS, createTourPool, disposePooledTour, pooledTourStats } from './tourPool';

// a page as far as the pool reads one: a clock and its timers, the display's frames, a document and
// a window to hear, and elements to put the stage in and take it out of
const clockOf = () => {
  let t = 1000, n = 0;
  const due = new Map();
  return {
    now: () => t,
    timers: { set: (fn, ms) => (due.set(++n, { fn, at: t + ms }), n), clear: (id) => due.delete(id) },
    advance(ms) {
      const end = t + ms;
      for (;;) {
        let next = null;
        for (const [id, d] of due) if (d.at <= end && (!next || d.at < next[1].at)) next = [id, d];
        if (!next) break;
        due.delete(next[0]);
        t = next[1].at;
        next[1].fn();
      }
      t = end;
    },
  };
};
const framesOf = () => {
  let n = 0, at = 0;
  const q = new Map();
  return {
    raf: (f) => (q.set(++n, f), n),
    caf: (id) => q.delete(id),
    get queued() {
      return q.size;
    },
    flush() {
      at += 16;
      const run = [...q.values()];
      q.clear();
      run.forEach((f) => f(at));
    },
  };
};
const elementOf = (rect) => {
  const el = {
    className: '',
    dataset: {},
    children: [],
    parentNode: null,
    append(child) {
      child.parentNode = el;
      el.children.push(child);
    },
    prepend(child) {
      child.remove?.();
      child.parentNode = el;
      el.children.unshift(child);
    },
    remove() {
      const p = el.parentNode;
      if (!p) return;
      p.children.splice(p.children.indexOf(el), 1);
      el.parentNode = null;
    },
    getBoundingClientRect: () => rect ?? { width: 0, height: 0 },
  };
  return el;
};
const viewOf = (ctx, room = 'bridge') => ({
  ctx,
  room,
  render: vi.fn(() => false),
  resize: vi.fn(),
  setVisible: vi.fn(),
  rebind: vi.fn(),
  sync: vi.fn(),
  change: vi.fn(),
  where() {
    return { room: this.room };
  },
  dispose: vi.fn(),
});

function harness(opts = {}) {
  const clock = clockOf();
  const frames = framesOf();
  const doc = Object.assign(new EventTarget(), { hidden: false, documentElement: { dataset: {} } });
  const win = new EventTarget();
  const canvases = [];
  const views = [];
  const create = vi.fn(async (canvas, ctx) => {
    const view = viewOf(ctx);
    views.push(view);
    return view;
  });
  const load = vi.fn(async () => ({ create }));
  const pool = createTourPool({
    timers: clock.timers,
    now: clock.now,
    raf: frames.raf,
    caf: frames.caf,
    doc,
    win,
    makeCanvas: () => {
      const c = Object.assign(new EventTarget(), { className: '' });
      canvases.push(c);
      return c;
    },
    makeStage: () => elementOf(),
    ...opts,
  });
  const open = (props = {}, more = {}) => {
    const host = elementOf({ width: 1280, height: 720 });
    const anchor = { isConnected: true };
    const status = [];
    const lease = pool.acquire({ load, host, props, onStatus: (s) => status.push(s), anchor, ...more });
    return { lease, host, anchor, status };
  };
  return { pool, clock, frames, doc, win, canvases, views, create, load, open };
}

describe('the tour kept for the visit', () => {
  it('is made the first time the lift opens, shown and drawn in its host', async () => {
    const h = harness();
    const props = { entry: { room: 'bridge' }, report: vi.fn() };
    const { lease, host, status } = h.open(props);
    expect(status).toEqual(['loading']);
    expect(h.pool.stats()).toMatchObject({ state: 'loading', made: 1 });
    const stage = host.children[0];
    expect(stage.dataset.gl).toBe('loading');
    expect(stage.children[0].className).toBe('scene-canvas');
    const view = await lease.ready;
    expect(view).toBe(h.views[0]);
    expect(lease.view).toBe(view);
    expect(view.rebind).toHaveBeenCalledWith(props);
    expect(view.resize).toHaveBeenCalledWith(1280, 720);
    expect(view.setVisible).toHaveBeenLastCalledWith(true);
    expect(view.sync).toHaveBeenCalledTimes(1);
    expect(status).toEqual(['loading', 'ready']);
    // (the tour's ctx: the stage it stands in, and its frames asked for through the pool's chain)
    expect(view.ctx.el).toBe(stage);
    expect(h.frames.queued).toBe(1);
    h.frames.flush();
    expect(view.render).toHaveBeenCalledTimes(1);
    expect(stage.dataset.gl).toBe('on');
    expect(status.at(-1)).toBe('on');
    expect(h.pool.stats()).toMatchObject({ state: 'active', frames: 1 });
  });

  it('parks when the lift shuts: no frame, deaf, out of the page', async () => {
    const h = harness();
    const { lease, host } = h.open({ report: vi.fn() });
    const view = await lease.ready;
    view.render.mockImplementation(() => true);
    h.frames.flush();
    expect(h.frames.queued).toBe(1);
    lease.release();
    expect(h.frames.queued).toBe(0);
    expect(view.setVisible).toHaveBeenLastCalledWith(false);
    const quiet = view.rebind.mock.calls.at(-1)[0];
    expect(typeof quiet.report).toBe('function');
    expect(host.children).toEqual([]);
    expect(lease.view).toBe(null);
    expect(h.pool.stats()).toMatchObject({ state: 'parked', parks: 1 });
    // (a room ahead asking for a frame while parked: none asked for, none drawn)
    view.ctx.invalidate();
    expect(h.frames.queued).toBe(0);
    const drawn = view.render.mock.calls.length;
    for (let i = 0; i < 10; i++) h.frames.flush();
    expect(view.render).toHaveBeenCalledTimes(drawn);
    // (a size from the lease let go: none)
    lease.resize(640, 360);
    expect(view.resize).not.toHaveBeenCalledWith(640, 360);
  });

  it('opens again warm: the same tour, rebound, sized, at the deck asked for, drawn at once', async () => {
    const h = harness();
    const first = h.open({ entry: { room: 'bridge' } });
    const view = await first.lease.ready;
    h.frames.flush();
    const stage = first.host.children[0];
    first.lease.release();
    const props = { entry: { room: 'hangar' }, report: vi.fn() };
    const again = h.open(props);
    // (taken again: shown in the same call, before any promise)
    expect(again.lease.view).toBe(view);
    // (the same stage, canvas and HUD in it, moved whole into the new host)
    expect(again.host.children).toEqual([stage]);
    expect(stage.dataset.gl).toBe('on');
    expect(view.rebind).toHaveBeenLastCalledWith(props);
    expect(view.setVisible).toHaveBeenLastCalledWith(true);
    expect(view.change).toHaveBeenCalledWith('hangar');
    expect(again.status).toEqual(['on']);
    expect(h.frames.queued).toBe(1);
    expect(await again.lease.ready).toBe(view);
    expect(h.create).toHaveBeenCalledTimes(1);
    expect(h.load).toHaveBeenCalledTimes(1);
    expect(h.pool.stats()).toMatchObject({ state: 'active', made: 1, reused: 1 });
    // (opened at the deck it stands at: told again where it stands, no walk)
    again.lease.release();
    const sync = view.sync.mock.calls.length;
    h.open({ entry: { room: 'bridge' } });
    expect(view.change).toHaveBeenCalledTimes(1);
    expect(view.sync).toHaveBeenCalledTimes(sync + 1);
  });

  it('hands the tour to the latest holder when one opening follows another before it is made', async () => {
    const h = harness();
    const first = h.open();
    first.lease.release();
    const second = h.open();
    expect(await first.lease.ready).toBe(null);
    const view = await second.lease.ready;
    expect(view).toBe(h.views[0]);
    expect(second.lease.view).toBe(view);
    expect(h.create).toHaveBeenCalledTimes(1);
  });

  it('is made deaf and still when it finishes making while parked', async () => {
    const h = harness();
    const { lease } = h.open();
    lease.release();
    await lease.ready;
    expect(h.views[0].setVisible).toHaveBeenCalledWith(false);
    expect(h.pool.stats().state).toBe('parked');
    expect(h.frames.queued).toBe(0);
  });
});

describe('the tour let go', () => {
  it('when parked IDLE_MS, looking every CHECK_MS meanwhile', async () => {
    const h = harness();
    const { lease } = h.open();
    const view = await lease.ready;
    lease.release();
    h.clock.advance(IDLE_MS - CHECK_MS);
    expect(view.dispose).not.toHaveBeenCalled();
    expect(h.pool.stats().state).toBe('parked');
    h.clock.advance(CHECK_MS);
    expect(view.dispose).toHaveBeenCalledTimes(1);
    expect(h.pool.stats()).toMatchObject({ state: 'none', disposed: 1, why: 'idle' });
    // (the next opening makes a fresh one)
    await h.open().lease.ready;
    expect(h.pool.stats()).toMatchObject({ made: 2, state: 'active' });
  });

  it('when the page that held the lift is gone', async () => {
    const h = harness();
    const { lease, anchor } = h.open();
    const view = await lease.ready;
    lease.release();
    anchor.isConnected = false;
    h.clock.advance(CHECK_MS);
    expect(view.dispose).toHaveBeenCalledTimes(1);
    expect(h.pool.stats().why).toBe('left');
  });

  it('never while held', async () => {
    const h = harness();
    const { lease } = h.open();
    const view = await lease.ready;
    h.clock.advance(IDLE_MS * 3);
    expect(view.dispose).not.toHaveBeenCalled();
    expect(h.pool.stats().state).toBe('active');
  });

  it('at once when the browser takes its context back, the holder told', async () => {
    const h = harness();
    const { lease, status, host } = h.open();
    const view = await lease.ready;
    h.canvases[0].dispatchEvent(new Event('webglcontextlost'));
    expect(view.dispose).toHaveBeenCalledTimes(1);
    expect(status.at(-1)).toBe('lost');
    expect(lease.view).toBe(null);
    expect(host.children).toEqual([]);
    expect(h.pool.stats()).toMatchObject({ state: 'none', why: 'lost' });
    // (deaf once let go: a second loss, a page hidden, tell no one)
    h.canvases[0].dispatchEvent(new Event('webglcontextlost'));
    h.win.dispatchEvent(new Event('pagehide'));
    expect(view.dispose).toHaveBeenCalledTimes(1);
    expect(h.pool.stats().disposed).toBe(1);
  });

  it('when its context is lost while parked, and when the page is put away', async () => {
    const h = harness();
    const a = h.open();
    const first = await a.lease.ready;
    a.lease.release();
    first.ctx.onLost();
    expect(first.dispose).toHaveBeenCalledTimes(1);
    expect(a.status).not.toContain('lost');
    const b = h.open();
    const second = await b.lease.ready;
    expect(second).not.toBe(first);
    h.win.dispatchEvent(new Event('pagehide'));
    expect(second.dispose).toHaveBeenCalledTimes(1);
    expect(b.status.at(-1)).toBe('idle');
    expect(h.pool.stats().why).toBe('pagehide');
  });

  it('when a frame fails, the holder told', async () => {
    const h = harness();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { lease, status } = h.open();
    const view = await lease.ready;
    view.render.mockImplementation(() => {
      throw new Error('boom');
    });
    h.frames.flush();
    expect(view.dispose).toHaveBeenCalledTimes(1);
    expect(status.at(-1)).toBe('failed');
    error.mockRestore();
  });

  it('when the visitor’s reduced motion has changed since it was made', async () => {
    const h = harness();
    const a = h.open();
    const first = await a.lease.ready;
    a.lease.release();
    const b = h.open({}, { reduced: true });
    await b.lease.ready;
    expect(first.dispose).toHaveBeenCalledTimes(1);
    expect(h.views[1].ctx.reduced).toBe(true);
    expect(h.pool.stats()).toMatchObject({ made: 2, reused: 0 });
  });

  it('when the page lets it go, and says so', async () => {
    const h = harness();
    const { lease, status } = h.open();
    const view = await lease.ready;
    h.pool.dispose();
    expect(view.dispose).toHaveBeenCalledTimes(1);
    expect(status.at(-1)).toBe('idle');
    expect(h.pool.stats()).toMatchObject({ state: 'none', why: 'disposed' });
  });
});

describe('the tour drawn only when it can be seen', () => {
  it('stops with the page hidden, and goes on when it comes back', async () => {
    const h = harness();
    const { lease } = h.open();
    const view = await lease.ready;
    view.render.mockImplementation(() => true);
    h.frames.flush();
    h.doc.hidden = true;
    h.doc.dispatchEvent(new Event('visibilitychange'));
    expect(h.frames.queued).toBe(0);
    h.doc.hidden = false;
    h.doc.dispatchEvent(new Event('visibilitychange'));
    expect(h.frames.queued).toBe(1);
  });

  it('asks for no frame under something covering the page, and goes on when it is uncovered', async () => {
    const h = harness();
    const { lease } = h.open();
    const view = await lease.ready;
    h.frames.flush();
    h.doc.documentElement.dataset.covered = '';
    view.ctx.invalidate();
    expect(h.frames.queued).toBe(0);
    delete h.doc.documentElement.dataset.covered;
    h.win.dispatchEvent(new Event('tp:uncover'));
    expect(h.frames.queued).toBe(1);
  });

  it('sizes the tour as its host is sized, while held', async () => {
    const h = harness();
    const { lease } = h.open();
    lease.resize(1920, 1080);
    const view = await lease.ready;
    // (a size given before it was made: the one it is shown at)
    expect(view.resize).toHaveBeenLastCalledWith(1920, 1080);
    lease.resize(2560, 1440);
    expect(view.resize).toHaveBeenLastCalledWith(2560, 1440);
  });
});

describe('the page’s one pool', () => {
  afterEach(() => disposePooledTour());
  it('says there is none before the lift is opened, and lets go of none', () => {
    expect(pooledTourStats()).toEqual({ state: 'none', made: 0, reused: 0, parks: 0, disposed: 0, frames: 0, why: null });
    expect(() => disposePooledTour('test')).not.toThrow();
  });
});
