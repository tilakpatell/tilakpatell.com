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
