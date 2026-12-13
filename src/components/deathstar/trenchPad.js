// The trench owns its controller only while the game has focus. Controls
// held through a dialog, focus change or reconnect must return to rest first.
const BUTTONS = ['a', 'x', 'rt', 'start', 'left', 'right', 'up', 'down'];
const EMPTY = Object.freeze({ x: 0, y: 0, fire: false, torpedo: false, computer: false, pause: false });

export function createTrenchPad() {
  let before = null;
  let activeBefore = false;
  let stickBlocked = false;
  const held = new Set();
  return (pad, active) => {
    if (!pad) {
      before = null;
      activeBefore = false;
      held.clear();
      stickBlocked = false;
      return EMPTY;
    }
    if (!active || !activeBefore || !before || pad.index !== before.index) {
      for (const key of BUTTONS) if (pad[key]) held.add(key);
      stickBlocked ||= Boolean(pad.lx || pad.ly);
      before = pad;
      activeBefore = Boolean(active);
      return EMPTY;
    }
    activeBefore = true;
    for (const key of held) if (!pad[key]) held.delete(key);
    if (!pad.lx && !pad.ly) stickBlocked = false;
    const down = (key) => Boolean(pad[key] && !held.has(key));
    const tap = (key) => down(key) && !before[key];
    const stickX = stickBlocked ? 0 : (pad.lx || 0);
    const stickY = stickBlocked ? 0 : (pad.ly || 0);
    const answer = {
      x: stickX || (Number(down('right')) - Number(down('left'))),
      y: -stickY || (Number(down('up')) - Number(down('down'))),
      fire: down('rt'), torpedo: tap('a'), computer: tap('x'), pause: tap('start'),
    };
    before = pad;
    return answer;
  };
}
