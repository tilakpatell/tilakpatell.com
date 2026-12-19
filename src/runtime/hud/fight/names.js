// Names at places (docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md, §3.2 and §4.1; agreed with the space
// stations' and the game UX lanes on #3001, 7800624613): navigation while it is calm, for the flight HUD and a
// station's approach. A name stands at its place when that is in the frame, and at the frame's edge on its bearing when
// it is not, set in from the safe area. Few, and never in each other's way: at most one within 80 units of the sight
// (the picked one), at most six at once (the picked first, then the nearest), none in a fight and above, and of two
// that would overlap the lesser yields. It gives places and marks; the page writes the words (fight.css's
// .fight-word) through refs. Pure.
//
//   row: { id, name, at: [x, y] | null, bearing (degrees, 0 up, clockwise; when out of frame), picked, docks, range }
//   → [{ id, name, at, edge, text: [x, y], align: 'left' | 'right', mark: strokes about `at` }]
import { LOOK } from './look.js';

export const NAMES = Object.freeze({ near: 80, most: 6, inset: 24, mark: 4 });
const QUIET = new Set(['fight', 'critical', 'down']);
// (a name's box, for who yields: the label's size and the house sans's average width)
const box = (n, u) => {
  const w = n.name.length * LOOK.type.label * 0.56 * u + 12 * u;
  const h = LOOK.type.label * 1.4 * u;
  const x = n.align === 'right' ? n.text[0] - w : n.text[0];
  return [x, n.text[1] - h / 2, x + w, n.text[1] + h / 2];
};
const crosses = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

// where a bearing meets the frame, set in by the safe area and the inset
const edgeAt = (bearing, { w, h, safe }, u) => {
  const left = safe.left + NAMES.inset * u;
  const right = w - safe.right - NAMES.inset * u;
  const top = safe.top + NAMES.inset * u;
  const bottom = h - safe.bottom - NAMES.inset * u;
  const [cx, cy] = [(left + right) / 2, (top + bottom) / 2];
  const dx = Math.sin((bearing * Math.PI) / 180);
  const dy = -Math.cos((bearing * Math.PI) / 180);
  const k = Math.min(
    Math.abs(dx) > 1e-9 ? (dx > 0 ? right - cx : cx - left) / Math.abs(dx) : Infinity,
    Math.abs(dy) > 1e-9 ? (dy > 0 ? bottom - cy : cy - top) / Math.abs(dy) : Infinity,
  );
  return [cx + dx * k, cy + dy * k];
};

// a place's mark: a small diamond, or a bracket open toward you for a place that docks; at the edge, a chevron on
// the bearing
const markOf = (row, edge) => {
  const m = NAMES.mark;
  if (edge) {
    const b = (row.bearing * Math.PI) / 180;
    const p = (r, a) => [r * Math.sin(b + a), -r * Math.cos(b + a)];
    return [{ role: 'ink', w: LOOK.line, run: [p(m, -2.4), p(m, 0), p(m, 2.4)] }];
  }
  if (row.docks)
    return [
      {
        role: 'ink',
        w: LOOK.line,
        run: [
          [-m, -m],
          [-m, m],
          [m, m],
          [m, -m],
        ],
      },
    ];
  return [
    {
      role: 'ink',
      w: LOOK.line,
      run: [
        [0, -m],
        [m, 0],
        [0, m],
        [-m, 0],
        [0, -m],
      ],
    },
  ];
};

export const namesOf = (list, { view, sight, state, u = 1 }) => {
  if (QUIET.has(state)) return [];
  const placed = list.map((row) => {
    const edge = !row.at;
    const at = edge ? edgeAt(row.bearing ?? 0, view, u) : row.at;
    // the name beside its mark, toward the frame's middle when it stands at the edge
    const right = edge && at[0] > view.w / 2;
    const text = [at[0] + (right ? -1 : 1) * (NAMES.mark + 6) * u, at[1]];
    return {
      id: row.id,
      name: row.name,
      at,
      edge,
      text,
      align: right ? 'right' : 'left',
      mark: markOf(row, edge),
      row,
    };
  });
  // the picked first, then the nearest
  placed.sort((a, b) => Number(b.row.picked) - Number(a.row.picked) || a.row.range - b.row.range);
  const out = [];
  for (const n of placed) {
    if (out.length >= NAMES.most) break;
    const nearSight = Math.hypot(n.at[0] - sight[0], n.at[1] - sight[1]) < NAMES.near * u;
    if (nearSight && !n.row.picked) continue;
    if (out.some((o) => crosses(box(o, u), box(n, u)))) continue;
    out.push(n);
  }
  return out.map((n) => Object.fromEntries(Object.entries(n).filter(([k]) => k !== 'row')));
};
