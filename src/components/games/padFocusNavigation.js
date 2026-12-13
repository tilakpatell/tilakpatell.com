// Directional controller focus, independent of DOM: choose the nearest item
// in the requested half-plane. Up or down goes to the next row that way (the
// nearest band of controls past this one's edge), and in it to the one
// nearest across, one overlapping first; left or right takes one in the same
// row before any off it, by its distance along plus twice its distance
// across. At a row's end, left or right goes to the nearest control wholly
// past its edge within 45° that way (a column beside it), else round the row
// to its far end, else it stays (a tab far up and over isn't right of a
// list's row); up or down with nothing that way stays (−1).
const overlaps = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > 0.5;
const LINED = 1e6; // (one in the same row before any off it)
const BAND = 8; // px: a row's controls a little out of line are still the row
// Up (sign −1) or down (+1): the next row's controls, those whose near edge
// is within BAND (or half this one's height) of the nearest, and of them the
// one nearest across (none across when they overlap), the nearer row first
function nextRow(boxes, current, sign) {
  const from = boxes[current];
  const mid = (from.top + from.bottom) / 2;
  const cx = (from.left + from.right) / 2;
  let least = Infinity;
  const gaps = boxes.map((b, i) => {
    if (i === current || sign * ((b.top + b.bottom) / 2 - mid) <= 1) return Infinity;
    const gap = Math.max(0, sign > 0 ? b.top - from.bottom : from.top - b.bottom);
    least = Math.min(least, gap);
    return gap;
  });
  if (least === Infinity) return -1;
  const band = least + Math.max(BAND, (from.bottom - from.top) / 2);
  let best = -1;
  let bestAt = Infinity;
  gaps.forEach((gap, i) => {
    if (gap > band) return;
    const b = boxes[i];
    const across = overlaps(from.left, from.right, b.left, b.right) ? 0 : Math.abs((b.left + b.right) / 2 - cx);
    const at = across * 1e3 + gap;
    if (at < bestAt) { bestAt = at; best = i; }
  });
  return best;
}
export function nextFocus(boxes, current, direction) {
  if (!boxes.length) return -1;
  if (current < 0 || current >= boxes.length) return 0;
  const from = boxes[current];
  const horizontal = direction === 'left' || direction === 'right';
  const sign = direction === 'left' || direction === 'up' ? -1 : 1;
  const center = (b) => ({ x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 });
  const inRow = (b) => overlaps(from.top, from.bottom, b.top, b.bottom);
  const a = center(from);
  let best = -1;
  let distance = Infinity;
  let cone = -1; // (left or right, off the row: the best at least as far along as across)
  let coneAt = Infinity;
  boxes.forEach((box, i) => {
    if (i === current) return;
    const b = center(box);
    const forward = sign * (horizontal ? b.x - a.x : b.y - a.y);
    if (forward <= 1) return;
    const lined = horizontal ? inRow(box) : overlaps(from.left, from.right, box.left, box.right);
    const cross = lined ? 0 : Math.abs(horizontal ? b.y - a.y : b.x - a.x);
    const score = (lined ? 0 : LINED) + forward + cross * 2;
    if (score < distance) { distance = score; best = i; }
    const past = sign > 0 ? box.left >= from.right - 1 : box.right <= from.left + 1; // (wholly past its edge: a wide row's middle is no measure)
    if (horizontal && !lined && past && forward >= cross && score < coneAt) { coneAt = score; cone = i; }
  });
  if (!horizontal) return nextRow(boxes, current, sign);
  if (best >= 0 && distance < LINED) return best;
  // (at the row's end: a control wholly past its edge within 45° that way first, a column beside it)
  if (cone >= 0) return cone;
  // (else round to the one in the row furthest the other way)
  let far = -1;
  let farAt = 1;
  boxes.forEach((box, i) => {
    if (i === current || !inRow(box)) return;
    const back = sign * (a.x - center(box).x);
    if (back > farAt) { farAt = back; far = i; }
  });
  return far;
}

// A bumper on a tabbed dialog: the tab `by` along from the selected one
// (`at`, −1 with none), round the ends; −1 with fewer than two tabs.
export function tabStep(n, at, by) {
  if (!(n > 1) || !by) return -1;
  const from = at >= 0 && at < n ? at : by > 0 ? -1 : 0;
  return (((from + by) % n) + n) % n;
}

// B in a dialog: the way back marked in it (`data-pad-back`) that was drawn
// last, the innermost (a record's Back over the page that opened it), or
// null, for Escape to the dialog.
export const backOf = (marked) => (marked?.length ? marked[marked.length - 1] : null);

// Where a move starts when focus has fallen out of a dialog (a control it
// pressed was taken away as it drew again): the tab panel's first control,
// else the selected tab, else the first (indexes into `list`; −1 with none).
export function restartAt({ panelFirst = -1, selectedTab = -1, count = 0 }) {
  if (panelFirst >= 0) return panelFirst;
  if (selectedTab >= 0) return selectedTab;
  return count > 0 ? 0 : -1;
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
