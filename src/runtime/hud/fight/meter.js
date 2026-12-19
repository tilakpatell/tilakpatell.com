// The ring of a hit and the meters as plain strokes (docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md,
// §4.2, §4.8, §6.2, §7, and its first amendment): a meter is heavier than a mark (2 to 4 units on a track of ink at a
// quarter), the one thing a glance must catch. Each about its own origin, in the sight's units. Pure.
import { LOOK } from './look.js';

const clamp = (v) => Math.max(0, Math.min(1, v));
const line = LOOK.line;

// The ring of a hit: the arc toward it at 66 units (doubled when it reached the hull); with it, for 1.5 s, the rest of
// the ring faint to the shields' share; under 0.35 the share held in the warning's colour; at nought, dashes.
export const hitRingOf = ({ bearing, share, hull = false, since = 0, r = 66 }) => {
  const half = hull ? 50 : 25;
  const out = [{ role: 'warn', w: 3, arc: [0, 0, r, bearing - half, bearing + half], tag: 'hit' }];
  if (share <= 0) out.push({ role: 'warn', w: line, arc: [0, 0, r, 0, 360], dash: [3, 3], tag: 'share' });
  else if (share < 0.35 || since < 1.5) {
    const from = bearing + half + 4;
    out.push({
      role: share < 0.35 ? 'warn' : 'faint',
      w: line,
      arc: [0, 0, r, from, from + (360 - 2 * half - 8) * clamp(share)],
      tag: 'share',
    });
  }
  return out;
};

// A straight meter on its track: from its start (health, the Force, stamina), or shortening toward its middle (a
// guard), parting into two dashes in the warning's colour when broken; ticks at a cost (a push of the Force).
export const meterOf = ({ share, length, weight, ticks = 0, from = 'start', broken = false, role = 'ink' }) => {
  if (broken) {
    const d = length * (11 / 64);
    return [
      {
        role: 'warn',
        w: weight,
        runs: [
          [
            [0, 0],
            [d, 0],
          ],
          [
            [length - d, 0],
            [length, 0],
          ],
        ],
        tag: 'broken',
      },
    ];
  }
  const s = clamp(share);
  const out = [
    {
      role: 'track',
      w: weight,
      run: [
        [0, 0],
        [length, 0],
      ],
      tag: 'track',
    },
  ];
  if (s > 0) {
    const run =
      from === 'middle'
        ? [
            [(length * (1 - s)) / 2, 0],
            [(length * (1 + s)) / 2, 0],
          ]
        : [
            [0, 0],
            [length * s, 0],
          ];
    out.push({ role, w: weight, run, tag: 'fill' });
  }
  for (let i = 1; i < ticks; i++) {
    const x = (length * i) / ticks;
    out.push({
      role: 'ink',
      w: 1,
      run: [
        [x, -3],
        [x, 3],
      ],
      tag: 'tick',
    });
  }
  return out;
};

// heat or reload: a share of an arc (bearings), in amber past 0.8 of its heat
export const arcMeterOf = ({ r, from, to, share, warm = 0.8 }) => [
  {
    role: share > warm ? 'amber' : 'ink',
    w: line,
    arc: [0, 0, r, from, from + (to - from) * clamp(share)],
    tag: 'fill',
  },
];

const tick = (r0, r1, b, role, tag) => {
  const p = (r) => [r * Math.sin((b * Math.PI) / 180), -r * Math.cos((b * Math.PI) / 180)];
  return { role, w: line, run: [p(r0), p(r1)], tag };
};

// The helm (§6.2, ruled): an arc on a chord of 160 units, the turn ordered in the accent and the turn she is making in
// ink (each −1 to 1 across ±50°); under it a telegraph of five ticks, the one set in the accent. About the arc's centre.
export const helmOf = ({ ordered, making, telegraph }) => {
  const r = 80 / Math.sin((50 * Math.PI) / 180);
  const out = [
    { role: 'faint', w: line, arc: [0, 0, r, -50, 50], tag: 'arc' },
    tick(r - 5, r + 5, 0, 'faint', 'middle'),
    tick(r - 7, r + 9, 50 * ordered, 'accent', 'ordered'),
    tick(r - 4, r + 5, 50 * making, 'ink', 'making'),
  ];
  for (let i = 0; i < 5; i++)
    out.push({
      role: i === telegraph ? 'accent' : 'faint',
      w: line,
      run: [
        [-24 + i * 12, -r + 14 + (i === telegraph ? 0 : 2)],
        [-24 + i * 12, -r + 22],
      ],
      tag: 'telegraph',
    });
  return out;
};

// The throttle (§4.8): a short arc right of the reticle's ring, the speed now along it (the accent while a boost burns),
// a notch at the best-turn band and the set mark; no number. About the reticle's middle.
export const throttleOf = ({ now, set, best = 0.45, boost = false, r = 32 }) => {
  const a = (t) => 50 + 80 * (1 - clamp(t));
  return [
    { role: 'faint', w: line, arc: [0, 0, r, 50, 130], tag: 'track' },
    { role: boost ? 'accent' : 'ink', w: line, arc: [0, 0, r, a(now), 130], tag: 'now' },
    tick(r - 3, r, a(best), 'ink', 'notch'),
    tick(r, r + 5, a(set), 'accent', 'set'),
  ];
};

// A battery's lead (§6.2, the second amendment): the pick's ring closing from 22 units outside its mark to six, as the
// bolt's flight time is met. In ink while it closes; the accent only once closed, so at a gun the accent says one
// thing: now. (On the Destroyer the accent is red, and a red ring closing would read as a warning.)
export const leadRingOf = ({ side, closing }) => {
  const c = clamp(closing);
  return [{ role: c >= 1 ? 'accent' : 'ink', w: line, arc: [0, 0, side / 2 + 6 + 16 * (1 - c), 0, 360], tag: 'lead' }];
};
