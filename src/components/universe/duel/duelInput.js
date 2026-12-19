// Your hands in the duel, from whatever holds them: keys and mouse, a
// gamepad, a tablet's touch buttons. Each is read into the fight's one
// controls shape (./duelControls.js), with the walk turned into the
// camera's frame. The fight's own keys are taken before the walk's (a
// capture on the window, marked handled), so Q, F and E strike and push in
// a fight rather than reach for the Force or a door.
//
// Keys: W A S D walk (Shift runs), F or the left button a light strike the
// moment it goes down, G or the middle button a heavy strike, the right
// button or R holds the guard, Space dodges, E pushes (and, when the one you
// fight is open to it, finishes), C pulls, X slows, Z holds, V finishes, Q
// the form's special, B the training remote, 1 to 7 a form, ← → or the mouse
// (the pointer locked) turn the camera, Esc stops. A pad (the standard
// mapping): the left stick walks (pressed in: run), the right stick turns, X
// a light strike, Y a heavy one, LT or LB guards, B dodges, A pushes (or
// finishes), RB the special, the d-pad's left and right a form, its up a
// pull and its down a slow. Touch: the stick walks, DuelStrike (a tap light,
// held HOLD_HEAVY a heavy strike, as it reaches it), DuelGuard, DuelDodge,
// DuelPush (or finish), DuelSpecial.
//
//   KEYS: the codes the fight takes; TOUCH: the touch buttons' codes
//   mouseButtons(was, now) → { pressed, released } the bits of PointerEvent.buttons that changed, pure
//   readPad(pad, was) → { move, strafe, turn, run, strike: 'down'|'up'|null, heavy, block, dodge, push, special,
//     pull, slow, form: −1|±1 } pure
//   createDuelInput({ target, canvas, onStop }) → { read({ key, stick, yaw, formIndex, canFinish }) → controls
//     (and drill: the remote asked for or sent away this read), turn(dt) → radians, dispose() }
//     canFinish: the one you fight can be finished now, so E (or A, or DuelPush) finishes rather than pushes

import { letGo } from '../../../runtime/look';
import { createStrike, duelControls } from './duelControls';

export const KEYS = Object.freeze(['KeyF', 'KeyG', 'KeyR', 'KeyE', 'KeyQ', 'KeyC', 'KeyX', 'KeyZ', 'KeyV', 'KeyB', 'Space', 'Escape', 'ArrowLeft', 'ArrowRight', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7']);
export const TOUCH = Object.freeze(['DuelStrike', 'DuelGuard', 'DuelDodge', 'DuelPush', 'DuelSpecial']);
const DEAD = 0.18;
const PAD_TURN = 2.6; // rad/s at full right stick
const KEY_TURN = 1.8;
const MOUSE_TURN = 0.0032; // rad a pixel, the pointer locked

const axis = (v) => (Math.abs(v ?? 0) < DEAD ? 0 : ((Math.abs(v) - DEAD) / (1 - DEAD)) * Math.sign(v));
const pressed = (pad, i) => Boolean(pad?.buttons?.[i]?.pressed || (pad?.buttons?.[i]?.value ?? 0) > 0.5);

export function readPad(pad, was = {}) {
  if (!pad) return null;
  const x = pressed(pad, 2);
  const out = {
    move: 0 - axis(pad.axes?.[1]),
    strafe: axis(pad.axes?.[0]),
    turn: axis(pad.axes?.[2]),
    run: pressed(pad, 10),
    strike: x && !was.x ? 'down' : !x && was.x ? 'up' : null,
    heavy: pressed(pad, 3) && !was.y,
    block: pressed(pad, 6) || pressed(pad, 4),
    dodge: pressed(pad, 1) && !was.b,
    push: pressed(pad, 0) && !was.a,
    special: pressed(pad, 5) && !was.rb,
    pull: pressed(pad, 12) && !was.up,
    slow: pressed(pad, 13) && !was.down,
    form: pressed(pad, 15) && !was.right ? 1 : pressed(pad, 14) && !was.left ? -1 : 0,
  };
  Object.assign(was, { x, y: pressed(pad, 3), b: pressed(pad, 1), a: pressed(pad, 0), rb: pressed(pad, 5), right: pressed(pad, 15), left: pressed(pad, 14), up: pressed(pad, 12), down: pressed(pad, 13) });
  return out;
}

// the mouse's buttons pressed and let go between two masks (PointerEvent.buttons: 1 left, 2 right, 4 middle)
export const mouseButtons = (was, now) => ({ pressed: now & ~was, released: was & ~now });

export function createDuelInput({ target = typeof window !== 'undefined' ? window : null, canvas = null, onStop = () => {} } = {}) {
  const held = new Set();
  const once = new Set(); // presses not yet read
  const touchStrike = createStrike();
  const padWas = {};
  const touchWas = {};
  let pending = null; // a strike pressed, waiting for the next read (a heavy one is never overwritten by a light)
  const strikeOf = (k) => {
    if (k && pending !== 'heavy') pending = k;
  };
  let look = 0; // the mouse's turn since the last read
  const off = new AbortController();
  const on = (el, type, fn) => el?.addEventListener(type, fn, { capture: true, signal: off.signal });
  const now = () => performance.now() / 1000;
  on(target, 'keydown', (e) => {
    if (!KEYS.includes(e.code) || e.metaKey || e.ctrlKey || e.altKey || e.target?.closest?.('input,textarea,select,[contenteditable]')) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.code === 'Escape') return onStop();
    if (e.repeat) return;
    held.add(e.code);
    once.add(e.code);
    if (e.code === 'KeyF') strikeOf('light');
    if (e.code === 'KeyG') strikeOf('heavy');
  });
  on(target, 'keyup', (e) => {
    if (!KEYS.includes(e.code)) return;
    held.delete(e.code);
  });
  // the mouse's buttons read from the mask every pointer event carries: a second button pressed while one is
  // held comes as a move, not a down, so a strike out of the guard, and the guard let go under a held strike,
  // are both read
  let mask = 0;
  const buttons = (e) => {
    const { pressed, released } = mouseButtons(mask, e.buttons ?? 0);
    mask = e.buttons ?? 0;
    if (pressed & 1) strikeOf('light');
    if (pressed & 4) strikeOf('heavy');
    if (pressed & 2) held.add('Mouse2');
    if (released & 2) held.delete('Mouse2');
  };
  on(target, 'pointerdown', (e) => {
    if (e.pointerType === 'touch' || !canvas || e.target !== canvas) return;
    // (the walk's drag is the tour's: in a fight the buttons strike and guard)
    e.stopPropagation();
    e.preventDefault();
    buttons(e);
    if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {});
  });
  on(target, 'pointerup', (e) => {
    if (e.pointerType !== 'touch') buttons(e);
  });
  on(target, 'pointermove', (e) => {
    if (e.pointerType !== 'touch' && (e.buttons ?? 0) !== mask && (mask || (canvas && e.target === canvas))) buttons(e);
    if (canvas && document.pointerLockElement === canvas) look += e.movementX * MOUSE_TURN;
  });
  on(canvas, 'contextmenu', (e) => e.preventDefault());
  on(target, 'blur', () => {
    held.clear();
    mask = 0;
  });
  const pads = () => (typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].find((p) => p?.connected) : null);
  let padTurn = 0;
  return {
    read({ key = () => 0, stick = { x: 0, y: 0 }, yaw = 0, formIndex = 0, canFinish = false } = {}) {
      const t = now();
      const pad = readPad(pads(), padWas);
      padTurn = pad?.turn ?? 0;
      // the touch buttons come as keys held (the tour's press)
      for (const code of TOUCH) {
        const down = Boolean(key(code));
        if (down && !touchWas[code]) {
          once.add(code);
          if (code === 'DuelStrike') touchStrike.down(t);
        }
        if (down && code === 'DuelStrike') strikeOf(touchStrike.held(t));
        if (!down && touchWas[code] && code === 'DuelStrike') strikeOf(touchStrike.up(t));
        touchWas[code] = down;
      }
      if (pad?.strike === 'down') strikeOf('light');
      if (pad?.heavy) strikeOf('heavy');
      const take = (code) => once.delete(code);
      let form = -1;
      for (let i = 1; i <= 7; i++) if (take(`Digit${i}`)) form = i - 1;
      if (pad?.form) form = (formIndex + pad.form + 7) % 7;
      const c = duelControls({
        move: Math.max(-1, Math.min(1, key('KeyW') - key('KeyS') - (stick.y ?? 0) + (pad?.move ?? 0))),
        strafe: Math.max(-1, Math.min(1, key('KeyD') - key('KeyA') + (stick.x ?? 0) + (pad?.strafe ?? 0))),
        run: Boolean(key('ShiftLeft') || key('ShiftRight') || pad?.run),
        strike: pending,
        block: held.has('Mouse2') || held.has('KeyR') || Boolean(key('DuelGuard')) || Boolean(pad?.block),
        special: take('KeyQ') || take('DuelSpecial') || Boolean(pad?.special),
        dodge: take('Space') || take('DuelDodge') || Boolean(pad?.dodge),
        form,
        pull: take('KeyC') || Boolean(pad?.pull),
        slow: take('KeyX') || Boolean(pad?.slow),
        hold: take('KeyZ'),
        finish: take('KeyV'),
        yaw,
      });
      // E, A or the touch push: a finisher when the one you fight is open to it, else the push
      const push = take('KeyE') || take('DuelPush') || Boolean(pad?.push);
      if (push && canFinish) c.finish = true;
      else c.push = push;
      c.drill = take('KeyB');
      // A dodge goes the way you strafe, else back. In the rules' own frame (sevenFormsFight's control) a
      // dodge goes along (cos yaw, −sin yaw)·dx + (sin yaw, cos yaw)·(−dz): +dx is your left as the fight is
      // drawn, and −dz ahead, so your right is dx −1 and back is dz +1.
      if (c.dodge) {
        const side = Math.sign(key('KeyD') - key('KeyA') + (stick.x ?? 0) + (pad?.strafe ?? 0));
        c.dx = 0 - side;
        c.dz = side ? 0 : 1;
      }
      pending = null;
      return c;
    },
    turn(dt) {
      const k = (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0);
      const by = look + (k * KEY_TURN + padTurn * PAD_TURN) * dt;
      look = 0;
      return by;
    },
    dispose() {
      off.abort();
      if (typeof document !== 'undefined' && canvas && document.pointerLockElement === canvas) letGo(document);
    },
  };
}
