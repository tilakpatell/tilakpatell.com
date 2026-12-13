// The handheld takes a standard controller by physical position. The left
// stick joins its cross, and View/Share is Select. The stick has already
// passed through the shared gamepad dead zone; a higher threshold keeps a
// resting stick from changing direction in the games.
export const GB_BUTTONS = ['up', 'down', 'left', 'right', 'a', 'b', 'start', 'select'];

export function gameBoyButtons(pad) {
  return {
    up: Boolean(pad?.up || pad?.ly < -0.6),
    down: Boolean(pad?.down || pad?.ly > 0.6),
    left: Boolean(pad?.left || pad?.lx < -0.6),
    right: Boolean(pad?.right || pad?.lx > 0.6),
    a: Boolean(pad?.a), b: Boolean(pad?.b),
    start: Boolean(pad?.start), select: Boolean(pad?.back),
  };
}

// Buttons held when control enters or returns after a dialog are ignored
// until released, so the press used to open the handheld cannot start a game.
export function createGameBoyPad() {
  const latch = new Set();
  let blocked = true;
  return (pad, active) => {
    const current = gameBoyButtons(pad);
    if (!active) {
      blocked = true;
      for (const key of GB_BUTTONS) if (current[key]) latch.add(key);
      return gameBoyButtons(null);
    }
    if (blocked) {
      for (const key of GB_BUTTONS) if (current[key]) latch.add(key);
      blocked = false;
    }
    for (const key of latch) {
      if (!current[key]) latch.delete(key);
      else current[key] = false;
    }
    return current;
  };
}
