// Directional controller focus, independent of DOM: choose the nearest item
// in the requested half-plane, favouring those along the same row or column.
export function nextFocus(boxes, current, direction) {
  if (!boxes.length) return -1;
  if (current < 0 || current >= boxes.length) return 0;
  const from = boxes[current];
  const horizontal = direction === 'left' || direction === 'right';
  const sign = direction === 'left' || direction === 'up' ? -1 : 1;
  const center = (b) => ({ x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 });
  const a = center(from);
  let best = -1;
  let distance = Infinity;
  boxes.forEach((box, i) => {
    if (i === current) return;
    const b = center(box);
    const forward = sign * (horizontal ? b.x - a.x : b.y - a.y);
    if (forward <= 1) return;
    const cross = Math.abs(horizontal ? b.y - a.y : b.x - a.x);
    const score = forward + cross * 2;
    if (score < distance) { distance = score; best = i; }
  });
  return best;
}

// Axes use a larger threshold than the gameplay dead zone to avoid drift.
export function navDirection(pad) {
  if (!pad) return null;
  if (pad.up) return 'up';
  if (pad.down) return 'down';
  if (pad.left) return 'left';
  if (pad.right) return 'right';
  const x = pad.lx || 0, y = pad.ly || 0;
  if (Math.max(Math.abs(x), Math.abs(y)) < 0.6) return null;
  return Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : (y < 0 ? 'up' : 'down');
}

// A held control must not follow the player into a new page or dialog, or
// act in a window that has just regained focus. Each owner gets fresh edges
// only after held buttons and displaced sticks have returned to rest.
export function createPadNavigationState() {
  let owner = null, before = null, direction = null, due = 0;
  let buttons = new Set(), stickBlocked = false, scrollBlocked = false;
  return (pad, root, now) => {
    if (!pad || !root) {
      owner = before = direction = null;
      buttons.clear();
      stickBlocked = scrollBlocked = false;
      due = 0;
      return { pressed: {}, direction: null, move: false, scroll: 0 };
    }
    const rawDirection = navDirection(pad);
    if (root !== owner || !before || pad.index !== before.index) {
      owner = root;
      before = pad;
      direction = null;
      due = 0;
      buttons = new Set(Object.keys(pad).filter((key) => typeof pad[key] === 'boolean' && pad[key]));
      stickBlocked = Boolean(rawDirection);
      scrollBlocked = Math.abs(pad.ry || 0) > 0.3;
      return { pressed: {}, direction: null, move: false, scroll: 0 };
    }
    for (const key of buttons) if (!pad[key]) buttons.delete(key);
    const pressed = {};
    for (const key of Object.keys(pad)) if (typeof pad[key] === 'boolean' && pad[key] && !before[key] && !buttons.has(key)) pressed[key] = true;
    before = pad;
    if (!rawDirection) stickBlocked = false;
    if (Math.abs(pad.ry || 0) <= 0.3) scrollBlocked = false;
    const next = stickBlocked ? null : rawDirection;
    const move = Boolean(next && (next !== direction || now >= due));
    if (move) due = now + (next === direction ? 140 : 380);
    direction = next;
    return { pressed, direction: next, move, scroll: scrollBlocked ? 0 : (pad.ry || 0) };
  };
}
