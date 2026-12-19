// The plot as plain strokes (docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md, §4.3, and its first
// amendment): your hull at its middle in five strokes, the shields' ring round it, the radar round that. It takes what
// the rules give (src/lib/combat/flight/shipDamage.js's four systems, the shields' share, the contacts) and works no
// rule out again. A stroke is { role, w, run | runs | arc | dot, dash?, tag, part? } in the sight's units about the plot's
// middle, for the painter (paint.js); `runs` is several polylines in one stroke. Pure.
import { HULLS, PART_OF } from './hulls.js';
import { polylines, trim } from './path.js';
import { LOOK } from './look.js';

// its sizes, as ruled 17 December: the radar to 44 units, the shields' ring at 20, the hull 26 across
export const PLOT = Object.freeze({ radar: 44, shields: 20, hull: 26 });

// a part's state by its health: sound at 0.6 and over; worn under it (half its length, in amber); out under 0.25 (in
// red, crossed: the lamps' rule); gone when the part is lost
export const strokeState = (health, lost = false) =>
  lost ? 'lost' : health >= 0.6 ? 'sound' : health >= 0.25 ? 'worn' : 'out';
const ROLE = { sound: 'ink', worn: 'amber', out: 'warn' };

const line = LOOK.line;
const deg = (a) => (a * Math.PI) / 180;
// a point on a circle by bearing: 0 ahead (up), clockwise
const polar = (r, b) => [r * Math.sin(deg(b)), -r * Math.cos(deg(b))];

const hullStrokes = (hull, damage, lost) => {
  const k = PLOT.hull / 24;
  const out = [];
  for (const s of HULLS[hull] ?? HULLS.xwing) {
    const system = PART_OF[s.part];
    const state = strokeState(damage[system] ?? 1, lost.includes(s.part) || lost.includes(system));
    if (state === 'lost') continue;
    const role = ROLE[state];
    const runs = s.c ? null : polylines(s.d).map((r) => r.map(([x, y]) => [x * k, y * k]));
    if (s.c) out.push({ role, w: line, arc: [s.c[0] * k, s.c[1] * k, s.c[2] * k, 0, 360], tag: 'hull', part: s.part });
    else
      for (const run of runs)
        out.push({ role, w: line, run: state === 'worn' ? trim(run, 0.5) : run, tag: 'hull', part: s.part });
    if (state === 'out') {
      // a cross of three units each way over the stroke's middle
      const pts = runs ? runs.flat() : [[s.c[0] * k, s.c[1] * k]];
      const [mx, my] = pts.reduce(([a, b], [x, y]) => [a + x / pts.length, b + y / pts.length], [0, 0]);
      out.push({
        role: 'warn',
        w: line,
        run: [
          [mx - 3, my - 3],
          [mx + 3, my + 3],
        ],
        tag: 'cross',
      });
      out.push({
        role: 'warn',
        w: line,
        run: [
          [mx + 3, my - 3],
          [mx - 3, my + 3],
        ],
        tag: 'cross-2',
      });
    }
  }
  return out;
};

const shieldStrokes = (share) => {
  const r = PLOT.shields;
  if (share <= 0) return [{ role: 'warn', w: line, arc: [0, 0, r, 0, 360], dash: [3, 3], tag: 'shields' }];
  const role = share < 0.35 ? 'warn' : 'ink';
  const out = [{ role, w: line, arc: [0, 0, r, 0, 360 * Math.min(1, share)], tag: 'shields' }];
  if (share < 1) out.push({ role: 'faint', w: line, arc: [0, 0, r, 360 * share, 360], tag: 'shields' });
  return out;
};

const radarStrokes = () => {
  const r = PLOT.radar;
  return [
    { role: 'faint', w: line, arc: [0, 0, r, 0, 360], tag: 'radar' },
    ...[0, 90, 180, 270].map((b) => ({ role: 'faint', w: line, run: [polar(r, b), polar(r - 4, b)], tag: 'radar' })),
  ];
};

// a contact by the sight's side shapes, between the shields and the rim: a foe two corners, a friend an arc, a neutral
// a tick
const contactStrokes = (contacts) =>
  contacts.map(({ b, r, side }) => {
    const [x, y] = polar(PLOT.shields + 7 + (PLOT.radar - PLOT.shields - 10) * Math.max(0, Math.min(1, r)), b);
    if (side === 'friend') return { role: 'friend', w: line, arc: [x, y + 1, 2.5, 270, 450], tag: 'contact' };
    if (side === 'neutral')
      return {
        role: 'ink',
        w: line,
        run: [
          [x - 2, y],
          [x + 2, y],
        ],
        tag: 'contact',
      };
    return {
      role: 'ink',
      w: line,
      runs: [
        [
          [x - 2.5, y],
          [x - 2.5, y - 2.5],
          [x, y - 2.5],
        ],
        [
          [x + 2.5, y],
          [x + 2.5, y + 2.5],
          [x, y + 2.5],
        ],
      ],
      tag: 'contact',
    };
  });

export const plotOf = ({
  hull = 'xwing',
  damage = {},
  lost = [],
  shields = 1,
  contacts = [],
  state = 'fight',
  seat = false,
}) => {
  if (state === 'down') return [];
  const isWhole = Object.values(damage).every((h) => h >= 0.6) && !lost.length && shields >= 1;
  if (state === 'calm' && isWhole && !seat) return radarStrokes();
  const body = [...hullStrokes(hull, damage, lost), ...shieldStrokes(shields)];
  if (seat) return body;
  return [...radarStrokes(), ...body, ...contactStrokes(contacts)];
};
