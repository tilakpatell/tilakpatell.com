// Your hands in the duel, from whatever holds them: keys and mouse, a
// gamepad, a tablet's touch buttons. Each is read into the fight's one
// controls shape (./duelControls.js), with the walk turned into the
// camera's frame. The fight's own keys are taken before the walk's (a
// capture on the window, marked handled), so Q, F and E strike and push in
// a fight rather than reach for the Force or a door.
//
// Keys: W A S D walk (Shift runs), F or the left button strikes (held: a
// heavy strike), the right button or R holds the guard, Space dodges, E
// pushes, Q the form's special, 1 to 7 a form, ← → or the mouse (the
// pointer locked) turn the camera, Esc stops. A pad (the standard mapping):
// the left stick walks (pressed in: run), the right stick turns, X strikes
// (held: heavy), Y a heavy strike, LT or LB guards, B dodges, A pushes, RB
// the special, the d-pad's left and right a form. Touch: the stick walks,
// DuelStrike (held: heavy), DuelGuard, DuelDodge, DuelPush, DuelSpecial.
//
//   KEYS: the codes the fight takes; TOUCH: the touch buttons' codes
//   readPad(pad, was) → { move, strafe, turn, run, strike: 'down'|'up'|null, heavy, block, dodge, push, special, form: −1|±1 } pure
//   createDuelInput({ target, canvas, onStop }) → { read({ key, stick, yaw, dt, now, formIndex }) → controls, turn(dt) → radians, dispose() }

import { letGo } from '../../../runtime/look';
import { createStrike, duelControls } from './duelControls';

export const KEYS = Object.freeze(['KeyF', 'KeyR', 'KeyE', 'KeyQ', 'Space', 'Escape', 'ArrowLeft', 'ArrowRight', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7']);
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
    form: pressed(pad, 15) && !was.right ? 1 : pressed(pad, 14) && !was.left ? -1 : 0,
  };
  Object.assign(was, { x, y: pressed(pad, 3), b: pressed(pad, 1), a: pressed(pad, 0), rb: pressed(pad, 5), right: pressed(pad, 15), left: pressed(pad, 14) });
  return out;
}

export function createDuelInput({ target = typeof window !== 'undefined' ? window : null, canvas = null, onStop = () => {} } = {}) {
  const held = new Set();
  const once = new Set(); // presses not yet read
  const strike = createStrike();
  const touchStrike = createStrike();
  const padStrike = createStrike();
  const padWas = {};
  const touchWas = {};
  let pending = null; // a strike let go, waiting for the next read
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
    if (e.code === 'KeyF') strike.down(now());
  });
  on(target, 'keyup', (e) => {
    if (!KEYS.includes(e.code)) return;
    held.delete(e.code);
    if (e.code === 'KeyF') pending = strike.up(now()) ?? pending;
  });
  on(target, 'pointerdown', (e) => {
    if (e.pointerType === 'touch' || !canvas || e.target !== canvas) return;
    // (the walk's drag is the tour's: in a fight the buttons strike and guard)
    e.stopPropagation();
    e.preventDefault();
    if (e.button === 0) strike.down(now());
    if (e.button === 2) held.add('Mouse2');
    if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {});
  });
  on(target, 'pointerup', (e) => {
    if (e.pointerType === 'touch') return;
    if (e.button === 0) pending = strike.up(now()) ?? pending;
    if (e.button === 2) held.delete('Mouse2');
  });
  on(target, 'pointermove', (e) => {
    if (canvas && document.pointerLockElement === canvas) look += e.movementX * MOUSE_TURN;
  });
  on(canvas, 'contextmenu', (e) => e.preventDefault());
  on(target, 'blur', () => held.clear());
  const pads = () => (typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].find((p) => p?.connected) : null);
  let padTurn = 0;
  return {
    read({ key = () => 0, stick = { x: 0, y: 0 }, yaw = 0, formIndex = 0 } = {}) {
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
        if (!down && touchWas[code] && code === 'DuelStrike') pending = touchStrike.up(t) ?? pending;
        touchWas[code] = down;
      }
      if (pad?.strike === 'down') padStrike.down(t);
      if (pad?.strike === 'up') pending = padStrike.up(t) ?? pending;
      const take = (code) => once.delete(code);
      let form = -1;
      for (let i = 1; i <= 7; i++) if (take(`Digit${i}`)) form = i - 1;
      if (pad?.form) form = (formIndex + pad.form + 7) % 7;
      const c = duelControls({
        move: Math.max(-1, Math.min(1, key('KeyW') - key('KeyS') - (stick.y ?? 0) + (pad?.move ?? 0))),
        strafe: Math.max(-1, Math.min(1, key('KeyD') - key('KeyA') + (stick.x ?? 0) + (pad?.strafe ?? 0))),
        run: Boolean(key('ShiftLeft') || key('ShiftRight') || pad?.run),
        strike: pending ?? (pad?.heavy ? 'heavy' : null),
        block: held.has('Mouse2') || held.has('KeyR') || Boolean(key('DuelGuard')) || Boolean(pad?.block),
        special: take('KeyQ') || take('DuelSpecial') || Boolean(pad?.special),
        dodge: take('Space') || take('DuelDodge') || Boolean(pad?.dodge),
        form,
        yaw,
      });
      c.push = take('KeyE') || take('DuelPush') || Boolean(pad?.push);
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
