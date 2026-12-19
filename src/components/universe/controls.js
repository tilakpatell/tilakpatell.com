// The visitor's own flying settings for the universe map, kept between
// visits: how quickly the ship turns, pitches and rolls, how quickly it
// rolls itself back upright when let go (or not at all), how far a drag goes
// for full stick, how much the guns help a shot onto the lead, how much the
// nose follows a lock, how tightly the camera follows, whether up and down are the other way round (as in a
// flight sim, push forward to dive), what A and D do (roll, as in
// Battlefront, or turn) and what dragging up and down does (tips the nose
// with a mouse and works the throttle on a touch screen, as it comes). Pure,
// so it's tested in Node; FlightSettings.jsx shows them and scene.js reads
// them each frame.
//
// And the two ways to aim finely (the fine aim's design, 2026-12-03): the
// arrows as a stick pushed over rather than thrown (easeKeys: a tap nudges
// the nose, a hold swings it), and a mouse drag that points it (pointBy,
// pointInput, pointStep: the nose comes round by the angle the pointer
// moved, and stops).

import { MARKERS as MARKER_MODES } from './finding';
import { DEFAULT as DEFAULT_DIFFICULTY, LEVELS } from './difficulty';
import { PAD_CAPS } from '../../lib/padInUse';

export const CONTROLS_KEY = 'tp-universe-controls';
export const STICK = 70; // px of drag for full stick, as it comes
// of the stick's length, each way: a hand resting on the screen or a mouse
// that wobbles as it's pressed flies straight (the touch stick's own dead zone)
export const DEAD = 0.1;
export const STICK_CURVE = 1.55; // smooth exponent past the dead zone for tablet/virtual stick precision

// the sliders: their range and step, and what they're called
export const CONTROLS = {
  flightAssist: { min: 0, max: 1, step: 0.1, label: 'Flight assist', hint: 'On: it goes where the nose points and stops turning when you let go. Down: it carries on, drifts through turns and coasts' },
  turn: { min: 0.5, max: 2, step: 0.05, label: 'Steering', hint: 'How fast the nose swings left and right' },
  pitch: { min: 0.5, max: 2, step: 0.05, label: 'Pitch', hint: 'How fast the nose comes up and over' },
  roll: { min: 0.5, max: 2, step: 0.05, label: 'Roll', hint: 'How fast it rolls over' },
  ease: { min: 0, max: 2, step: 0.1, label: 'Key easing', hint: 'The arrows: a tap nudges the nose, a hold swings it. Off, all at once' },
  level: { min: 0, max: 2, step: 0.1, label: 'Self-levelling', hint: 'How quickly it rolls back upright when you let go' },
  drag: { min: 0.4, max: 2.5, step: 0.05, label: 'Drag sensitivity', hint: 'Mouse: how far a drag points the nose. Touch: less drag for full stick' },
  assist: { min: 0, max: 1.6, step: 0.1, label: 'Aim assist', hint: 'How far shots bend onto the lead' },
  track: { min: 0, max: 1.6, step: 0.1, label: 'Lock tracking', hint: 'How much the nose follows a locked target' },
  camera: { min: 0.5, max: 2, step: 0.05, label: 'Camera follow', hint: 'How tightly it swings round behind' },
};
export const DRAG_UP = ['auto', 'pitch', 'speed'];
export const AD = ['roll', 'turn', 'strafe'];
export const LONG_JUMPS = ['direct', 'hops'];
// W and S: the throttle held as the key is (Hold W, as it always was), or a speed set that the ship holds (Set it: setThrottle)
export const THROTTLES = ['hold', 'set'];
// how hard the fight is (difficulty.js): the hunters' skill, how hard they hit, and the law's search
export const DIFFICULTIES = LEVELS;
// the marks on the glass that find a place (finding.js): a bracket on the route, on every named place, or none
export { MARKERS } from './finding';
export const DEFAULTS = { flightAssist: 1, turn: 1, pitch: 1, roll: 1, ease: 1, level: 1, drag: 1, assist: 1, track: 1, camera: 1, invert: false, dragUp: 'auto', ad: 'roll', throttle: 'hold', longJump: 'direct', difficulty: DEFAULT_DIFFICULTY, markers: 'route' };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// inside the dead zone nothing; past it rescaled and curved so fine moves stay smooth and full throw stays 1
const dead = (v) => {
  if (Math.abs(v) <= DEAD) return 0;
  const u = (Math.abs(v) - DEAD) / (1 - DEAD);
  return Math.sign(v) * Math.pow(u, STICK_CURVE);
};

// Whatever was kept (or nothing), as settings that can be used: numbers
// held inside their sliders, anything unreadable back as it comes.
export function readControls(raw) {
  const c = { ...DEFAULTS };
  if (!raw || typeof raw !== 'object') return c;
  for (const [k, r] of Object.entries(CONTROLS)) if (typeof raw[k] === 'number' && Number.isFinite(raw[k])) c[k] = clamp(raw[k], r.min, r.max);
  if (typeof raw.invert === 'boolean') c.invert = raw.invert;
  if (DRAG_UP.includes(raw.dragUp)) c.dragUp = raw.dragUp;
  if (LONG_JUMPS.includes(raw.longJump)) c.longJump = raw.longJump;
  if (AD.includes(raw.ad)) c.ad = raw.ad;
  if (THROTTLES.includes(raw.throttle)) c.throttle = raw.throttle;
  if (LEVELS.includes(raw.difficulty)) c.difficulty = raw.difficulty;
  if (MARKER_MODES.includes(raw.markers)) c.markers = raw.markers;
  return c;
}

// Whether a drag on the map is a stick at all: on a phone or a tablet it's
// the only one; where a mouse or a trackpad comes first (a laptop, a
// desktop) the keys fly the ship, and a brush of the trackpad, a stray touch
// of the screen or a drag meant for the galaxy map shouldn't grab it.
// `fine`: the device's main pointer is a precise one (CSS `pointer: fine`).
export const dragSteers = ({ fine = globalThis.matchMedia?.('(pointer: fine)').matches ?? false } = {}) => !fine;

// A drag as a stick: (dx, dy) px from where the press began, and the kind
// of pointer. Side to side swings the nose; up and down tips it (a mouse)
// or works the throttle (a touch screen), unless the settings say which.
export function stickInput(dx, dy, c, pointer) {
  const full = STICK / (c.drag || 1);
  const turn = dead(clamp(dx / full, -1, 1));
  const up = dead(clamp(-dy / full, -1, 1));
  const pitch = c.dragUp === 'pitch' || (c.dragUp !== 'speed' && pointer === 'mouse');
  if (pitch) return { turn, throttle: 0, climb: up * (c.invert ? -1 : 1), roll: 0 };
  return { turn, throttle: up, climb: 0, roll: 0 };
}

// The keys as a stick, Battlefront's way: W and S the throttle, A and D the
// roll (or the turn, or the strafe, if the settings say), and the arrows the nose: left
// and right, and up and down (turned over when inverted).
export function keyAxes(keys, c) {
  const on = (k) => (keys[k] ? 1 : 0);
  const ad = on('d') - on('a');
  return {
    throttle: on('up') - on('down'),
    turn: clamp(on('right') - on('left') + (c.ad === 'turn' ? ad : 0), -1, 1),
    climb: (on('pitchUp') - on('pitchDown')) * (c.invert ? -1 : 1),
    roll: c.ad === 'roll' || !c.ad ? ad : 0,
    strafe: c.ad === 'strafe' ? ad : 0, // (A and D set to Strafe: sideways, handling.js's strafeStep)
  };
}

// The keys that turn the nose as a stick pushed over, not thrown: a key
// just down asks for KEY_EASE.from of the stick and has all of it once it's
// been held KEY_EASE.over seconds (times the Key easing setting; at 0, all
// at once, as it was), slowly at first, so a tap is a nudge and a hold is
// the swing it always was. Up, it's nothing at once (the ship's own inertia
// rounds that off), and the other way starts again. The throttle and the
// roll are as the keys gave them: neither is how a star is aimed at.
// `mem` is the scene's: { turn, climb }, the seconds each has been held,
// signed the way it's held; `axes` is keyAxes's, written over and returned.
// (The push is read at the middle of the frame, so it comes out the same at
// any frame rate.)
export const KEY_EASE = { from: 0.45, over: 0.18 };
const EASED = ['turn', 'climb'];
export function easeKeys(mem, axes, dt, c) {
  const over = KEY_EASE.over * (c.ease ?? 1);
  for (const k of EASED) {
    const a = axes[k];
    if (!a) {
      mem[k] = 0;
      continue;
    }
    const t = (mem[k] * a > 0 ? Math.abs(mem[k]) : 0) + dt;
    mem[k] = Math.sign(a) * t;
    const p = over > 0 ? clamp((t - dt / 2) / over, 0, 1) : 1;
    axes[k] = a * (1 - (1 - KEY_EASE.from) * (1 - p * p));
  }
  return axes;
}

// A mouse drag that points the nose, on a laptop or a desktop (where a drag
// is no stick: dragSteers): the mouse says how far and the ship does the
// turning, as War Thunder's mouse aim does. What's left to turn is
// { yaw, pitch }, radians in the ship's own frame (right and up), `held`
// while the button's down and `left`, the seconds since it was let go.
// pointBy(aim, dx, dy, perPx, c) → the aim with a pointer's move added (a
//   new one from null): the pixels times the camera's radians a pixel times
//   the Drag sensitivity, up for up unless inverted, left and right only
//   with the drag set to the throttle, and never more than POINT.most left
//   (a long drag doesn't wind up)
// pointInput(aim, ship, out) → { turn, climb }: the stick it asks for, all
//   of it past 1 / POINT.gain radians and less and less as it closes, less
//   again the faster the nose is already coming round (POINT.damp, of the
//   ship's rate and tipRate: it arrives, it doesn't swing past and back)
// pointStep(aim, ship, dt) → the aim less what the ship turned this frame (its
//   rates for dt, or `spun` where its step said)
//   (whatever else had a hand on the nose, it ends where the pointer said),
//   or null once it's let go and there (within POINT.near, the nose at
//   rest) or POINT.after seconds have gone
// Only a mouse, a trackpad or a pen drags so (dragAims): a stray touch on a
// laptop's screen flies nothing, and a phone's drag is its stick.
export const POINT = { gain: 5.0, damp: 0.35, scale: 3.2, bank: 0.28, most: 1.2, near: 0.003, rest: 0.03, after: 2.5 };
export const dragAims = (pointer, { fine = globalThis.matchMedia?.('(pointer: fine)').matches ?? false } = {}) => fine && pointer !== 'touch';
export function pointBy(aim, dx, dy, perPx, c) {
  const a = aim ?? { yaw: 0, pitch: 0, held: true, left: 0 };
  const k = perPx * POINT.scale * (c.drag || 1);
  a.yaw = clamp(a.yaw + dx * k, -POINT.most, POINT.most);
  a.pitch = c.dragUp === 'speed' ? 0 : clamp(a.pitch - dy * k * (c.invert ? -1 : 1), -POINT.most, POINT.most);
  a.held = true;
  a.left = 0;
  return a;
}
// (the ship's rate is the nose going left, its tipRate the nose coming up)
export function pointInput(aim, ship = null, out = { turn: 0, climb: 0 }) {
  out.turn = aim ? clamp(aim.yaw * POINT.gain + (ship?.rate || 0) * POINT.damp, -1, 1) : 0;
  out.climb = aim ? clamp(aim.pitch * POINT.gain - (ship?.tipRate || 0) * POINT.damp, -1, 1) : 0;
  if ('roll' in out) out.roll = aim ? clamp(out.turn * POINT.bank, -0.35, 0.35) : 0;
  return out;
}
export function pointStep(aim, ship, dt) {
  if (!aim) return null;
  const rate = ship.rate || 0;
  const tip = ship.tipRate || 0;
  // (a long frame flown as several steps says how far it came round over them: ship.js's `spun`)
  aim.yaw += ship.spun ? ship.spun.yaw : rate * dt;
  aim.pitch -= ship.spun ? ship.spun.pitch : tip * dt;
  if (aim.held) return aim;
  aim.left += dt;
  const there = Math.abs(aim.yaw) < POINT.near && Math.abs(aim.pitch) < POINT.near && Math.abs(rate) < POINT.rest && Math.abs(tip) < POINT.rest;
  return there || aim.left > POINT.after ? null : aim;
}

// Whether a key pressed with `el` focused is the ship's to fly with, or the
// element's own: typing goes to a text box, a list or anything editable;
// a checkbox (the settings' switches) keeps Space and Enter, but the arrows
// fly on (they do nothing on a checkbox, and with the invert switch focused
// the ship had stopped steering); a button's keys are the scene's to sort
// out (Enter is the button's; the arrows and Space fly)
export function keyFlies(el, key) {
  const tag = el?.tagName;
  if (!tag) return true;
  if (el.isContentEditable) return false;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return false;
  if (tag === 'INPUT') return el.type === 'checkbox' && /^arrow/.test(key);
  return true;
}

// Whether a controller is in use (games/pad.js's reading: its sticks already
// held to their dead zone): a stick off centre, a button down, or a trigger
// pulled. One plugged in and untouched isn't, so a resting map stays at rest
export const padActive = (pad) => {
  if (!pad) return false;
  if (pad.lx || pad.ly || pad.rx || pad.ry || pad.ltv > 0.05 || pad.rtv > 0.05) return true;
  for (const k in pad) if (pad[k] === true) return true;
  return false;
};

// A controller as a stick, the keys' way round (games/pad.js's readings):
// the left stick the throttle (up) and what A and D do (side to side: the
// roll, or the turn if the settings say), the right stick the nose (up and
// down turned over when inverted), A the boost, the right trigger the guns,
// and the left trigger pulled the brakes (as S). The rest of its buttons are
// presses (PAD_PRESSES); X is cargo/padAct.js's, what E does.
// Null with no controller; nothing pushed is all zeros.
export function padAxes(pad, c) {
  if (!pad) return null;
  const side = pad.lx || 0;
  const brake = pad.ltv > 0.15 || pad.lt;
  return {
    throttle: clamp(0 - (pad.ly || 0) - (brake ? 1 : 0), -1, 1),
    turn: clamp((pad.rx || 0) + (c.ad === 'turn' ? side : 0), -1, 1),
    climb: clamp(0 - (pad.ry || 0), -1, 1) * (c.invert ? -1 : 1) || 0,
    roll: c.ad === 'turn' || c.ad === 'strafe' ? 0 : side,
    strafe: c.ad === 'strafe' ? side : 0,
    boost: Boolean(pad.a),
    fire: Boolean(pad.rt || pad.rtv > (Number.isFinite(pad.trigger) ? pad.trigger : 0.5)),
  };
}

// The throttle set (the flight settings' Throttle at Set it), a share of
// the cruise the ship holds with the keys let go, rather than coasting to a
// stop as it does with W let go. `mem` is the scene's (throttleMem()), and
// the share it gives is the step's throttle, so all that reads the
// throttle reads it as ever: the approach to a world lifts it only from
// ¾ up, all of it at a set full (ship.js's `near`). A tap of W sets it a
// quarter up, of S a quarter down; held past THROTTLE_SET.after, either
// runs on at `ramp` a second. S at nothing (tapped there, or held on once
// it's run down to it, past `after` again) is the reverse, while it's held,
// as it always was; let go, the throttle is at nothing. A controller's left
// stick nudges it (up more, back less, `pad` a second at full stick; its
// centre holds it, as games/pad.js's dead zone leaves it), pulled back at
// nothing past `after` is the reverse as far as it's pulled, and its left
// trigger is S. The boost held, with any of it set, is all of it, as W
// with the boost always was. `keys`: keyAxes's throttle (W − S); `pad`:
// games/pad.js's reading while it's in use, or null. Returns −1 … 1.
export const THROTTLE_SET = { step: 0.25, after: 0.35, ramp: 0.8, pad: 0.6 };
// A touch screen's stick (`stick`: stickInput's throttle, its up, -1 to 1) nudges it as a controller's left
// stick does, at its rate, and the two add, held to all of it; `nudging` says the stick is moving it this
// frame, for the HUD's readout of the speed set (SET), never the keys'.
export const throttleMem = () => ({ set: 0, dir: 0, held: 0, zero: 0, back: false, pull: 0, nudging: false });
export function setThrottle(mem, keys, pad, boost, dt, stick = 0) {
  const S = THROTTLE_SET;
  const t = Number.isFinite(dt) && dt > 0 ? dt : 0;
  if (!Number.isFinite(mem.set)) mem.set = 0;
  const touch = Number.isFinite(stick) ? stick : 0;
  const y = clamp((pad ? 0 - (pad.ly || 0) : 0) + touch, -1, 1);
  mem.nudging = touch !== 0;
  const brake = Boolean(pad && (pad.ltv > 0.15 || pad.lt));
  const k = brake || keys < 0 ? -1 : keys > 0 ? 1 : 0;
  if (k !== mem.dir) {
    // (a press, or let go)
    mem.dir = k;
    mem.held = mem.zero = 0;
    mem.back = false;
    if (k > 0) mem.set = Math.min(1, (Math.floor(mem.set / S.step + 1e-6) + 1) * S.step);
    else if (k < 0 && mem.set > 0) mem.set = Math.max(0, (Math.ceil(mem.set / S.step - 1e-6) - 1) * S.step);
    else if (k < 0) mem.back = true; // (S at nothing: the reverse at once, as it always was)
  } else if (k) {
    mem.held += t;
    if (mem.held > S.after) mem.set = clamp(mem.set + k * S.ramp * t, 0, 1);
    if (k < 0 && !mem.back && mem.set <= 0) {
      mem.zero += t;
      if (mem.zero > S.after) mem.back = true;
    }
  }
  // (the stick: nudged up or back, its centre holding it; back at nothing, past `after`, the reverse)
  if (y > 0) mem.set = Math.min(1, mem.set + y * S.pad * t);
  if (y < 0 && mem.set > 0) mem.set = Math.max(0, mem.set + y * S.pad * t);
  mem.pull = y < 0 && mem.set <= 0 ? mem.pull + t : 0;
  let out = mem.back ? -1 : mem.pull > S.after ? y : mem.set;
  if (boost && out > 0) out = 1;
  return out;
}
// the throttle set let go of: nothing set (the autopilot, a jump or the guns took the stick, or the window lost the keys)
export const throttleOff = (mem) => Object.assign(mem, throttleMem());

// The stick the pilot's hands make this frame, every map's alike (the
// universe map's, the galaxy's, the Curve's: universe/flightRig.js): the keys
// eased in (easeKeys), what a mouse drag has left to turn (pointInput, an
// arrow key having its way back at once), the touch screen's climb button and slide rocker,
// the throttle set if the settings say (setThrottle), a controller's sticks
// (padAxes' reading, `pad`, while it's in use; `padRaw` its buttons) and a
// drag on the touch stick (stickInput), each held to its throw, and a
// power's hand on the turns (`mods`: { turn, agility }).
// steerInput({ keys, ease, point, pointOut, ship, climb, strafe, pad, padRaw, throttle, boost, stick, mods, c, dt }) → input
const NO_MODS = { turn: 1, agility: 1 };
export function steerInput({ keys, ease, point = null, pointOut, ship = null, climb: climbBtn = 0, strafe: strafeBtn = 0, pad = null, padRaw = null, throttle: throttleSet, boost = false, stick = null, mods = NO_MODS, c, dt }) {
  let { throttle, turn, climb, roll, strafe } = easeKeys(ease, keyAxes(keys, c), dt, c);
  if (point) {
    if (turn * point.yaw < 0) point.yaw = 0;
    if (climb * point.pitch < 0) point.pitch = 0;
    const p = pointInput(point, ship, pointOut);
    turn += p.turn;
    climb += p.climb;
    if (!roll && p.turn) roll = clamp(p.turn * POINT.bank, -0.35, 0.35);
  }
  climb += climbBtn;
  strafe += strafeBtn; // (the touch screen's slide rocker, there while A and D is Strafe)
  const drag = stick?.on ? stickInput(stick.dx, stick.dy, c, stick.pointer) : null;
  // (W and S, the left stick's up and back and the touch stick's, set a speed it holds, if the settings say)
  if (c.throttle === 'set') throttle = setThrottle(throttleSet, throttle, pad && padRaw, boost, dt, drag?.throttle ?? 0);
  else if (throttleSet.set) throttleOff(throttleSet);
  if (pad) {
    if (c.throttle !== 'set') throttle += pad.throttle;
    turn += pad.turn;
    climb += pad.climb;
    roll += pad.roll;
    strafe += pad.strafe;
  }
  if (drag) {
    if (c.throttle !== 'set') throttle += drag.throttle; // (at Set it the stick's up went to the set, as the pad's)
    turn += drag.turn;
    climb += drag.climb;
    roll += drag.roll;
  }
  return {
    throttle: clamp(throttle, -1, 1),
    turn: clamp(turn, -1, 1) * mods.turn,
    climb: clamp(climb, -1, 1) * mods.turn,
    roll: clamp(roll, -1, 1) * mods.turn,
    strafe: clamp(strafe, -1, 1), // (A and D, or the left stick, set to Strafe: handling.js)
    boost,
    turnRate: c.turn * mods.agility,
    pitchRate: c.pitch * mods.agility,
    rollRate: c.roll * mods.agility,
    level: c.level,
    assist: c.flightAssist, // (the flight assist: handling.js)
  };
}

// What a controller's other buttons do, each on its press (games/pad.js's
// reading, its name there → what the scene does, as the key does): the
// bumpers the targets (Q and T), Y the next weapon (R), B the crew's power
// (G), the pad's cross the jump (J, up), the scan (Z, down), the other seat
// (V, left) and the nav map (M, View: the map everywhere, lib/input's table), and Start the flight menu (Esc's,
// opened and shut: the scene's poll hears it while the menu holds the map).
// X is taken (cargo/padAct.js: what E does). PAD_CAPS (lib/padInUse.js's, so
// the runtime's HUD reads it too): what the HUD and the help call each.
// (RB is read as a tap or a hold, holdTap below: a tap the next target, on its release; held, what's on you)
export const PAD_PRESSES = Object.freeze({ lb: 'prevTarget', y: 'weapon', b: 'power', up: 'jump', down: 'scan', left: 'seat', back: 'map', start: 'menu' });

// The target button (the next target's key, the pad's RB, the touch Target button), lane 2's slice 4: let go before
// TARGET_HOLD seconds it's a tap, the next target, said on its release; held that long it's what's on you (targeting.js's
// onYou), said once, and its release says nothing. `mem` is the caller's (targetMem()), `down` the button now.
export const TARGET_HOLD = 0.35;
export const targetMem = () => ({ t: 0, held: false });
export function holdTap(mem, down, dt) {
  if (down) {
    mem.t += Number.isFinite(dt) && dt > 0 ? dt : 0;
    if (!mem.held && mem.t >= TARGET_HOLD) {
      mem.held = true;
      return 'hold';
    }
    return null;
  }
  const was = mem.t > 0 && !mem.held;
  mem.t = 0;
  mem.held = false;
  return was ? 'tap' : null;
}
// The same on a clock, for a key and the touch Target button (their down and up are events, not frames): say('tap')
// on a release before TARGET_HOLD, say('hold') as it's reached (or on a later release, its timer held up by a long
// frame), nothing on that release; a key's repeats are the one press, and cancel() (the window lost, the menu up) says
// nothing. down(at) and up(at) take the event's own time (its timeStamp), so a slow page's late events aren't taken
// for a hold; `timers` for the tests.
export function createTargetButton(say, timers = globalThis) {
  let timer = null;
  let held = false;
  let from = 0;
  const now = () => (timers.now ? timers.now() : (globalThis.performance?.now() ?? Date.now()));
  return {
    down(at = now()) {
      if (timer || held) return;
      from = at;
      timer = timers.setTimeout(() => {
        timer = null;
        held = true;
        say('hold');
      }, TARGET_HOLD * 1000);
    },
    up(at = now()) {
      if (timer) {
        timers.clearTimeout(timer);
        timer = null;
        // (held the hold's time though its timer hadn't run: a long frame held the page; a hold all the same)
        say(at - from >= TARGET_HOLD * 1000 ? 'hold' : 'tap');
      }
      held = false;
    },
    cancel() {
      if (timer) timers.clearTimeout(timer);
      timer = null;
      held = false;
    },
  };
}
export { PAD_CAPS };
// the presses in `now` that weren't down in `before` (the frame's or the poll's last reading), as what they do
// (`table`: which map's meanings, the universe's as it comes; the galaxy's is galaxy/pad.js's)
export function padPresses(now, before, out = [], table = PAD_PRESSES) {
  out.length = 0;
  if (!now) return out;
  for (const [button, does] of Object.entries(table)) if (now[button] && !before?.[button]) out.push(does);
  return out;
}
// whether a reading has a stick off its rest (games/pad.js's are already held to their dead zone): the
// pilot's hand on it, which takes a trip off the autopilot as the keys do
export const padSticks = (pad) => Boolean(pad && (pad.lx || pad.ly || pad.rx || pad.ry));
