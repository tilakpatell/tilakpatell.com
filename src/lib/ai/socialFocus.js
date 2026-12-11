// The world supplies the identity of a currently reachable actor. A hold
// belongs to that actor until release. Losing them cannot address a neighbour.
export function socialHint(pad, locked) {
  const ps = pad.family === 'playstation';
  if (locked) return ps ? 'Cross Talk / Square Greet / Triangle Challenge' : 'A Talk / X Greet / Y Challenge';
  return ps ? 'Hold L2 to focus' : 'Hold LT to focus';
}

const idle = Object.freeze({ target: null, action: null, owns: false });
const draining = Object.freeze({ ...idle, owns: true });

export function createSocialFocus() {
  let target = null;
  let previous = null;
  let waitForRest = true;
  let captured = false;
  let index;
  function reset() {
    // An owned chord can outlive a dialog, focus loss or reconnect.
    // Preserve suppression until a neutral reading from the new owner.
    previous = null;
    waitForRest = true;
    target = null;
  }
  return {
    reset,
    step(pad, candidateId, eligible = true) {
      if (!eligible || !pad) {
        reset();
        return idle;
      }
      if (pad.index !== index) reset();
      index = pad.index;
      const held = Boolean(pad.lt || pad.ltv >= 0.5);
      const buttons = held || pad.a || pad.x || pad.y || pad.rt || pad.rtv >= 0.5;
      if (!buttons) {
        captured = false;
        waitForRest = false;
      }
      const before = previous;
      previous = pad;
      if (waitForRest) return captured ? draining : idle;
      if (!held) {
        target = null;
        if (captured) waitForRest = true;
        return captured ? draining : idle;
      }
      if (target !== null && candidateId !== target) {
        target = null;
        waitForRest = true;
        return draining;
      }
      if (target === null && !(before?.lt || before?.ltv >= 0.5)) target = candidateId ?? null;
      if (target === null) return idle;
      captured = true;
      const action = pad.a && !before?.a ? 'talk' : pad.x && !before?.x ? 'greet' : pad.y && !before?.y ? 'challenge' : null;
      return { target, action, owns: true };
    },
  };
}
