// The nav map's stage, as numbers: the frame the chart is drawn in (the whole
// dialog, less what the panels cover), the view it opens at, and what lies
// on the plane under the places: the sectors' grid running off into the
// dark, each sector's name in its corner, the rings round the focus. Pure:
// paint.js draws what this returns, NavChart.jsx puts the names over it.
//
// STAGE, stageView(partial) → a camera view at the stage's tilt
// stageFrame({ w, h }, { top, right, bottom, left }) → a box frame, in the
//   page's pixels: { w, h, cx, cy, r, shape: 'box', pad, box } (box the part
//   left clear, which the disc is fitted to and a pinned mark is held in)
// gridStep(range) → { step, sectors } the grid's pitch for a range (a
//   sector, a tenth of one and so on down as the chart closes in; five
//   sectors and up as it pulls out), and how many sectors a square of it is
// stageGrid(view, frame) → { step, lines: [{ x0, y0, x1, y1, alpha, major }],
//   cells: [{ key, at: [sx, sy, sz], here, x, y, alpha, corners: [[x, y] × 4] }] }
//   lines: the grid's, cut where the light gives out, a sector's edge
//   `major`; cells: the sectors in sight when one is big enough to name, x
//   and y its name's corner, `here` the focus's own
// stageRings(view, frame, { unit, n }) → [{ r, rim, points: [[x, y], …], label: [x, y], ticks?, north? }]
//   (round numbers of `unit`, the ship's length; label: where a ring's
//   distance is written, at its nearest point to the eye)
//   (the rim's ticks, [[x0, y0, x1, y1, long], …] every five degrees, the
//   long ones every thirty, and where its N goes: north is −z, as the ship's heading has it)
// discOf(view, frame, radius, n) → [[x, y], …] a circle on the plane round the focus, in the frame

import { SECTOR, sectorAt, sectorCentre, sectorKey } from '../../../lib/space/address';
import { CAMERA, scaleRings } from './camera';
import { createView, project, toFrame } from './projection';

export const STAGE = {
  lens: 'camera',
  pitch: CAMERA.pitch,
  light: 1.75, // (how far out the plane is lit, in ranges: past the rim, so the grid reads as going on)
  fade: 0.95, // (where the light starts to give out)
  lines: 26, // (the most grid lines across the lit part)
  name: 84, // (a sector at least this many pixels across at the focus is named)
  cells: 40, // (the most sector names at once)
  segments: 8, // (a line is drawn in this many parts, each as bright as its middle is near)
};

export const stageView = (partial = {}) => createView({ pitch: STAGE.pitch, ...partial, lens: 'camera' });

// (the disc at the stage's tilt reaches about 0.6 of its radius up the page
// from the focus and a whole one down, and its near half is drawn a sixth
// wider than it is at the focus: fitted so all of it is on, the focus a
// little above the clear part's middle)
export function stageFrame({ w = 1000, h = 640 } = {}, { top = 0, right = 0, bottom = 0, left = 0 } = {}) {
  const box = { x0: Math.min(left, w), y0: Math.min(top, h), x1: Math.max(left, w - right), y1: Math.max(top, h - bottom) };
  const bw = Math.max(1, box.x1 - box.x0);
  const bh = Math.max(1, box.y1 - box.y0);
  const r = Math.max(40, Math.min(bw / 2.32, bh / 1.84));
  return { w, h, cx: box.x0 + bw / 2, cy: box.y0 + bh / 2 - r * 0.16, r, shape: 'box', pad: 16, box };
}

const STEPS = [SECTOR / 1000, SECTOR / 100, SECTOR / 10, SECTOR, SECTOR * 5, SECTOR * 25, SECTOR * 125];
export function gridStep(range) {
  const across = 2 * STAGE.light * range;
  const step = STEPS.find((s) => across / s <= STAGE.lines) ?? STEPS.at(-1);
  return { step, sectors: step / SECTOR };
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// how bright the plane is, by how far from the focus (in ranges)
const lightAt = (d) => 1 - smooth(STAGE.fade, STAGE.light, d);

const onFrame = (view, frame, at) => {
  const p = project(view, at);
  if (!p.seen) return null;
  const f = toFrame(frame, [p.u, p.v]);
  return [f.x, f.y];
};

export function stageGrid(view, frame) {
  const { step } = gridStep(view.range);
  const [fx, fy, fz] = view.focus;
  const R = STAGE.light * view.range;
  // (a sector's edges are half a sector off its middle; the coarser grids are centred on the Core's)
  const off = step <= SECTOR ? SECTOR / 2 : step / 2;
  const lines = [];
  const along = (fixed, mid, swap) => {
    const first = Math.ceil((fixed - R - off) / step);
    const last = Math.floor((fixed + R - off) / step);
    for (let i = first; i <= last; i++) {
      const c = off + i * step;
      const half = Math.sqrt(Math.max(0, R * R - (c - fixed) ** 2));
      if (!(half > 0)) continue;
      // (a sector's edge, on the finer grids; on a coarser one, every fifth)
      const major = step < SECTOR ? Math.abs((((c - SECTOR / 2) / SECTOR) % 1) + 0) < 1e-6 : step === SECTOR ? true : Math.abs((((c - off) / (step * 5)) % 1) + 0) < 1e-6;
      for (let k = 0; k < STAGE.segments; k++) {
        const t0 = mid - half + (2 * half * k) / STAGE.segments;
        const t1 = mid - half + (2 * half * (k + 1)) / STAGE.segments;
        const tm = (t0 + t1) / 2;
        const alpha = lightAt(Math.hypot(c - fixed, tm - mid) / view.range);
        if (alpha <= 0.02) continue;
        const a = onFrame(view, frame, swap ? [t0, fy, c] : [c, fy, t0]);
        const b = onFrame(view, frame, swap ? [t1, fy, c] : [c, fy, t1]);
        if (!a || !b) continue;
        lines.push({ x0: a[0], y0: a[1], x1: b[0], y1: b[1], alpha, major });
      }
    }
  };
  along(fx, fz, false); // (the lines of constant x, running along z)
  along(fz, fx, true); // (and of constant z, along x)

  const cells = [];
  const px = (SECTOR / view.range) * frame.r;
  if (px >= STAGE.name) {
    const [sx, sy, sz] = sectorAt(fx, fy, fz);
    const n = Math.ceil(R / SECTOR) + 1;
    const half = SECTOR / 2;
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++) {
        const [cx, , cz] = sectorCentre(sx + i, sy, sz + j);
        const alpha = lightAt(Math.hypot(cx - fx, cz - fz) / view.range);
        if (alpha <= 0.3 && !(i === 0 && j === 0)) continue; // (named only where the plane is well lit)
        const corners = [
          [cx - half, cz - half],
          [cx + half, cz - half],
          [cx + half, cz + half],
          [cx - half, cz + half],
        ].map(([x, z]) => onFrame(view, frame, [x, fy, z]));
        const name = onFrame(view, frame, [cx - half * 0.94, fy, cz + half * 0.9]);
        if (!name || corners.some((c) => !c)) continue;
        cells.push({ key: sectorKey(sx + i, sy, sz + j), at: [sx + i, sy, sz + j], here: i === 0 && j === 0, x: name[0], y: name[1], alpha, corners });
      }
    cells.sort((a, b) => b.here - a.here || b.alpha - a.alpha || (a.key < b.key ? -1 : 1)); // (the focus's own first: it's never the one left out)
    cells.length = Math.min(cells.length, STAGE.cells);
  }
  return { step, lines, cells };
}

export function discOf(view, frame, radius, n = 96) {
  const [fx, fy, fz] = view.focus;
  const out = [];
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * Math.PI * 2;
    const p = onFrame(view, frame, [fx + Math.cos(a) * radius, fy, fz + Math.sin(a) * radius]);
    if (p) out.push(p);
  }
  return out;
}

export function stageRings(view, frame, { unit = 1, n = 96 } = {}) {
  const [fx, fy, fz] = view.focus;
  // (each ring's distance is written at its foot, the point nearest the eye: the turn taken back out)
  const c = Math.cos(view.yaw);
  const s = Math.sin(view.yaw);
  const tick = (deg, r0, r1) => {
    const a = (deg * Math.PI) / 180;
    const p = onFrame(view, frame, [fx + Math.sin(a) * r0, fy, fz - Math.cos(a) * r0]);
    const q = onFrame(view, frame, [fx + Math.sin(a) * r1, fy, fz - Math.cos(a) * r1]);
    return p && q ? [p[0], p[1], q[0], q[1], deg % 30 === 0] : null;
  };
  return scaleRings(view.range / unit).map(({ r: units, rim }) => ({ r: units * unit, rim })).map(({ r, rim }) => ({
    r,
    rim,
    points: discOf(view, frame, r, n),
    label: onFrame(view, frame, [fx + s * r, fy, fz + c * r]),
    ...(rim
      ? {
          ticks: Array.from({ length: 72 }, (_, i) => tick(i * 5, r, r * (i % 6 === 0 ? 1.045 : 1.02))).filter(Boolean),
          north: onFrame(view, frame, [fx, fy, fz - r * 1.1]),
        }
      : {}),
  }));
}
