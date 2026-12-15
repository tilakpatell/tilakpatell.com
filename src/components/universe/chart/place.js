// Marks onto a chart's frame: the one door both charts place through (the
// nav map's NavChart.jsx and the flat MiniMap.jsx), on projection.js's view.
// A mark is
//   { id, kind, name, at: [x, y, z], priority, color,
//     levels: ['system' | 'neighbourhood' | 'universe', …],
//     shape?: 'dot' | 'cloud' | 'hole' | 'star' | 'portal' | 'sun' | 'pilot' | 'fight' | 'traffic' | 'event',
//     reach?, pickable?, generated?, pinned? }
// An empty name has no label; ids are unique on a chart. Lane 6b's generated
// places, events, traffic and way back are more marks with their own levels,
// through this door and two options more: `pin` for the way back and the
// places you know past the rim, and `yields` for the generated places, which
// give way to the hand-made core.
// Names are laid out by chartLabels.js, the nav map's own placer, highest
// priority first; a name with no clear side is left off (its dot stays).
// Pure: sector maths through lib/space/address.js.
//
// labelSize(name, fontPx) → [w, h]
// placeMarks(view, marks, frame, { level, keep, pin, yields, over, cover, quiet, text, width, lead, prefer, sidesFor, fontPx, scale, sides, avoid, levels, measure, height, obstacles, dot, gap, radius }) → [{ id, mark, x, y, footX, footY, size, side, dx, dy, lead, edge, depth, under }]
//   keep: ids drawn whatever the level and range, pinned to the rim past
//     it, and named first. pin: the same, but named at its own priority, so
//     it never takes a kept one's room. avoid: the ships, [{ x, y, r }],
//     each a box r px each way (14 unless given) that no name goes on.
//     yields(mark): the marks that give
//     way to the rest (never a kept one): the rest are named first as if
//     they weren't there; `under` says a yielding dot sits under one of
//     their names that cover(mark) allows, or the dot of one that over(mark)
//     allows (every one without them), and such a one is given no name, only
//     the side a hover shows it on; then the other yielding ones are named,
//     clear of all the rest's names and every dot. quiet: ids left unnamed
//     (the nav map's names thinned out): given no side, and no name keeps
//     clear of their dots, but their lights are drawn, so a yielding dot on
//     one is under it all the same. text(mark): the words its name shows,
//     as measure() measures them (its name unless given). width(mark, p): how
//     wide its name's box is, where the chart knows better than measure()
//     (a name set in its own class's type). lead(mark): whether its name may
//     be set off on a leader when no side beside it is free (chartLabels.js);
//     a placed mark's `lead` is then that leader, { x0, y0, x1, y1 } from its
//     middle, or null. prefer: Map(id → side), the side each name had last
//     time, tried first so a name doesn't hop as the chart moves.
//     reach(p): how far off its middle a name stands where that isn't its
//     dot's edge (a caption over a part of space: clear of all of it, while
//     the names inside it take no notice of it), or null.
//     sidesFor(mark): the only sides its name may take, where it has its own
//     (a caption over a part of space: above it or below).
// placeShip(view, ship, frame) → { x, y, angle, edge }
// sectorGrid(view, n) → [{ key, at: [sx, sy, sz], ring, points: [[u, v], …], corner: [u, v] }]
// ringOn(view, centre, radius, n) → [[u, v], …]
// fitRange(focus, marks, pad) → range; miniView(marks) → view
// reveal(view, mark) → a view that shows it

import { SECTOR, sectorAt, sectorCentre, sectorKey } from '../../../lib/space/address';
import { SIDES, placeLabels } from '../chartLabels';
import { CHART, createView, levelOf, project, reachOn, toFrame } from './projection';

// a name's box, in px, before the browser measures it: its letters, and the dot and gap before it
export const labelSize = (name, fontPx) => [name.length * 0.58 * fontPx + 22, Math.max(24, 1.6 * fontPx)];

const byPriority = (keep) => (a, b) => {
  const pa = keep.has(a.mark.id) ? Infinity : a.mark.priority;
  const pb = keep.has(b.mark.id) ? Infinity : b.mark.priority;
  return pb - pa || (a.mark.id < b.mark.id ? -1 : a.mark.id > b.mark.id ? 1 : 0);
};

// a placed mark's dot as a box, in the chart's pixels: its middle ± 8 (the nav map's 16 px dot)
const DOT_HALF = 8;
const dotBox = (p, scale) => ({ x0: p.x * scale - DOT_HALF, y0: p.y * scale - DOT_HALF, x1: p.x * scale + DOT_HALF, y1: p.y * scale + DOT_HALF });
const meets = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
// (a ship in `avoid`, { x, y, r }: a box r px each way that no name goes on, 14 unless it says: the nav map's
// ring and hull are bigger, and NavChart.jsx gives its own)
const SHIP_BOX = 14;

export function placeMarks(view, marks, frame, opts = {}) {
  const { level = levelOf(view.range), fontPx = 11, scale = 1, sides, avoid = [], levels = true, measure = null, height = null, obstacles = [], dot, gap, radius = null, yields = null, over = null, cover = null, text = (mark) => mark.name ?? '', width = null, lead = null, prefer = null, sidesFor = null, reach = null } = opts;
  const keep = new Set((opts.keep ?? []).filter(Boolean));
  const pin = new Set((opts.pin ?? []).filter(Boolean));
  const quiet = new Set(opts.quiet ?? []);
  const loud = (p) => !quiet.has(p.id);
  const out = [];
  for (const mark of marks) {
    const stays = keep.has(mark.id) || pin.has(mark.id);
    if (!stays && levels && !mark.levels.includes(level)) continue;
    const p = project(view, mark.at);
    if (!stays && !p.inside) continue;
    // (in range across but drawn past the rim, far above or below: held at the rim, on its stem)
    const at = toFrame(frame, [p.u, p.v], { pin: stays || p.inside });
    const foot = toFrame(frame, p.foot, { pin: stays || p.inside });
    // (a mark pinned from off the chart stands on no stem: its foot is off the chart too)
    const footAt = at.edge && foot.edge ? at : foot;
    out.push({ id: mark.id, mark, x: at.x, y: at.y, footX: footAt.x, footY: footAt.y, size: reachOn(view, mark.at, mark.reach ?? 0) * frame.r, side: null, dx: 0, dy: 0, lead: null, edge: at.edge, depth: p.depth, under: false });
  }
  const h = height ?? labelSize('', fontPx)[1];
  const ships = avoid.map(({ x, y, r = SHIP_BOX }) => ({ x0: (x - r) * scale, y0: (y - r) * scale, x1: (x + r) * scale, y1: (y + r) * scale }));
  const settings = {
    size: frame.w * scale,
    measure: measure ?? ((t) => labelSize(t, fontPx)[0]),
    height: h,
    ...(dot === undefined ? {} : { dot }),
    ...(gap === undefined ? {} : { gap }),
    ...(frame.shape === 'box' ? { box: { x0: 0, y0: 0, x1: frame.w * scale, y1: frame.h * scale } } : {}),
    ...(sides ? { sides } : {}),
  };
  // (`radius(p)`: how far a mark is drawn from its middle, where that's more than a dot: its name stands clear of it)
  // (the side a name had last time first, where it's one of the sides beside a dot: a name on a leader finds its own way)
  const sidesOf = (p) => {
    const own = sidesFor?.(p.mark);
    if (own) return own;
    const had = prefer?.get(p.id);
    const all = sides ?? SIDES;
    return had && all.includes(had) && all[0] !== had ? [had, ...all.filter((s) => s !== had)] : null;
  };
  const item = (p, label = true) => {
    const own = label ? sidesOf(p) : null;
    return { id: p.id, x: p.x * scale, y: p.y * scale, text: text(p.mark), ...(radius ? { r: radius(p) * scale } : {}), ...(reach && reach(p) !== null ? { reach: reach(p) * scale } : {}), ...(width ? { w: width(p.mark, p) * scale } : {}), ...(label && lead?.(p.mark) ? { lead: true } : {}), ...(own ? { sides: own } : {}), ...(label ? {} : { label: false }) };
  };
  // the names, highest priority first, clear of one another, of every dot and of the ship
  // (`hidden`: named marks given only the side a hover shows their name on)
  const name = (named, dots, more, hidden = []) => {
    const sideOf = placeLabels([...named.map((p) => item(p)), ...hidden.map((p) => item(p, false)), ...dots.map((p) => ({ ...item(p, false), text: '' }))], { ...settings, obstacles: [...ships, ...obstacles, ...more] });
    for (const p of [...named, ...hidden]) {
      const l = sideOf.get(p.id);
      if (!l) continue;
      p.dx = l.dx;
      p.dy = l.dy;
      p.side = l.off ? null : l.side;
      p.lead = l.off ? null : (l.lead ?? null);
    }
    return sideOf;
  };
  const gives = yields ? out.filter((p) => !keep.has(p.id) && yields(p.mark)) : [];
  if (!gives.length) {
    name(out.filter((p) => p.mark.name && loud(p)).sort(byPriority(keep)), out.filter((p) => !p.mark.name), []);
    return out;
  }
  // Two passes, not one with the yielding marks ranked lower: in one, their
  // dots are among the items from the start, and every name keeps clear of
  // every dot, so a crowd of them round a hand-made place takes the sides its
  // name had. So the rest are named first as if they weren't there...
  const giving = new Set(gives);
  const rest = out.filter((p) => !giving.has(p));
  const sideOf = name(rest.filter((p) => p.mark.name && loud(p)).sort(byPriority(keep)), rest.filter((p) => !p.mark.name), []);
  const boxes = [];
  const hides = []; // (the rest's names `cover` allows, and the dots of those `over` allows, a quiet one's too: its light is drawn)
  for (const p of rest) {
    const l = p.mark.name && loud(p) ? sideOf.get(p.id) : null;
    const box = l && !l.off ? { x0: p.x * scale + l.dx, y0: p.y * scale + l.dy, x1: p.x * scale + l.dx + l.w, y1: p.y * scale + l.dy + l.h } : null;
    if (box) {
      boxes.push(box);
      if (!cover || cover(p.mark)) hides.push(box);
    }
    if (!over || over(p.mark)) hides.push(dotBox(p, scale));
  }
  // ...a yielding dot on one of those names or dots is under it (the nav map hides it till it's hovered)...
  for (const p of gives) {
    const b = dotBox(p, scale);
    p.under = hides.some((o) => meets(b, o));
  }
  // ...then the yielding ones, clear of the rest's names and every other dot. One under the rest is
  // given no name (it would take room unseen), only the side a hover shows it on.
  const shown = gives.filter((p) => p.mark.name && !p.under && loud(p)).sort(byPriority(keep));
  const hidden = gives.filter((p) => p.mark.name && p.under && loud(p));
  name(shown, [...rest.filter(loud), ...gives.filter((p) => !p.mark.name)], boxes, hidden);
  return out;
}

export function placeShip(view, ship, frame) {
  const p = project(view, [ship.x, ship.y ?? view.focus[1], ship.z]);
  const at = toFrame(frame, [p.u, p.v], { pin: true });
  const h = Number.isFinite(ship.heading) ? ship.heading : 0;
  // the nose, (−sin h, −cos h) in x and z (ship.js: heading 0 is −z), turned and tilted with the chart
  const nx = -Math.sin(h);
  const nz = -Math.cos(h);
  const c = Math.cos(view.yaw);
  const s = Math.sin(view.yaw);
  const a = nx * c - nz * s;
  const b = (nx * s + nz * c) * Math.cos(view.pitch);
  return { x: at.x, y: at.y, angle: (Math.atan2(b, a) * 180) / Math.PI + 0, edge: at.edge };
}

// The sectors round the focus's, on its layer, outlined at its height:
// `ring` is how many sectors out from the focus's each is (the chart fades
// them out with it, so the grid reads as going on past what's drawn).
const EDGE_POINTS = 12;
export function sectorGrid(view, n) {
  const [sx, sy, sz] = sectorAt(...view.focus);
  const y = view.focus[1];
  const half = SECTOR / 2;
  const out = [];
  for (let i = -n; i <= n; i++)
    for (let j = -n; j <= n; j++) {
      const [cx, , cz] = sectorCentre(sx + i, sy, sz + j);
      const corners = [
        [cx - half, cz - half],
        [cx + half, cz - half],
        [cx + half, cz + half],
        [cx - half, cz + half],
      ];
      const points = [];
      for (let e = 0; e < 4; e++) {
        const [x0, z0] = corners[e];
        const [x1, z1] = corners[(e + 1) % 4];
        for (let k = 0; k < EDGE_POINTS - 1; k++) {
          const t = k / (EDGE_POINTS - 1);
          const p = project(view, [x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t]);
          points.push([p.u, p.v]);
        }
      }
      points.push(points[0]);
      const corner = project(view, [cx - half * 0.94, y, cz - half * 0.94]);
      out.push({ key: sectorKey(sx + i, sy, sz + j), at: [sx + i, sy, sz + j], ring: Math.max(Math.abs(i), Math.abs(j)), points, corner: [corner.u, corner.v] });
    }
  return out;
}

export function ringOn(view, centre, radius, n = 64) {
  const out = [];
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * Math.PI * 2;
    const p = project(view, [centre[0] + Math.cos(a) * radius, centre[1], centre[2] + Math.sin(a) * radius]);
    out.push([p.u, p.v]);
  }
  return out;
}

export function fitRange(focus, marks, pad = 1.05) {
  let far = 0;
  for (const m of marks) far = Math.max(far, Math.hypot(m.at[0] - focus[0], m.at[1] - focus[1], m.at[2] - focus[2]));
  return Math.min(CHART.range.max, Math.max(CHART.range.min, far * pad));
}

export const miniView = (marks) => createView({ focus: [0, 0, 0], range: fitRange([0, 0, 0], marks), pitch: CHART.miniPitch });

export function reveal(view, mark) {
  let next = view.solar && !mark.solar ? { ...view, solar: false } : view;
  const ids = CHART.levels.map((l) => l.id);
  const here = ids.indexOf(levelOf(view.range));
  if (mark.levels?.length && !mark.levels.includes(ids[here])) {
    const allowed = mark.levels.map((l) => ids.indexOf(l)).filter((i) => i >= 0);
    const to = allowed.reduce((best, i) => (Math.abs(i - here) < Math.abs(best - here) ? i : best), allowed[0]);
    const range = to < here ? CHART.levels[to].upTo * 0.9 : CHART.levels[to - 1].upTo * 1.2;
    next = { ...next, range: Math.min(CHART.range.max, Math.max(CHART.range.min, range)) };
  }
  const f = next.focus;
  if (Math.hypot(mark.at[0] - f[0], mark.at[2] - f[2]) > 0.9 * next.range) next = { ...next, focus: [mark.at[0], f[1], mark.at[2]], follow: false };
  return next;
}
