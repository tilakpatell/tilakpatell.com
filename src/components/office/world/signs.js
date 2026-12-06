// Every sign, plate and picture on the office's walls, as data: where it
// hangs on the plan (px, py: its middle, on the wall's line), how high its
// middle is (y, metres), which way it looks (`face`: s, e, n or w, the way
// its front points), and its size (w across, h tall, metres). ./set.js
// draws them; ./signs.test.js holds every one to a wall: all of it on
// drywall, or over a doorway or a glass front where the wall above them is;
// none of it across an open doorway, on the glass, round a corner, behind a
// door standing open, or over another; its front into a room. Pure data, no
// drawing.
//
// The nameplates are the show's: by each door, on the side it opens from,
// at about the height of a face; the restrooms' at the same height beside
// theirs; the rooms' names over the doors where the glass fronts leave no
// wall beside them.

import { CEILING, DOORS, LEAVES, P, PANES, SOLID, roomAt } from './layout';

// which way a thing faces, in radians about y (0 looks +z, south)
export const FACE = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };
// the walls' thickness (./set.js builds them so), and how far off its face
// a flat thing hangs
export const WALL = 0.12;
export const OFF = 0.012;
// where the wall over a doorway is clear of its frame's casing, and where
// the drywall over a glass front begins
export const OVER_DOOR = 2.21;
export const OVER_GLASS = 2.12;
// a doorway's casing covers this much of the wall either side of it
export const FRAME = 0.07;

// Plates: lines of text, the first in bold. A dark plate with light letters
// unless `bg`/`fg` say otherwise; `painted` ones are on the wall itself.
export const PLATES = [
  { id: 'men', lines: ['MEN'], px: 563, py: 252, y: 1.55, face: 'n', w: 0.3, h: 0.11 },
  { id: 'women', lines: ['WOMEN'], px: 689, py: 252, y: 1.55, face: 'n', w: 0.3, h: 0.11 },
  { id: 'ryan', lines: ['Ryan Howard', 'Business Development'], px: 623, py: 252, y: 1.55, face: 'n', w: 0.46, h: 0.15 },
  { id: 'stairs', lines: ['STAIRS'], px: 726, py: 175, y: 1.55, face: 's', w: 0.34, h: 0.11 },
  { id: 'michael', lines: ['Michael Scott', 'Regional Manager'], px: 311, py: 127, y: 2.34, face: 's', w: 0.5, h: 0.16 },
  { id: 'conference', lines: ['CONFERENCE ROOM'], px: 340, py: 127, y: 2.32, face: 's', w: 0.62, h: 0.12 },
  { id: 'darryl', lines: ['Darryl Philbin', 'Warehouse Foreman'], px: 492, py: 288, y: 2.34, face: 'n', w: 0.5, h: 0.16 },
  { id: 'supplies', lines: ['SUPPLIES'], px: 240, py: 384, y: 1.55, face: 'n', w: 0.36, h: 0.11 },
  { id: 'kitchen', lines: ['KITCHEN'], px: 514, py: 189, y: 2.3, face: 'w', w: 0.36, h: 0.11 },
  { id: 'annex', lines: ['ANNEX'], px: 739, py: 189, y: 2.3, face: 'w', w: 0.36, h: 0.11 },
  { id: 'breakroom', lines: ['BREAK ROOM'], px: 883, py: 141, y: 2.32, face: 's', w: 0.5, h: 0.11 },
  { id: 'vance', lines: ['VANCE', 'Refrigeration'], px: 14, py: 50, y: 2.3, face: 'e', w: 0.9, h: 0.35, bg: '#1c3f74', fg: '#ffffff' },
  // the floor's number, painted in the stairwell
  { id: 'stairwell-floor', lines: ['2'], px: 600, py: 175, y: 1.95, face: 'n', w: 0.55, h: 0.55, bg: '#e4d9c2', fg: '#1f4e8c', font: 'Arial Black, Arial, sans-serif', painted: true },
  { id: 'floor', lines: ['2'], px: 94, py: 89, y: 2.35, face: 'n', w: 0.16, h: 0.16, bg: '#1a1a1a', fg: '#ff6a3a', glow: 0xff6a3a },
];
// the lit EXIT signs, over the doors out
export const EXITS = [
  { id: 'exit-stairs', px: 703, py: 175, y: 2.36, face: 's', w: 0.34, h: 0.13 },
  { id: 'exit-hall', px: 514, py: 214, y: 2.36, face: 'w', w: 0.34, h: 0.13 },
  { id: 'exit-suite', px: 142, py: 55, y: 2.36, face: 'e', w: 0.34, h: 0.13 },
];
// Pictures and boards: what each is, ./set.js says (`kind`). `frame`: a
// frame stands off the wall round it, so it sits a little further out.
export const PICTURES = [
  // the company's name: over the suite's door in the lobby, behind reception
  { id: 'logo-lobby', kind: 'logo', px: 142, py: 55, y: 2.47, face: 'w', w: 1.75, h: 0.5 },
  { id: 'logo-reception', kind: 'logo', px: 142, py: 175, y: 1.75, face: 'e', w: 1.9, h: 0.55 },
  { id: 'painting', kind: 'painting', px: 142, py: 222, y: 1.55, face: 'e', w: 0.86, h: 0.6 },
  // (over the filing cabinet in the corner, clear of the boxes stacked on it)
  { id: 'board', kind: 'board', px: 514, py: 259, y: 2.0, face: 'w', w: 1.15, h: 0.7 },
  { id: 'whiteboard', kind: 'whiteboard', px: 324, py: 70, y: 1.4, face: 'e', w: 1.9, h: 0.95 },
  { id: 'tv', kind: 'tv', px: 514, py: 70, y: 1.55, face: 'w', w: 1.05, h: 0.62, depth: 0.08 },
  { id: 'teamwork', kind: 'teamwork', px: 739, py: 262, y: 1.55, face: 'e', w: 0.56, h: 0.7, frame: 0x111111 },
  { id: 'success', kind: 'success', px: 838, py: 141, y: 1.55, face: 's', w: 0.56, h: 0.7, frame: 0x111111 },
  { id: 'persistence', kind: 'persistence', px: 205, py: 384, y: 1.6, face: 'n', w: 0.56, h: 0.7, frame: 0x111111 },
  { id: 'cert-achievement', kind: 'certificate', px: 206, py: 70, y: 1.62, face: 'e', w: 0.5, h: 0.39, frame: 0xb8933f },
  { id: 'cert-boss', kind: 'certificate', px: 206, py: 104, y: 1.66, face: 'e', w: 0.44, h: 0.34, frame: 0x3a2416 },
  { id: 'directory', kind: 'directory', px: 40, py: 12, y: 1.5, face: 's', w: 0.5, h: 0.65, frame: 0x8a8d90 },
  { id: 'kitchen-sign', kind: 'kitchenSign', px: 640, py: 175, y: 1.5, face: 's', w: 0.34, h: 0.25, frame: 0xf4f2ea },
  { id: 'clock-michael', kind: 'clock', px: 250, py: 12, y: 2.15, face: 's', w: 0.34, h: 0.34, depth: 0.08 },
  { id: 'clock-bullpen', kind: 'clock', px: 514, py: 150, y: 2.15, face: 'w', w: 0.34, h: 0.34, depth: 0.08 },
];
export const WALL_THINGS = [...PLATES, ...EXITS, ...PICTURES];

// Where a thing hangs, in metres: its middle on the wall's line, the line's
// axis ('x' for a wall running east-west), the span it covers along it, and
// the unit vector out of the wall it looks along.
export function hang(t) {
  const a = P(t.px, t.py);
  const rot = FACE[t.face];
  const out = { x: Math.round(Math.sin(rot)), z: Math.round(Math.cos(rot)) };
  const along = out.z !== 0 ? 'x' : 'z';
  const mid = along === 'x' ? a.x : a.z;
  return { x: a.x, z: a.z, rot, out, along, line: along === 'x' ? a.z : a.x, lo: mid - t.w / 2, hi: mid + t.w / 2, bottom: t.y - t.h / 2, top: t.y + t.h / 2 };
}

// the runs of wall on a line, as [lo, hi] spans along it
const near = (a, b) => Math.abs(a - b) < 1e-4;
function spansOn(runs, along, line) {
  const out = [];
  for (const [x0, z0, x1, z1] of runs) {
    if (along === 'x' && near(z0, line) && near(z1, line)) out.push([Math.min(x0, x1), Math.max(x0, x1)]);
    if (along === 'z' && near(x0, line) && near(x1, line)) out.push([Math.min(z0, z1), Math.max(z0, z1)]);
  }
  return out;
}
const doorRuns = () => DOORS.map((d) => (d.along === 'x' ? [d.x - d.w / 2, d.z, d.x + d.w / 2, d.z] : [d.x, d.z - d.w / 2, d.x, d.z + d.w / 2]));
// how much of [lo, hi] the spans leave bare
function bare(spans, lo, hi) {
  const s = spans.map(([a, b]) => [Math.max(a, lo), Math.min(b, hi)]).filter(([a, b]) => b > a);
  s.sort((p, q) => p[0] - q[0]);
  let at = lo;
  let gap = 0;
  for (const [a, b] of s) {
    if (a > at) gap += a - at;
    at = Math.max(at, b);
  }
  return gap + Math.max(0, hi - at);
}

// What's wrong with where a thing hangs, as a list of reasons (none: it's
// right). `others`: the rest, for overlaps.
export function faults(t, others = []) {
  const h = hang(t);
  const why = [];
  // the wall behind it: drywall, or over a doorway or glass front its own
  // top part; and clear of a doorway's frame where it's beside one
  const overDoor = h.bottom >= OVER_DOOR;
  const overGlass = h.bottom >= OVER_GLASS;
  const solid = spansOn(SOLID, h.along, h.line);
  const behind = [...solid, ...(overDoor ? spansOn(doorRuns(), h.along, h.line) : []), ...(overGlass ? spansOn(PANES, h.along, h.line) : [])];
  const pad = overDoor ? 0 : FRAME;
  if (bare(behind, h.lo - pad, h.hi + pad) > 1e-4) why.push('not all on a wall');
  // round a corner: a wall meeting this one, on the side it looks out of
  for (const [x0, z0, x1, z1] of [...SOLID, ...PANES]) {
    const cross = h.along === 'x' ? near(x0, x1) : near(z0, z1);
    if (!cross) continue;
    const at = h.along === 'x' ? x0 : z0;
    const [a, b] = h.along === 'x' ? [Math.min(z0, z1), Math.max(z0, z1)] : [Math.min(x0, x1), Math.max(x0, x1)];
    const o = h.along === 'x' ? h.out.z : h.out.x;
    const reaches = o > 0 ? b > h.line + 1e-4 && a <= h.line + 1e-4 : a < h.line - 1e-4 && b >= h.line - 1e-4;
    if (reaches && at > h.lo - WALL / 2 && at < h.hi + WALL / 2) why.push('runs into a wall meeting this one');
  }
  if (h.top > CEILING - 0.02) why.push('through the ceiling');
  if (h.bottom < 0.12) why.push('down at the skirting');
  // its front, into a room
  const fx = h.x + h.out.x * 0.4;
  const fz = h.z + h.out.z * 0.4;
  if (!roomAt(fx, fz)) why.push('looks out of the building');
  // a door standing open against the wall, in front of it
  const depth = t.depth ?? (t.frame != null ? 0.035 : 0.01);
  const face0 = WALL / 2;
  const face1 = WALL / 2 + OFF + depth;
  for (const l of LEAVES) {
    const lx0 = l.x - l.w / 2;
    const lx1 = l.x + l.w / 2;
    const lz0 = l.z - l.d / 2;
    const lz1 = l.z + l.d / 2;
    // the thing's footprint
    const [tx0, tx1, tz0, tz1] =
      h.along === 'x'
        ? [h.lo, h.hi, Math.min(h.line + h.out.z * face0, h.line + h.out.z * face1), Math.max(h.line + h.out.z * face0, h.line + h.out.z * face1)]
        : [Math.min(h.line + h.out.x * face0, h.line + h.out.x * face1), Math.max(h.line + h.out.x * face0, h.line + h.out.x * face1), h.lo, h.hi];
    if (tx0 < lx1 && tx1 > lx0 && tz0 < lz1 && tz1 > lz0 && h.bottom < 2.08) why.push('behind a door standing open');
  }
  // over another on the same face of the same wall
  for (const o of others) {
    if (o === t) continue;
    const g = hang(o);
    if (g.along !== h.along || !near(g.line, h.line) || g.out.x !== h.out.x || g.out.z !== h.out.z) continue;
    if (g.lo < h.hi && g.hi > h.lo && g.bottom < h.top && g.top > h.bottom) why.push(`over ${o.id}`);
  }
  return why;
}
