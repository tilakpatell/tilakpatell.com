// Where each name goes on the nav map's chart (NavMap.jsx). A name sits
// beside its dot, on the first of eight sides that's clear of every name
// placed before it, of every dot and of the chart's own buttons, and inside
// the chart's circle (it clips the rest). The places that matter most go
// first. A name with no clear side is left off: its dot stays, and the name
// shows over the others on a hover, a focus or a pick, on the first side
// that's inside the circle.
// A name that may be set off (`lead`: the nav map's hand-made places) is not
// left off while there's room further out: it's tried along a fan of
// directions pointing away from the dots crowding it, at each of LEADS'
// distances, and joined to its dot by a leader, the way an atlas names a
// cluster of islands. So the six stations round the sun are six names, not
// the two that had a side free.
// Pure: sizes in pixels, and `measure(text)` says how wide a name's box is
// (the browser's own text measure in NavMap.jsx, a guess in the tests).

// the sides tried, in a map-maker's order: beside the dot first (right,
// then left), then off its corners, then straight above and below it
export const SIDES = ['right', 'left', 'upright', 'downright', 'upleft', 'downleft', 'up', 'down'];

// where a name's box goes for a side: its top-left, from the dot's middle
// (`r` the dot's radius, `gap` the room between dot and name)
export function boxAt(side, w, h, r, gap) {
  const c = r * 0.75; // (off a corner: round the dot's edge, just clear of it)
  switch (side) {
    case 'right':
      return [r + gap, -h / 2];
    case 'left':
      return [-r - gap - w, -h / 2];
    case 'upright':
      return [c, -c - h];
    case 'downright':
      return [c, c];
    case 'upleft':
      return [-c - w, -c - h];
    case 'downleft':
      return [-c - w, c];
    case 'up':
      return [-w / 2, -r - gap - h];
    default:
      return [-w / 2, r + gap];
  }
}

// how far off its dot's edge a name on a leader may stand, nearest first, and the directions tried at each: the
// way out of the crowd first, then fanning to either side of it, in radians
export const LEADS = [14, 28, 46, 68, 94];
const FAN = [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.85, -1.85, 2.4, -2.4, Math.PI];
const CROWD = 150; // (px: the dots nearer than this push a led name away from them)
// the way out of the crowd round an item: away from every dot near it, the nearer the stronger (a unit vector)
function awayFrom(it, items) {
  let ax = 0;
  let ay = 0;
  for (const o of items) {
    if (o === it) continue;
    const dx = it.x - o.x;
    const dy = it.y - o.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.5 || d > CROWD) continue;
    ax += dx / (d * d);
    ay += dy / (d * d);
  }
  const len = Math.hypot(ax, ay);
  return len > 1e-9 ? [ax / len, ay / len] : [0.94, -0.34]; // (alone: up and to the right, where a name is read first)
}
// a name's box set off `d` px from the edge of its dot along (ux, uy): its nearest point on that line is r + d out
function ledBox(it, w, h, r, d, ux, uy) {
  const half = Math.min(Math.abs(ux) > 1e-6 ? w / 2 / Math.abs(ux) : Infinity, Math.abs(uy) > 1e-6 ? h / 2 / Math.abs(uy) : Infinity);
  const t = r + d + half;
  const cx = it.x + ux * t;
  const cy = it.y + uy * t;
  return { x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2 };
}
const within = (b, x, y) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1;

const overlaps = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
// a box and a dot (a circle) touch
const touches = (b, x, y, r) => Math.hypot(x - Math.max(b.x0, Math.min(x, b.x1)), y - Math.max(b.y0, Math.min(y, b.y1))) < r;
// every corner of a box inside the circle
const insideCircle = (b, cx, cy, R) => [b.x0, b.x1].every((x) => [b.y0, b.y1].every((y) => Math.hypot(x - cx, y - cy) <= R));

// items: [{ id, x, y, text, r?, reach?, w?, h?, label?, sides?, force?, lead? }] in order of importance, x and y the
// dot's middle in the chart's pixels; `label: false` (a place filtered out)
// is never placed, only given a spot for its hover. size: the chart's width
// (it's square); its circle is `size / 2 - inset` round the middle.
// obstacles: [{ x0, y0, x1, y1 }], boxes no name may cover. box: a frame
// that's a box rather than the circle ({ x0, y0, x1, y1 }: the mini-map's);
// sides: the sides to try, in order (SIDES unless given). A forced label
// stays visible in a box when every side is blocked (for keyboard focus).
// Returns a Map of id → { side, dx, dy, w, h, off, lead? }: the box's top-left from
// the dot's middle, its size, and whether it's left off. A name set off on a
// leader has side 'lead' and lead: { x0, y0, x1, y1 }, its leader from the
// dot's edge to the name, from the dot's middle. `leads`: the distances
// tried (LEADS unless given).
export function placeLabels(items, { size, measure, height = 18, gap = 3, dot = 6, inset = 2, room = 2, obstacles = [], box = null, sides = SIDES, leads = LEADS } = {}) {
  const cx = size / 2;
  const cy = size / 2;
  const R = size / 2 - inset;
  const placed = [...obstacles];
  const out = new Map();
  const outside = (b) => (box ? b.x0 < box.x0 || b.x1 > box.x1 || b.y0 < box.y0 || b.y1 > box.y1 : !insideCircle(b, cx, cy, R));
  // a name's place on a leader: the nearest of `leads`, the way nearest straight away from the crowd, that's clear
  function led(it, w, h, r) {
    const [ax, ay] = awayFrom(it, items);
    const base = Math.atan2(ay, ax);
    for (const d of leads) {
      for (const turn of FAN) {
        const ux = Math.cos(base + turn);
        const uy = Math.sin(base + turn);
        const b = ledBox(it, w, h, r, d, ux, uy);
        if (outside(b)) continue;
        const grown = { x0: b.x0 - room, y0: b.y0 - room, x1: b.x1 + room, y1: b.y1 + room };
        if (placed.some((p) => overlaps(grown, p))) continue;
        if (items.some((o) => o !== it && touches(grown, o.x, o.y, o.r ?? dot))) continue;
        // (its leader crosses no name already down, and no other dot)
        const lead = { x0: ux * (r + 1), y0: uy * (r + 1), x1: ux * (r + d), y1: uy * (r + d) };
        const crossed = [0.25, 0.5, 0.75].some((k) => {
          const lx = it.x + lead.x0 + (lead.x1 - lead.x0) * k;
          const ly = it.y + lead.y0 + (lead.y1 - lead.y0) * k;
          return placed.some((p) => within(p, lx, ly)) || items.some((o) => o !== it && Math.hypot(o.x - lx, o.y - ly) < (o.r ?? dot));
        });
        if (!crossed) return { side: 'lead', dx: b.x0 - it.x, dy: b.y0 - it.y, box: b, lead };
      }
    }
    return null;
  }
  for (const it of items) {
    const w = it.w ?? measure(it.text);
    const h = it.h ?? height;
    const r = it.reach ?? it.r ?? dot; // (how far off its middle its name stands: its dot's edge, or `reach` where it stands for more than a dot)
    let first = null; // (the first side inside the circle: where a name left off shows)
    let best = null;
    for (const side of it.sides ?? sides) {
      const [dx, dy] = boxAt(side, w, h, r, gap);
      const b = { x0: it.x + dx, y0: it.y + dy, x1: it.x + dx + w, y1: it.y + dy + h };
      if (outside(b)) continue;
      first ??= { side, dx, dy };
      if (it.label === false) break;
      const grown = { x0: b.x0 - room, y0: b.y0 - room, x1: b.x1 + room, y1: b.y1 + room };
      if (placed.some((p) => overlaps(grown, p))) continue;
      if (items.some((o) => o !== it && touches(grown, o.x, o.y, o.r ?? dot))) continue;
      best = { side, dx, dy, box: b };
      break;
    }
    // no side beside it: further out, on a leader, where it may be
    if (!best && it.lead && it.label !== false) best = led(it, w, h, r);
    const f = first ?? { side: 'right', dx: r + gap, dy: -h / 2 };
    if (!best && it.force && it.label !== false && box && w <= box.x1 - box.x0 && h <= box.y1 - box.y0) {
      const x0 = Math.max(box.x0, Math.min(it.x + f.dx, box.x1 - w));
      const y0 = Math.max(box.y0, Math.min(it.y + f.dy, box.y1 - h));
      best = { side: f.side, dx: x0 - it.x, dy: y0 - it.y, box: { x0, y0, x1: x0 + w, y1: y0 + h } };
    }
    if (best) {
      placed.push(best.box);
      out.set(it.id, { side: best.side, dx: best.dx, dy: best.dy, w, h, off: false, ...(best.lead ? { lead: best.lead } : {}) });
    } else {
      out.set(it.id, { side: f.side, dx: f.dx, dy: f.dy, w, h, off: true });
    }
  }
  return out;
}
