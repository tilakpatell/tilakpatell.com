// The plot as plain strokes (docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md, §4.3, and its first
// amendment): your hull at its middle in five strokes, the shields' ring round it, the radar round that. It takes what
// the rules give (src/lib/combat/flight/shipDamage.js's four systems, the shields' share, the contacts) and works no
// rule out again. A stroke is { role, w, run | runs | arc | dot, dash?, tag, part? } in the sight's units about the plot's
// middle, for the painter (paint.js); `runs` is several polylines in one stroke. Pure.
import { HULLS, PART_OF } from './hulls.js';
import { polylines, trim } from './path.js';
import { LOOK } from './look.js';

// its sizes: the radar to 54 units, the shields' ring at 14, the hull 19 across (a 36 u radial band from 16 to 52)
export const PLOT = Object.freeze({ radar: 54, shields: 14, hull: 19 });

// single source of truth for a contact's radial distance on the platter (shared with fightGeometry.js stalks)
export const contactRadius = (r = 0) =>
  PLOT.shields + 2 + (PLOT.radar - PLOT.shields - 4) * Math.max(0, Math.min(1, r));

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

// Contacts by clear colour and shape: crimson foe corners + solid blip (bold + outer threat accent when targeting the
// player), gold/amber target reticle ring when locked, vivid friend arc, amber goal diamond, faint neutral tick.
const contactStrokes = (contacts) => {
  const out = [];
  for (let ci = 0; ci < contacts.length; ci++) {
    const { b, r, side, threat = false, lock = false, rim = false } = contacts[ci];
    const [x, y] = polar(contactRadius(r), b);
    const contactRole = side === 'friend' ? 'friend' : side === 'goal' ? 'amber' : side === 'neutral' ? 'faint' : 'warn';

    if (side === 'friend') {
      out.push({ role: 'friend', w: 1.8, arc: [x, y + 1, 2.7, 270, 450], tag: 'contact', ci });
    } else if (side === 'goal') {
      out.push({
        role: 'amber',
        w: 1.6,
        run: [
          [x, y - 3.4],
          [x + 3.4, y],
          [x, y + 3.4],
          [x - 3.4, y],
          [x, y - 3.4],
        ],
        tag: 'contact',
        ci,
      });
    } else if (side === 'neutral') {
      out.push({
        role: 'faint',
        w: 1.4,
        run: [
          [x - 2.2, y],
          [x + 2.2, y],
        ],
        tag: 'contact',
        ci,
      });
    } else {
      const span = threat ? 4.2 : 3.0;
      out.push({
        role: 'warn',
        w: threat ? 1.8 : line,
        runs: [
          [
            [x - span, y],
            [x - span, y - span],
            [x, y - span],
          ],
          [
            [x + span, y],
            [x + span, y + span],
            [x, y + span],
          ],
        ],
        tag: 'contact',
        ci,
      });
      out.push({ role: 'warn', dot: [x, y, threat ? 2.6 : 2.0], tag: 'contact', ci });
      if (threat) {
        out.push({ role: 'warn', w: 1.3, arc: [x, y, 5.2, 0, 360], dash: [2.5, 2.5], tag: 'contact', ci });
      }
    }

    if (rim) {
      const sx = Math.sin(deg(b));
      const cy = -Math.cos(deg(b));
      const bx = x + sx * 3.0;
      const by = y + cy * 3.0;
      out.push({
        role: contactRole,
        w: 1.4,
        run: [
          [+(bx - cy * 2.1).toFixed(2), +(by + sx * 2.1).toFixed(2)],
          [+(x + sx * 5.2).toFixed(2), +(y + cy * 5.2).toFixed(2)],
          [+(bx + cy * 2.1).toFixed(2), +(by - sx * 2.1).toFixed(2)],
        ],
        tag: 'contact',
        ci,
      });
    }

    if (lock) {
      const lr = threat ? 6.8 : 5.6;
      out.push({ role: 'amber', w: 1.6, arc: [x, y, lr, 0, 360], tag: 'contact-lock', ci });
      out.push({
        role: 'amber',
        w: 1.4,
        runs: [
          [[x, y - lr - 1.8], [x, y - lr + 1.4]],
          [[x, y + lr - 1.4], [x, y + lr + 1.8]],
          [[x - lr - 1.8, y], [x - lr + 1.4, y]],
          [[x + lr - 1.4, y], [x + lr + 1.8, y]],
        ],
        tag: 'contact-lock',
        ci,
      });
    }
  }
  return out;
};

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
