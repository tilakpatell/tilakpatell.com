// The nav map's stage, as numbers: the frame the chart is drawn in (the whole
// dialog, less what the panels cover), the view it opens at, and what lies
// on the plane under the places: the sectors' grid. Space has no edge, so
// the stage has none: the plane runs on in every direction and its light
// gives out with the distance, toward a horizon; the grid is two at once,
// the squares you read by and a finer one under them that comes in as the
// chart closes, so a zoom never ends in a bare floor. Pure: paint.js draws
// what this returns, NavChart.jsx puts the names over it.
//
// STAGE, stageView(partial) → a camera view at the stage's tilt
// stageFrame({ w, h }, { top, right, bottom, left }) → a box frame, in the
//   page's pixels: { w, h, cx, cy, r, shape: 'box', pad, box } (box the part
//   left clear: the focus sits in it, a range to its side spans about half
//   of it, and a pinned mark is held in it)
// solarFrame(frame, pitch, covers) → fit the full disc of orbits above the chart tools
// gridSteps(range, r) → { coarse, fine, fineAlpha, sectors }: the squares'
//   pitch for a range (a sector, a tenth of one and so on down as the chart
//   closes in; five sectors and up as it pulls out), the finer grid's under
//   it (null at the finest) and how bright that is (0 once it would be a
//   haze of lines: by its squares' size on a frame whose range is r pixels),
//   and how many sectors across the square you read by is (the finer
//   grid's while that is well lit)
// lightAt(d) → how bright the plane is d ranges from the focus (1 near, 0 by STAGE.far)
// stageGrid(view, frame) → { coarse, fine, lines: [{ x0, y0, x1, y1, alpha, weight }],
//   cells: [{ key, at: [sx, sy, sz], here, x, y, alpha, corners: [[x, y] × 4] }] }
//   lines: cut into parts, each as bright as the plane is there; weight 2 a
//   sector's edge (or a square's, past a sector a square), 1 a square's
//   inside a sector (and the finer grid's once its squares are big), 0 the
//   finer grid's. cells: the focus's sector, lit and
//   named, and the eight round it once a sector is STAGE.names across (the
//   chart is never a crowd of numbers); x and y its name's corner
// stageDust(view, frame) → [{ x, y, r, alpha, warm }]: the stars strewn through
//   space round the plane, fixed in the world (they slide, part and close as
//   the chart moves, the near ones passing the far), a few to every square
//   and the finer squares' round the focus as they come in. No place's: they
//   are how far everything is, the empty space made visible
// horizonAt(view, frame) → the page's y the plane's horizon is at, or null
//   looking straight down
// northOf(view) → [x, y], the way north (−z) points on the page, a unit
// roundDown(x) → the 1, 2 or 5 times a power of ten at or under x
// scaleBar(range, r, most) → { px, units, lengths | sectors }: the chart's
//   rule, a round length no longer than `most` px at the focus, said in
//   ship-lengths close in and in sectors once it's a tenth of one
// shipRings(view, frame, ship) → [{ points: [[x, y], …], at: [x, y], alpha,
//   units, lengths | sectors }]: the ship's reach on the plane, a ring at a
//   round distance of about four tenths of a range and one at twice it, each
//   with where its distance is written (its near side, left of the ship) and
//   how bright the plane is there; none with no ship

import { SECTOR, sectorAt, sectorCentre, sectorKey } from '../../../lib/space/address';
import { LENGTH } from '../scale';
import { CAMERA, horizonOf } from './camera';
import { createView, project, toFrame } from './projection';

export const STAGE = {
  lens: 'camera',
  pitch: CAMERA.pitch,
  open: 2.2, // (how much wider than the hand-made places need the nav map opens: room for the Expanse round them)
  near: 1.6, // (the plane is fully lit this many ranges from the focus)
  far: CAMERA.show, // (and dark by here: nothing is charted past it)
  span: 8.4, // (the squares are picked for this many ranges across: what the stage shows of the plane, near enough)
  squares: 14, // (the most squares across it)
  fine: [12, 34], // (the finer grid's squares, in pixels at the focus: under the first it isn't drawn, by the second it's whole)
  big: 64, // (the finer grid's squares this many pixels across are drawn as bright as the squares' own lines)
  name: 84, // (a sector at least this many pixels across at the focus is lit and named)
  names: 230, // (and its neighbours are named too once one is this many across)
  segments: 12, // (a line is drawn in this many parts, each as bright as its middle)
  dust: [46, 80], // (the stars strewn through a square of the grid: one to every so many pixels each way, at the focus; and the most to a square)
  thick: 0.45, // (how far over and under the plane they lie, in squares: space is deep, not a sheet)
  close: 1.3, // (the finer squares' stars are strewn this many ranges round the focus, no further: they're the near ones)
};

export const stageView = (partial = {}) => createView({ pitch: STAGE.pitch, ...partial, lens: 'camera' });

// (the focus a little under the clear part's middle: the far side of the
// plane, running off toward the horizon, has the more room)
export function stageFrame({ w = 1000, h = 640 } = {}, { top = 0, right = 0, bottom = 0, left = 0 } = {}) {
  const box = { x0: Math.min(left, w), y0: Math.min(top, h), x1: Math.max(left, w - right), y1: Math.max(top, h - bottom) };
  const bw = Math.max(1, box.x1 - box.x0);
  const bh = Math.max(1, box.y1 - box.y0);
  const r = Math.max(40, Math.min(bw / 2.1, bh / 1.5));
  return { w, h, cx: box.x0 + bw / 2, cy: box.y0 + bh * 0.56, r, shape: 'box', pad: 16, box };
}

// At the Solar System's opening range the outer orbit is about 1/1.2 of
// a range. Leave room for eccentricity and inclination. The near half of
// the disc takes more space through the tilted camera than the far half.
// Centre the whole disc above the tools, including when looking straight down.
export function solarFrame(frame, pitch, covers = []) {
  const { box, pad } = frame;
  const bottom = Math.min(box.y1, ...covers.filter((c) => c.y0 > frame.cy && c.x0 < box.x1).map((c) => c.y0));
  const orbit = 0.87;
  const depth = orbit * Math.sin(pitch) / CAMERA.lens;
  const half = orbit * Math.cos(pitch);
  const near = half / (1 - depth) + 0.04;
  const far = half / (1 + depth) + 0.04;
  const r = Math.max(40, Math.min(frame.r, (bottom - box.y0 - pad * 2) / (near + far)));
  const cy = (box.y0 + bottom - (near - far) * r) / 2;
  return { ...frame, cy, r, box: { ...box, y1: bottom } };
}

const STEPS = [SECTOR / 1000, SECTOR / 100, SECTOR / 10, SECTOR, SECTOR * 5, SECTOR * 25, SECTOR * 125, SECTOR * 625];
const clamp01 = (x) => Math.min(1, Math.max(0, x));
export function gridSteps(range, r = 400) {
  const across = STAGE.span * range;
  const found = STEPS.findIndex((s) => across / s <= STAGE.squares);
  const k = found < 0 ? STEPS.length - 1 : found;
  const coarse = STEPS[k];
  const fine = k > 0 ? STEPS[k - 1] : null;
  // (the finer grid by how big its squares are on the page at the focus: none under STAGE.fine[0] px, whole by STAGE.fine[1])
  const fineAlpha = fine ? clamp01(((fine / range) * r - STAGE.fine[0]) / (STAGE.fine[1] - STAGE.fine[0])) : 0;
  // (the square you read by: the finer grid's while it's the brighter half, the squares' own once it has faded)
  return { coarse, fine, fineAlpha, sectors: (fine && fineAlpha >= 0.5 ? fine : coarse) / SECTOR };
}

const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lightAt = (d) => 1 - smooth(STAGE.near, STAGE.far, d);

const onFrame = (view, frame, at) => {
  const p = project(view, at);
  if (!p.seen) return null;
  const f = toFrame(frame, [p.u, p.v]);
  return [f.x, f.y];
};
// (a part of a line wholly off the page isn't worth a stroke)
const off = (frame, a, b) => (a[0] < 0 && b[0] < 0) || (a[0] > frame.w && b[0] > frame.w) || (a[1] < 0 && b[1] < 0) || (a[1] > frame.h && b[1] > frame.h);

export function stageGrid(view, frame) {
  const { coarse, fine, fineAlpha } = gridSteps(view.range, frame.r);
  const [fx, fy, fz] = view.focus;
  const R = STAGE.far * view.range;
  const lines = [];
  const sectorEdge = (c) => Math.abs((((c - SECTOR / 2) / SECTOR) % 1) + 0) < 1e-6;
  const grid = (step, weightOf, dim) => {
    // (a sector's edges are half a sector off its middle; the coarser grids are centred on the Core's)
    const from = step <= SECTOR ? SECTOR / 2 : step / 2;
    const along = (fixed, mid, swap) => {
      const first = Math.ceil((fixed - R - from) / step);
      const last = Math.floor((fixed + R - from) / step);
      for (let i = first; i <= last; i++) {
        const c = from + i * step;
        const weight = weightOf(c);
        if (weight === null) continue;
        const half = Math.sqrt(Math.max(0, R * R - (c - fixed) ** 2));
        if (!(half > 0)) continue;
        for (let k = 0; k < STAGE.segments; k++) {
          const t0 = mid - half + (2 * half * k) / STAGE.segments;
          const t1 = mid - half + (2 * half * (k + 1)) / STAGE.segments;
          const alpha = lightAt(Math.hypot(c - fixed, (t0 + t1) / 2 - mid) / view.range) * dim;
          if (alpha <= 0.02) continue;
          const a = onFrame(view, frame, swap ? [t0, fy, c] : [c, fy, t0]);
          const b = onFrame(view, frame, swap ? [t1, fy, c] : [c, fy, t1]);
          if (!a || !b || off(frame, a, b)) continue;
          lines.push({ x0: a[0], y0: a[1], x1: b[0], y1: b[1], alpha, weight });
        }
      }
    };
    along(fx, fz, false); // (the lines of constant x, running along z)
    along(fz, fx, true); // (and of constant z, along x)
  };
  // the finer grid first, under the squares (its lines that are the squares' own are theirs)
  // (once its own squares are big on the page it's the grid you read by, and as bright as the squares' lines)
  const big = fine && (fine / view.range) * frame.r >= STAGE.big ? 1 : 0;
  if (fine && fineAlpha > 0) grid(fine, (c) => (Math.abs((((c - (coarse <= SECTOR ? SECTOR / 2 : coarse / 2)) / coarse) % 1) + 0) < 1e-6 ? null : big), fineAlpha);
  grid(coarse, (c) => (coarse >= SECTOR || sectorEdge(c) ? 2 : 1), 1);

  const cells = [];
  const px = (SECTOR / view.range) * frame.r;
  if (px >= STAGE.name) {
    const [sx, sy, sz] = sectorAt(fx, fy, fz);
    const half = SECTOR / 2;
    const n = px >= STAGE.names ? 1 : 0;
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++) {
        const [cx, , cz] = sectorCentre(sx + i, sy, sz + j);
        const corners = [
          [cx - half, cz - half],
          [cx + half, cz - half],
          [cx + half, cz + half],
          [cx - half, cz + half],
        ].map(([x, z]) => onFrame(view, frame, [x, fy, z]));
        const name = onFrame(view, frame, [cx - half * 0.94, fy, cz + half * 0.9]);
        if (!name || corners.some((c) => !c)) continue;
        const here = i === 0 && j === 0;
        cells.push({ key: sectorKey(sx + i, sy, sz + j), at: [sx + i, sy, sz + j], here, x: name[0], y: name[1], alpha: lightAt(Math.hypot(cx - fx, cz - fz) / view.range), corners });
      }
    cells.sort((a, b) => b.here - a.here || (a.key < b.key ? -1 : 1)); // (the focus's own first)
  }
  return { coarse, fine, lines, cells };
}

// a number in 0…1 from three whole numbers, the same every time (a small integer hash)
// (each mixed in turn and stirred, murmur's way: a plain sum of products left the stars in rows)
const stir = (h) => {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return h ^ (h >>> 16);
};
const hash = (a, b, c) => (stir(stir(stir((a | 0) + 0x9e3779b9) ^ (b | 0)) ^ (c | 0)) >>> 0) / 4294967296;

export function stageDust(view, frame) {
  const { coarse, fine, fineAlpha } = gridSteps(view.range, frame.r);
  const [fx, fy, fz] = view.focus;
  const out = [];
  const strew = (step, reach, dim) => {
    const R = reach * view.range;
    const level = Math.round(Math.log10(step) * 8); // (each size of square has its own stars)
    const most = Math.min(STAGE.dust[1], Math.max(1, Math.round((((step / view.range) * frame.r) / STAGE.dust[0]) ** 2)));
    const i0 = Math.floor((fx - R) / step);
    const i1 = Math.floor((fx + R) / step);
    const j0 = Math.floor((fz - R) / step);
    const j1 = Math.floor((fz + R) / step);
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        // (a far square is small on the page: fewer of its stars are worth drawing, always the same ones)
        const d = Math.hypot((i + 0.5) * step - fx, (j + 0.5) * step - fz) / view.range;
        const count = Math.max(1, Math.round(most / (1 + (d / 1.6) ** 2)));
        for (let k = 0; k < count; k++) {
          const n = k * 4 + level * 64;
          const x = (i + hash(i, j, n)) * step;
          const z = (j + hash(i, j, n + 1)) * step;
          const light = lightAt(Math.hypot(x - fx, z - fz) / view.range) * dim;
          if (light <= 0.04) continue;
          // (most lie close to the plane, a few well off it: a disc with depth)
          const off = hash(i, j, n + 2) - 0.5;
          const p = project(view, [x, fy + off * Math.abs(off) * 4 * STAGE.thick * step, z]);
          if (!p.seen) continue;
          const at = toFrame(frame, [p.u, p.v]);
          if (at.x < 0 || at.x > frame.w || at.y < 0 || at.y > frame.h) continue;
          const bright = hash(i, j, n + 3);
          out.push({ x: at.x, y: at.y, r: (0.4 + bright ** 3 * 0.8) * Math.min(1.25, Math.max(0.55, p.scale)), alpha: light * (0.22 + bright * 0.5), warm: bright > 0.86 });
        }
      }
  };
  if (fine && fineAlpha > 0) strew(fine, Math.min(STAGE.close, STAGE.far), fineAlpha);
  strew(coarse, STAGE.far, 1);
  return out;
}

export function horizonAt(view, frame) {
  const v = horizonOf(view);
  return v === null ? null : frame.cy + v * frame.r;
}

export const northOf = (view) => [Math.sin(view.yaw) + 0, -Math.cos(view.yaw) + 0];

export function roundDown(x) {
  if (!(x > 0) || !Number.isFinite(x)) return 0;
  const p = 10 ** Math.floor(Math.log10(x));
  const m = x / p;
  return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p;
}
// (a length said in ship-lengths while it's under a tenth of a sector, in sectors from there)
const SECTORS_FROM = SECTOR / 10;
const said = (units) => {
  if (units >= SECTORS_FROM) {
    const sectors = roundDown(units / SECTOR);
    return { units: sectors * SECTOR, sectors: +sectors.toPrecision(1) };
  }
  const lengths = roundDown(units / LENGTH);
  return { units: lengths * LENGTH, lengths: +lengths.toPrecision(1) };
};
export function scaleBar(range, r = 400, most = 150) {
  if (!(range > 0) || !(r > 0)) return { px: 0, units: 0, lengths: 0 };
  const rule = said((most * range) / r);
  return { ...rule, px: (rule.units / range) * r };
}
const RINGS = Object.freeze({ at: 0.42, points: 72 });
export function shipRings(view, frame, ship) {
  if (!ship || !Number.isFinite(ship.x) || !Number.isFinite(ship.z)) return [];
  const y = Number.isFinite(ship.y) ? ship.y : view.focus[1];
  const first = said(RINGS.at * view.range);
  if (!(first.units > 0)) return [];
  const c = Math.cos(view.yaw);
  const s = Math.sin(view.yaw);
  const out = [];
  for (const k of [1, 2]) {
    const radius = first.units * k;
    const rule = k === 1 ? first : radius >= SECTORS_FROM ? { units: radius, sectors: +(radius / SECTOR).toPrecision(1) } : { units: radius, lengths: +(radius / LENGTH).toPrecision(1) };
    const points = [];
    for (let i = 0; i <= RINGS.points; i++) {
      const a = (i / RINGS.points) * Math.PI * 2;
      const p = onFrame(view, frame, [ship.x + Math.cos(a) * radius, y, ship.z + Math.sin(a) * radius]);
      if (!p) break;
      points.push(p);
    }
    if (points.length <= RINGS.points) continue; // (part of it behind the eye: no ring)
    // (its distance, written on its near side, left of the ship: half a radius across, the rest toward the eye)
    const [a, b] = [-0.5 * radius, 0.866 * radius];
    const at = onFrame(view, frame, [ship.x + a * c + b * s, y, ship.z - a * s + b * c]);
    if (!at) continue;
    out.push({ points, at, alpha: lightAt(Math.hypot(ship.x - view.focus[0], ship.z - view.focus[2]) / view.range + radius / view.range / 2), ...rule });
  }
  return out;
}
