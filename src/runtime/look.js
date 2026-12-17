// The look: how a pointer turns a world's camera. A world hands it the
// canvas and three callbacks and gets back one controller for a mouse, a
// trackpad and a phone alike:
//
//   createLook({ host, win, onTurn(dx, dy), onButton(which, down), onLock(on),
//                onLost() (the pointer lost unasked: the browser's Esc, below),
//                sensitivity, drag, mode, active }) → { attach, detach,
//                request, release, locked, refused, mode, set(mode), prompt }
//
// `active()`: whether the look is the canvas's now (the universe's map
// shares its canvas with the walk on a planet: only on foot); while it
// isn't, nothing is asked or turned, and a lock is let go at the next move.
//
// `onTurn` takes radians (positive dx: the pointer went right, positive dy:
// down); the world decides which way that turns its camera.
//
// Modes:
//   'lock'   a click on the canvas asks for pointer lock; while locked the
//            pointer's movement turns the camera and both buttons are the
//            world's (left: the shot or the stroke, right: the sights or the
//            block). Until it's locked, or where the browser refuses it (an
//            iframe, Safari in some states), a drag still turns, so a refusal
//            costs nothing. Esc releases (the browser does it).
//   'drag'   a held button turns, as the worlds always did; a click that
//            barely moves is the left button, so a trackpad can fire.
//   'touch'  nothing: the world's own look pad or the kit's Stick turns.
//
// Pointer lock's rough edges (docs/research/2026-10-08-combat-feel-and-
// offline-motion.md, §2): `unadjustedMovement` is Chromium's alone, so a
// NotSupportedError asks again plainly; the first move after locking can
// carry the jump from where the cursor was, so it's dropped; a trackpad's
// palm or inertia can send hundreds of pixels in one event, so each is
// clamped to SPIKE; the browser won't relock straight after Esc, so a click
// within RELOCK seconds isn't spent asking; movement is read from
// `pointermove` only (`pointerrawupdate` carries it unevenly).

export const SPIKE = 60; // px: the most one event may move
export const RELOCK = 1.25; // s: the browser's cool-down after a release
export const TP_LOOK = 'tp-look'; // localStorage: the visitor's pick, 'lock' or 'drag'
export const PROMPT = 'Click to look · Esc to release';
const TAP = 6; // px: a drag-mode click that moved less than this is a click
const MODES = ['lock', 'drag', 'touch'];

// The mode a device starts in: touch on a coarse pointer whatever was kept;
// else what the visitor picked in a Menu; else drag for Safari on a Mac
// (its trackpad barely moves under lock unless a button is held), lock for
// the rest.
export function defaultMode({ coarse = false, safariNoMouse = false, kept = null } = {}) {
  if (coarse) return 'touch';
  if (kept === 'lock' || kept === 'drag') return kept;
  return safariNoMouse ? 'drag' : 'lock';
}

// What the browser says about the device, for defaultMode.
export function senseLook(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return { coarse: false, safariNoMouse: false, kept: null };
  const ua = win.navigator?.userAgent ?? '';
  let kept = null;
  try {
    kept = win.localStorage?.getItem(TP_LOOK) ?? null;
  } catch {
    /* storage unavailable */
  }
  return {
    coarse: win.matchMedia?.('(pointer: coarse)').matches ?? false,
    // (a Mac's Safari, not Chrome or Firefox on it, and not an iPad: the UA
    // can't tell a mouse from a trackpad, so this assumes the trackpad)
    safariNoMouse: /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua) && !(win.navigator?.maxTouchPoints > 1),
    kept,
  };
}

// The pointer lost without the page asking for it (2026-12-17, the way
// through): in a browser the first Esc under pointer lock only lets the
// pointer go and reaches no page code, so that loss is the press that opens
// the menu. One tracker a document keeps who held the pointer and whether the
// page asked for it back; every look, and any world that holds the pointer
// by hand, hears an unasked loss through it.
//
//   lostUnasked({ was, locked, asked, hidden }) → the pointer held, now not, and the page didn't ask (and shows)
//   letGo(doc) → the page lets the pointer go (a menu opening, a board): no loss to tell
//   onLost(doc, fn(el)) → unsubscribe: fn hears each unasked loss, `el` what held it
//   heldBack(doc) → what holds the pointer now, else what lost it unasked last (a menu gives it back to that)
//   regain(el) → promise: asks for the pointer again (in a click or an Enter; a browser refuses it after Esc), never throws
export const lostUnasked = ({ was = false, locked = false, asked = false, hidden = false } = {}) => Boolean(was) && !locked && !asked && !hidden;

const trackers = new WeakMap(); // doc → { held, asked, lost, fns, change }: kept while anything watches

function track(doc) {
  if (!doc) return null;
  let t = trackers.get(doc);
  if (t) return t;
  t = { held: doc.pointerLockElement ?? null, asked: false, lost: null, fns: new Set(), change: null };
  const tr = t;
  t.change = () => {
    const now = doc.pointerLockElement ?? null;
    if (now) {
      tr.held = now;
      tr.asked = false;
      tr.lost = null;
      return;
    }
    if (!tr.held) return;
    const el = tr.held;
    const unasked = lostUnasked({ was: true, locked: false, asked: tr.asked, hidden: Boolean(doc.hidden) });
    tr.held = null;
    tr.asked = false;
    tr.lost = unasked ? el : null;
    if (unasked) for (const fn of [...tr.fns]) fn(el);
  };
  trackers.set(doc, t);
  doc.addEventListener?.('pointerlockchange', t.change);
  return t;
}

export function letGo(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc) return;
  // (with nothing held it changes nothing: what lost the pointer unasked is kept for the way back, a lock gained forgets it)
  const t = trackers.get(doc);
  if (doc.pointerLockElement) {
    if (t) t.asked = true;
    doc.exitPointerLock?.();
  }
}

// (the first watcher puts the document's listener on, before its own, so it has read a change first; the last takes it off)
export function onLost(doc, fn) {
  const t = track(doc);
  if (!t) return () => {};
  t.fns.add(fn);
  return () => {
    t.fns.delete(fn);
    if (t.fns.size || trackers.get(doc) !== t) return;
    trackers.delete(doc);
    doc.removeEventListener?.('pointerlockchange', t.change);
  };
}

export function heldBack(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc) return null;
  const el = doc.pointerLockElement ?? trackers.get(doc)?.lost ?? null;
  return el && el.isConnected !== false ? el : null;
}

export function regain(el) {
  if (!el?.requestPointerLock || el.isConnected === false) return Promise.resolve(false);
  try {
    return Promise.resolve(el.requestPointerLock()).then(
      () => true,
      () => false,
    );
  } catch {
    return Promise.resolve(false);
  }
}

const clampSpike = (v) => Math.max(-SPIKE, Math.min(SPIKE, v || 0));

export function createLook({
  host,
  win = typeof window !== 'undefined' ? window : null,
  onTurn = () => {},
  onButton = () => {},
  onLock = () => {},
  onLost: lost = () => {},
  sensitivity = { yaw: 0.0022, pitch: 0.0018 },
  drag: dragSense = { yaw: 0.0055, pitch: 0.0045 },
  mode: start = null,
  active = () => true,
  now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000,
} = {}) {
  const doc = win?.document ?? null;
  let mode = MODES.includes(start) ? start : defaultMode(senseLook(win));
  let locked = false;
  let skip = false; // the next locked move is dropped
  let released = -Infinity; // when the last lock ended
  let dragging = null; // { id, x, y, sx, sy, moved }
  let refused = false; // the browser said no: a still click is the left button, as in drag
  let attached = false;
  let unLost = () => {};

  const isLocked = () => Boolean(doc && host && doc.pointerLockElement === host);

  function request() {
    if (mode !== 'lock' || locked || !host?.requestPointerLock) return Promise.resolve(false);
    if (now() - released < RELOCK) return Promise.resolve(false);
    const ask = (opts) => {
      try {
        // (an older browser returns nothing; wrap it so both read the same)
        return Promise.resolve(opts ? host.requestPointerLock(opts) : host.requestPointerLock());
      } catch (err) {
        return Promise.reject(err);
      }
    };
    return ask({ unadjustedMovement: true })
      .catch((err) => (err?.name === 'NotSupportedError' ? ask() : Promise.reject(err)))
      .then(
        () => {
          refused = false;
          return true;
        },
        // (refused: the drag goes on turning, the prompt stays; nothing thrown)
        () => {
          refused = true;
          return false;
        },
      );
  }

  function release() {
    if (isLocked()) letGo(doc);
  }

  const change = () => {
    const on = isLocked();
    if (on === locked) return;
    locked = on;
    if (on) {
      skip = true;
      dragging = null;
    } else released = now();
    onLock(on);
  };
  const error = () => {
    if (locked) return;
    onLock(false);
  };

  const down = (e) => {
    if (mode === 'touch' || e.pointerType === 'touch' || !active()) return;
    if (locked) {
      if (e.button === 0 || e.button === 2) onButton(e.button, true);
      return;
    }
    if (mode === 'drag' && e.button === 2) {
      onButton(2, true);
      return;
    }
    if (e.button !== 0) return;
    dragging = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
    host.setPointerCapture?.(e.pointerId);
    if (mode === 'lock') request();
  };
  const move = (e) => {
    if (mode === 'touch') return;
    if (!active()) {
      dragging = null;
      release();
      return;
    }
    if (locked) {
      if (skip) {
        skip = false;
        return;
      }
      const dx = clampSpike(e.movementX);
      const dy = clampSpike(e.movementY);
      if (dx || dy) onTurn(dx * sensitivity.yaw, dy * sensitivity.pitch);
      return;
    }
    if (!dragging || e.pointerId !== dragging.id) return;
    const dx = e.clientX - dragging.x;
    const dy = e.clientY - dragging.y;
    dragging.x = e.clientX;
    dragging.y = e.clientY;
    if (Math.hypot(e.clientX - dragging.sx, e.clientY - dragging.sy) >= TAP) dragging.moved = true;
    if (dx || dy) onTurn(dx * dragSense.yaw, dy * dragSense.pitch);
  };
  const up = (e) => {
    if (mode === 'touch' || e.pointerType === 'touch') return;
    if (locked) {
      if (e.button === 0 || e.button === 2) onButton(e.button, false);
      return;
    }
    if (mode === 'drag' && e.button === 2) {
      onButton(2, false);
      return;
    }
    if (!dragging || e.pointerId !== dragging.id) return;
    const d = dragging;
    dragging = null;
    // (drag mode, or a lock the browser refused: a click that stayed put is
    // the left button, down and up)
    if ((mode === 'drag' || refused) && !d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < TAP) {
      onButton(0, true);
      onButton(0, false);
    }
  };

  function set(next) {
    if (!MODES.includes(next) || next === mode) return;
    if (next !== 'lock') release();
    mode = next;
    dragging = null;
    if (next !== 'touch') {
      try {
        win?.localStorage?.setItem(TP_LOOK, next);
      } catch {
        /* storage unavailable: kept for the visit */
      }
    }
  }

  return {
    attach() {
      if (attached || !host) return;
      attached = true;
      host.addEventListener('pointerdown', down);
      win?.addEventListener('pointermove', move);
      win?.addEventListener('pointerup', up);
      unLost = onLost(doc, (el) => el === host && lost()); // (first: the document's tracker reads a change before the look)
      doc?.addEventListener('pointerlockchange', change);
      doc?.addEventListener('pointerlockerror', error);
      locked = isLocked();
    },
    detach() {
      if (!attached) return;
      attached = false;
      release();
      host.removeEventListener('pointerdown', down);
      win?.removeEventListener('pointermove', move);
      win?.removeEventListener('pointerup', up);
      doc?.removeEventListener('pointerlockchange', change);
      doc?.removeEventListener('pointerlockerror', error);
      unLost();
      locked = false;
      dragging = null;
    },
    request,
    release,
    set,
    get locked() {
      return locked;
    },
    get refused() {
      return refused;
    },
    get mode() {
      return mode;
    },
    get prompt() {
      return mode === 'lock' && !locked && active() ? PROMPT : null;
    },
  };
}
