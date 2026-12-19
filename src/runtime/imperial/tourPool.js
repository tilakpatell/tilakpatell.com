// The Star Destroyer tour the map's lift opens (components/universe/aboard/ShipLift.jsx), kept for
// the visit. The lift's dialog was a fresh tour each time it opened: a WebGL 2 context, its
// renderer, its scans and every room built again, three seconds and more at a time, and as long
// again to switch decks a second time. Now the one tour is made the first time, and the dialog
// shut parks it: its frame loop stopped (no frame, no timer of its rooms ahead), its window
// listeners deaf (the map's keys are the map's: tour.js's setVisible), its canvas out of the page.
// Opened again, the canvas goes back in, the Interior that holds it now is told everything (its
// callbacks rebound, its HUD told on the first frame) and it draws at once, at the deck asked
// for. Left parked IDLE_MS, or the page that held it gone, or the page put away (pagehide), it
// is let go; a context the browser takes back (webglcontextlost), parked or not, lets it go at
// once, and the next opening makes a fresh one.
//
// The tour module is the one useScene makes (./tour.js's create(canvas, ctx)); its frames are
// asked for through the one chain lib/three/loop makes, as useScene's own loop asks for them.
//
//   IDLE_MS, CHECK_MS
//   createTourPool({ idleMs, checkMs, timers: { set, clear }, raf?, caf?, doc?, win?, makeCanvas?, makeStage? }) → {
//     acquire({ load, host, props, reduced, onStatus, anchor }) → lease { view, ready: Promise<view | null>, resize(w, h), release() }
//       load: () → Promise<module with create>; host: the element the stage goes into; props: the
//       Interior's (report, onLeave, entry, aboard…); onStatus(status): 'loading' | 'ready' | 'on' |
//       'failed' | 'lost' | 'idle'; anchor: the page's element that holds the lift (default the host's
//       dialog's parent): gone, the parked tour is let go
//     dispose(why?), stats() → { state: 'none' | 'loading' | 'active' | 'parked', made, reused, parks, disposed, frames, why } }
//   acquirePooledTour(opts), disposePooledTour(), pooledTourStats(): the page's one pool

import { createLoop } from '../../lib/three/loop';

export const IDLE_MS = 5 * 60 * 1000;
// (how often a parked tour looks whether the page that held it is still there)
export const CHECK_MS = 15 * 1000;
const FRAME_MAX_MS = 50;
// (a parked tour's callbacks: the Interior that held it is gone)
const QUIET = Object.freeze({ report: () => {}, onLeave: () => {}, onMenu: undefined, onForce: () => {}, onFighterHit: () => {}, onPower: undefined });

export function createTourPool({
  idleMs = IDLE_MS,
  checkMs = CHECK_MS,
  timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) },
  raf,
  caf,
  doc = globalThis.document,
  win = globalThis.window,
  makeCanvas = () => doc.createElement('canvas'),
  makeStage = () => doc.createElement('div'),
  now = () => Date.now(),
} = {}) {
  let entry = null;
  const count = { made: 0, reused: 0, parks: 0, disposed: 0, frames: 0, why: null };
  const hidden = () => Boolean(doc?.hidden);
  // (something full screen over the page, or a tour's card: as useScene, nothing drawn under it)
  const covered = () => {
    const set = doc?.documentElement?.dataset;
    return Boolean(set && ('covered' in set || 'tourStill' in set));
  };
  const canDraw = (e) => Boolean(e.view && e.holder && !e.dead && !hidden() && !covered());

  function frame(e, at) {
    if (!canDraw(e)) return false;
    const ms = e.last ? Math.min(FRAME_MAX_MS, at - e.last) : 16;
    e.last = at;
    let more = false;
    try {
      more = e.view.render(ms, at);
    } catch (err) {
      if (import.meta.env?.DEV) console.error('[imperial-tour] 3D frame failed', err);
      evict(e, 'failed');
      return false;
    }
    count.frames += 1;
    if (!e.shown) {
      e.shown = true;
      e.stage.dataset.gl = 'on';
      e.onStatus('on');
    }
    if (!more) e.last = 0;
    return more;
  }

  function make(load, props, reduced) {
    const stage = makeStage();
    // (the box the canvas and the crew's HUD stand in, moved whole from one opening's Interior to the next)
    stage.className = 'absolute inset-0';
    stage.dataset.gl = 'loading';
    const canvas = makeCanvas();
    // (the page's scene canvas: faded in as its stage says 'on', index.css)
    canvas.className = 'scene-canvas';
    stage.append(canvas);
    const e = { stage, canvas, reduced, view: null, holder: null, props, onStatus: () => {}, dead: false, shown: false, last: 0, idle: null, parkedAt: 0, anchor: null, size: null };
    e.loop = createLoop((at) => frame(e, at), { can: () => canDraw(e), ...(raf ? { raf } : {}), ...(caf ? { caf } : {}) });
    e.onLost = () => evict(e, 'lost');
    e.onHide = () => evict(e, 'pagehide');
    e.onVisibility = () => (hidden() ? e.loop.stop() : e.loop.kick());
    e.onUncover = () => e.loop.kick();
    canvas.addEventListener?.('webglcontextlost', e.onLost);
    win?.addEventListener?.('pagehide', e.onHide);
    doc?.addEventListener?.('visibilitychange', e.onVisibility);
    win?.addEventListener?.('tp:uncover', e.onUncover);
    count.made += 1;
    e.ready = Promise.resolve()
      .then(load)
      .then(async (mod) => {
        if (e.dead) return null;
        const view = await mod.create(canvas, {
          ...props,
          el: stage,
          reduced,
          invalidate: () => e.loop.kick(),
          onLost: e.onLost,
          onSlow: () => e.view?.lowerQuality?.(),
        });
        if (e.dead) {
          view?.dispose?.();
          return null;
        }
        e.view = view;
        // (made while parked: deaf and still till it is taken)
        if (!e.holder) view.setVisible?.(false);
        return view;
      })
      .catch((err) => {
        if (!e.dead && import.meta.env?.DEV) console.error('[imperial-tour] 3D failed', err);
        evict(e, 'failed');
        return null;
      });
    return e;
  }

  // the tour shown to the lease that holds it: rebound, sized, heard, at the deck asked for (or, at it
  // already or still making its first, told again where it stands)
  function show(e, lease) {
    if (lease.shownWith === e || e.holder !== lease || !e.view) return;
    lease.shownWith = e;
    const view = e.view;
    lease.view = view;
    view.rebind?.(e.props);
    const r = e.size ?? (() => {
      const rect = e.stage.parentNode?.getBoundingClientRect?.();
      return rect?.width && rect?.height ? [rect.width, rect.height] : null;
    })();
    if (r) view.resize(r[0], r[1]);
    view.setVisible?.(true);
    const want = e.props?.entry?.room;
    const at = view.where?.()?.room;
    if (want && at && at !== want) view.change?.(want);
    else view.sync?.();
    e.onStatus(e.shown ? 'on' : 'ready');
    e.loop.kick();
  }

  function clearIdle(e) {
    if (e.idle !== null) timers.clear(e.idle);
    e.idle = null;
  }
  function watchIdle(e) {
    clearIdle(e);
    e.idle = timers.set(() => {
      e.idle = null;
      if (e.dead || e.holder) return;
      if (e.anchor && e.anchor.isConnected === false) return evict(e, 'left');
      if (now() - e.parkedAt >= idleMs) return evict(e, 'idle');
      watchIdle(e);
    }, Math.max(1, Math.min(checkMs, idleMs - (now() - e.parkedAt))));
  }

  function park(e) {
    const lease = e.holder;
    e.holder = null;
    if (lease) lease.view = null;
    e.loop.stop();
    e.last = 0;
    e.view?.setVisible?.(false);
    e.view?.rebind?.(QUIET);
    e.onStatus = () => {};
    e.stage.remove();
    e.parkedAt = now();
    count.parks += 1;
    watchIdle(e);
  }

  function evict(e, why) {
    if (!e || e.dead) return;
    e.dead = true;
    if (entry === e) entry = null;
    clearIdle(e);
    e.loop.stop();
    e.canvas.removeEventListener?.('webglcontextlost', e.onLost);
    win?.removeEventListener?.('pagehide', e.onHide);
    doc?.removeEventListener?.('visibilitychange', e.onVisibility);
    win?.removeEventListener?.('tp:uncover', e.onUncover);
    const lease = e.holder;
    const tell = e.onStatus;
    e.holder = null;
    if (lease) lease.view = null;
    try {
      e.view?.dispose();
    } catch (err) {
      if (import.meta.env?.DEV) console.warn('[imperial-tour] dispose failed', err);
    }
    e.view = null;
    e.stage.remove();
    count.disposed += 1;
    count.why = why;
    if (lease) tell(why === 'lost' || why === 'failed' ? why : 'idle');
  }

  function acquire({ load, host, props = {}, reduced = false, onStatus = () => {}, anchor } = {}) {
    if (entry && entry.reduced !== reduced) evict(entry, 'stale');
    const warm = Boolean(entry?.view);
    const e = entry ?? (entry = make(load, props, reduced));
    if (warm) count.reused += 1;
    // (one holder at a time: one still holding it lets it go first)
    if (e.holder) park(e);
    clearIdle(e);
    e.props = props;
    e.onStatus = onStatus;
    e.anchor = anchor !== undefined ? anchor : host?.closest?.('dialog')?.parentElement ?? null;
    const lease = {
      view: null,
      shownWith: null,
      ready: null,
      resize(w, h) {
        if (e.holder !== lease) return;
        e.size = [w, h];
        if (!e.view) return;
        e.view.resize(w, h);
        e.loop.kick();
      },
      release() {
        if (e.holder === lease && !e.dead) park(e);
      },
    };
    e.holder = lease;
    host?.prepend?.(e.stage);
    if (warm) {
      // (taken again: drawn at once, the same frame's state told)
      show(e, lease);
    } else onStatus('loading');
    lease.ready = e.ready.then((view) => {
      if (!view || e.holder !== lease) return null;
      show(e, lease);
      return view;
    });
    return lease;
  }

  return {
    acquire,
    dispose(why = 'disposed') {
      if (entry) evict(entry, why);
    },
    stats() {
      const state = !entry ? 'none' : !entry.view ? 'loading' : entry.holder ? 'active' : 'parked';
      return { state, ...count };
    },
  };
}

let pool = null;
const thePool = () => (pool ??= createTourPool());
export const acquirePooledTour = (opts) => thePool().acquire(opts);
export function disposePooledTour(why) {
  pool?.dispose(why);
}
export function pooledTourStats() {
  return pool ? pool.stats() : { state: 'none', made: 0, reused: 0, parks: 0, disposed: 0, frames: 0, why: null };
}
