// Translate the runtime's gamepad snapshot into the Hogwarts actions that
// already accept keys. No DOM events are forged: the world gets these names
// only in its own step, and a dialog can keep the pad for itself.
const BUTTONS = {
  a: 'KeyE', b: 'Escape', x: 'Space', y: 'KeyB',
  lt: 'ShiftLeft', rt: 'KeyF', l3: 'KeyV', down: 'KeyC',
  left: 'Digit1', up: 'Digit2', right: 'Digit3', start: 'Escape',
};
const LOOK_PIXELS_PER_SECOND = 625;

// Remember controls held over a dialog or focus change. They must return to
// rest before they can act in the world again, even if the dialog vanishes
// before the player lets go of the button that closed it.
export function createHogwartsPad() {
  const held = new Set();
  let left = false;
  let right = false;
  return (input, dt, blocked = false) => {
    const p = input?.pad;
    if (!p) {
      held.clear();
      left = right = false;
      return hogwartsPad(input, dt, blocked);
    }
    const buttons = [...Object.keys(BUTTONS), 'lb', 'rb'];
    if (blocked) {
      for (const button of buttons) if (p[button]) held.add(button);
      left ||= Boolean(p.lx || p.ly);
      right ||= Boolean(p.rx || p.ry);
      return hogwartsPad(input, dt, true);
    }
    const safe = { ...p };
    const tapped = { ...input.tapped };
    for (const button of held) {
      if (!p[button]) held.delete(button);
      else { safe[button] = false; delete tapped[button]; }
    }
    if (left) {
      if (!p.lx && !p.ly) left = false;
      else safe.lx = safe.ly = 0;
    }
    if (right) {
      if (!p.rx && !p.ry) right = false;
      else safe.rx = safe.ry = 0;
    }
    return hogwartsPad({ ...input, pad: safe, tapped }, dt);
  };
}

export function hogwartsPad(input, dt, blocked = false) {
  const p = input?.pad;
  if (blocked && input) {
    const quiet = { ...input, keys: new Set(), pressed: new Set(), action: () => false, pointer: { ...input.pointer, down: false, drag: null } };
    return { input: quiet, stick: null, previous: false, next: false };
  }
  if (!p) return { input, stick: null, previous: false, next: false };
  const keys = new Set(input.keys);
  const pressed = new Set(input.pressed);
  for (const [button, code] of Object.entries(BUTTONS)) {
    if (p[button]) keys.add(code);
    if (input.tapped?.[button]) pressed.add(code);
  }
  const keyboardAction = input.action;
  const action = (name) => Boolean(keyboardAction?.(name)) ||
    (name === 'act' && p.a) || (name === 'run' && p.lt) ||
    (name === 'rise' && p.x) || (name === 'sink' && p.down);
  const old = input.pointer?.drag;
  const dx = (old?.dx ?? 0) + (p.rx ?? 0) * dt * LOOK_PIXELS_PER_SECOND;
  const dy = (old?.dy ?? 0) + (p.ry ?? 0) * dt * LOOK_PIXELS_PER_SECOND;
  const pointer = { ...input.pointer, drag: dx || dy ? { dx, dy } : null };
  return { input: { ...input, keys, pressed, action, pointer }, stick: { x: p.lx ?? 0, y: p.ly ?? 0 }, previous: Boolean(input.tapped?.lb), next: Boolean(input.tapped?.rb) };
}
