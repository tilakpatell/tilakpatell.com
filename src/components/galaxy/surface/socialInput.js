// Conversation input is exclusive: queued combat cannot become a greeting,
// and a held control must be released before it acts after a dialog closes.
// The scene supplies physical names (key:KeyW, touch:fire); no DOM or clock.
const ATTACKS = ['fire', 'block', 'power', 'second', 'throw', 'swing', 'powerHeld', 'ads', 'aim', 'fireDown', 'fireUp', 'blockDown'];
const ATTACK_QUEUES = ['fireQueued', 'blockQueued', 'powerQueued', 'secondQueued', 'throwQueued', 'swingQueued'];
const INPUT_QUEUES = [...ATTACK_QUEUES, 'actQueued', 'socialQueued', 'greetQueued', 'dodgeQueued', 'jumpQueued', 'swapQueued', 'lockQueued', 'emoteQueued'];
const PAD_BUTTONS = [...ATTACKS, 'run', 'crouch', 'jump', 'jumpHeld', 'act', 'greet', 'social', 'dodge', 'swap', 'emote', 'emoteHeld', 'emoteDown', 'emoteUp', 'brake', 'boost'];
const PAD_AXES = ['x', 'y', 'moveX', 'moveY', 'lookX', 'lookY', 'yaw', 'pitch', 'zoom'];
const own = (object, key) => object && Object.hasOwn(object, key);

export function socialAttack(state) {
  if (!state) return false;
  // blockAt is a retained timestamp, not a held button. Allow the scene’s
  // short tap window without making one old block forbid all later speech.
  const blockTap = state.blockAt != null && (!Number.isFinite(state.t) || (state.t >= state.blockAt && state.t - state.blockAt <= 0.09));
  return Boolean(state.ads || state.touchPress || state.pressAt != null || blockTap || state.shot || state.burst
    || ATTACK_QUEUES.some((key) => state[key])
    || [state.keys, state.buttons, state.pad].some((source) => ATTACKS.some((key) => source?.[key])));
}

export function clearSocialInput(state) {
  if (!state) return;
  for (const source of [state.keys, state.buttons]) if (source) for (const key of Object.keys(source)) source[key] = false;
  if (state.stick) { state.stick.x = 0; state.stick.y = 0; }
  for (const key of INPUT_QUEUES) if (own(state, key)) state[key] = typeof state[key] === 'boolean' ? false : null;
  for (const key of ['pressAt', 'blockAt', 'shot', 'burst']) if (own(state, key)) state[key] = null;
  for (const key of ['touchPress', 'ads']) if (own(state, key)) state[key] = false;
  state.jumpPress?.reset();
  const pad = state.pad;
  if (!pad) return;
  // Preserve connection/identity metadata and optional record shape. These
  // are semantic input fields, not the browser's read-only Gamepad object.
  for (const key of PAD_BUTTONS) if (own(pad, key)) pad[key] = false;
  for (const key of PAD_AXES) if (own(pad, key)) pad[key] = 0;
  if (Array.isArray(pad.axes)) pad.axes.fill(0);
  for (const key of ['move', 'look']) if (pad[key]) {
    if (own(pad[key], 'x')) pad[key].x = 0;
    if (own(pad[key], 'y')) pad[key].y = 0;
  }
}

export function createSocialInputGate() {
  const held = new Map(); // physical name -> whether its original press acted
  let blocked = false;
  let stickHeld = false;
  let stickLatched = false;
  return {
    reset() {
      // Blur may swallow physical releases. Forget those names, preserving
      // modal ownership; a still-held keyboard repeat remains rejected.
      held.clear();
      stickHeld = false;
      stickLatched = false;
    },
    block(on) {
      blocked = Boolean(on);
      if (blocked) {
        for (const name of held.keys()) held.set(name, false);
        stickLatched = stickHeld;
      }
    },
    press(name, { repeat = false } = {}) {
      if (typeof name !== 'string' || !name || held.has(name)) return false;
      const accepted = !blocked && !repeat;
      held.set(name, accepted);
      return accepted;
    },
    release(name) {
      const accepted = held.get(name) === true && !blocked;
      held.delete(name);
      return accepted;
    },
    stick(x, y) {
      // An invalid sample is not evidence that a finger was lifted.
      if (!Number.isFinite(x) || !Number.isFinite(y)) return { x: 0, y: 0 };
      stickHeld = x !== 0 || y !== 0;
      if (!stickHeld) stickLatched = false;
      else if (blocked) stickLatched = true;
      return blocked || stickLatched ? { x: 0, y: 0 } : { x, y };
    },
  };
}
