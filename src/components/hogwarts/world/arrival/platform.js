// What stands on the station’s platform (the design’s §4.2, beat one), built
// in code into the station’s kit: gas lamps with glass in their lanterns, a
// stone station house with sash windows, a door set back and a slate roof,
// its canopy on iron columns with a clock hung under it, benches, luggage
// trolleys stacked with trunks and owls in their cages, a picket fence, the
// running-in board’s frame, a signal past the platform’s end, and pines on
// the bank behind. All of it stands still: one mesh a material.
//
// Each builder takes ./build.js’s shapes (S, in the station’s frame: the
// platform’s top at y 0, the train on its −z side) and the materials (M).
//
//   buildLamp(S, M, x, z) → the lantern’s height
//   buildBench(S, M, x, z)            its back to +z
//   buildTrunk(S, M, x, y, z, w, h, d, ry, mat)
//   buildCage(S, M, x, y, z, rnd)     an owl in it
//   buildTrolley(S, M, x, z, rnd)
//   buildFence(S, M, x0, x1, z)
//   buildHouse(S, M, house) → { windows: [[x, z]] } (HOUSE: where it stands)
//   buildCanopy(S, M, house)
//   buildSignBoard(S, M, x, z, w)
//   buildSignal(S, M, x, z)
//   buildPines(S, M, rnd, spots)

import * as THREE from 'three';
import { pierced } from './build';

export const HOUSE = { x: 30, z: 11.1, w: 13, d: 7, h: 4.2, rise: 2.6, canopy: { z0: 3.4, y: 3.5 } };
export const LAMP_H = 3.05;

export function buildLamp(S, M, x, z) {
  const iron = M.iron;
  // the plinth, the fluted foot, the shaft and its ladder bar
  S.cyl(iron, x, 0.09, z, 0.2, 0.24, 0.18, 'y', { seg: 8 });
  S.cyl(iron, x, 0.45, z, 0.1, 0.16, 0.55, 'y', { seg: 8 });
  S.ring(iron, x, 0.74, z, 0.1, 0.03, 'y', { seg: 10, tube: 5 });
  S.cyl(iron, x, 1.72, z, 0.045, 0.075, 2.0, 'y', { seg: 8 });
  S.ring(iron, x, 2.4, z, 0.06, 0.025, 'y', { seg: 10, tube: 5 });
  S.rod(iron, [x - 0.3, 2.45, z], [x + 0.3, 2.45, z], 0.018);
  for (const e of [-1, 1]) S.ball(iron, x + e * 0.3, 2.45, z, 0.03, { seg: 6 });
  // the lantern: a cradle, four glazed sides widening upward in an iron frame, a roof and its finial
  const y0 = 2.76;
  const y1 = 3.26;
  S.cyl(iron, x, 2.72, z, 0.05, 0.045, 0.1, 'y', { seg: 8 });
  S.cyl(iron, x, y0, z, 0.15, 0.06, 0.06, 'y', { seg: 4 });
  for (const [ex, ez] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) S.rod(iron, [x + ex * 0.11, y0, z + ez * 0.11], [x + ex * 0.19, y1, z + ez * 0.19], 0.014, { seg: 4 });
  const pane = new THREE.CylinderGeometry(0.26, 0.15, y1 - y0, 4, 1, true);
  S.geo(M.lampglass, pane, { at: [x, (y0 + y1) / 2, z], ry: Math.PI / 4 });
  S.ball(M.mantle, x, LAMP_H - 0.08, z, 0.055, { seg: 8, sy: 1.5 });
  S.cone(iron, x, y1, z, 0.34, 0.2, { seg: 4, ry: Math.PI / 4 });
  S.cyl(iron, x, y1 + 0.23, z, 0.03, 0.05, 0.08, 'y', { seg: 6 });
  S.ball(iron, x, y1 + 0.3, z, 0.035, { seg: 6 });
  return LAMP_H;
}

export function buildBench(S, M, x, z) {
  for (const e of [-0.85, 0, 0.85]) {
    // a cast-iron end: two feet, the arm, the back’s stay
    S.box(M.iron, x + e, 0.22, z - 0.2, 0.05, 0.44, 0.05);
    S.box(M.iron, x + e, 0.22, z + 0.2, 0.05, 0.44, 0.05);
    S.box(M.iron, x + e, 0.43, z, 0.05, 0.05, 0.5);
    S.box(M.iron, x + e, 0.72, z + 0.26, 0.05, 0.6, 0.05, { rx: 0.18 });
    if (e) S.ring(M.iron, x + e, 0.56, z - 0.05, 0.14, 0.02, 'x', { seg: 8, tube: 4, arc: Math.PI });
  }
  for (let i = 0; i < 4; i++) S.box(M.bench, x, 0.47, z - 0.18 + i * 0.12, 1.9, 0.03, 0.1);
  for (let i = 0; i < 3; i++) S.box(M.bench, x, 0.62 + i * 0.14, z + 0.245 + i * 0.026, 1.9, 0.11, 0.03, { rx: 0.18 });
}

export function buildTrunk(S, M, x, y, z, w, h, d, ry = 0, mat = M.leather) {
  S.box(mat, x, y + h / 2, z, w, h, d, { ry });
  // the lid’s line, two straps, brass at the corners and the lock
  S.box(M.soot, x, y + h * 0.68, z, w + 0.006, 0.012, d + 0.006, { ry });
  for (const e of [-0.28, 0.28]) {
    const dx = Math.cos(ry) * e * w;
    const dz = -Math.sin(ry) * e * w;
    S.box(M.strap, x + dx, y + h / 2, z + dz, 0.06, h + 0.012, d + 0.012, { ry });
  }
  for (const yy of [0.02, h - 0.02]) S.box(M.brass, x, y + yy, z, w + 0.01, 0.035, d + 0.01, { ry });
  S.box(M.brass, x - Math.sin(ry) * (d / 2 + 0.006), y + h * 0.6, z - Math.cos(ry) * (d / 2 + 0.006), 0.09, 0.08, 0.012, { ry });
}

export function buildCage(S, M, x, y, z, rnd) {
  const r = 0.19;
  S.cyl(M.brass, x, y + 0.015, z, r + 0.01, r + 0.01, 0.03, 'y', { seg: 14 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    S.rod(M.brass, [x + Math.cos(a) * r, y + 0.03, z + Math.sin(a) * r], [x + Math.cos(a) * r, y + 0.36, z + Math.sin(a) * r], 0.005, { seg: 4 });
    S.rod(M.brass, [x + Math.cos(a) * r, y + 0.36, z + Math.sin(a) * r], [x, y + 0.52, z], 0.005, { seg: 4 });
  }
  S.ring(M.brass, x, y + 0.36, z, r, 0.007, 'y', { seg: 14, tube: 4 });
  S.ring(M.brass, x, y + 0.2, z, r, 0.005, 'y', { seg: 14, tube: 4 });
  S.ring(M.brass, x, y + 0.56, z, 0.04, 0.007, 'x', { seg: 8, tube: 4 });
  // the owl on its perch: snowy, tawny or barn, turned its own way
  const feather = [M.owlWhite, M.owlTawny, M.owlBarn][Math.floor(rnd() * 3)];
  const ry = rnd() * Math.PI * 2;
  const fx = Math.sin(ry);
  const fz = Math.cos(ry);
  S.rod(M.bench, [x - fz * r, y + 0.1, z + fx * r], [x + fz * r, y + 0.1, z - fx * r], 0.012, { seg: 5 });
  S.ball(feather, x, y + 0.2, z, 0.075, { sy: 1.3, seg: 8 });
  S.ball(feather, x + fx * 0.012, y + 0.31, z + fz * 0.012, 0.062, { seg: 8 });
  for (const e of [-1, 1]) {
    S.ball(M.owlEye, x + fx * 0.052 + fz * e * 0.024, y + 0.32, z + fz * 0.052 - fx * e * 0.024, 0.014, { seg: 5 });
    S.ball(feather, x + fz * e * 0.07, y + 0.19, z - fx * e * 0.07, 0.03, { sy: 2.4, seg: 6 });
  }
  S.cone(M.brass, x + fx * 0.06, y + 0.292, z + fz * 0.06, 0.008, 0.02, { seg: 4, rx: Math.PI });
}

export function buildTrolley(S, M, x, z, rnd) {
  // the deck on its frame, two wheels and two castors, the tall handle
  S.box(M.bench, x, 0.33, z, 1.5, 0.05, 0.8);
  for (const e of [-1, 1]) {
    S.box(M.iron, x, 0.29, z + e * 0.38, 1.5, 0.04, 0.04);
    S.ring(M.iron, x - 0.4, 0.17, z + e * 0.44, 0.14, 0.03, 'z', { seg: 12, tube: 5 });
    for (let i = 0; i < 6; i++) S.rod(M.iron, [x - 0.4, 0.17, z + e * 0.44], [x - 0.4 + Math.cos(i * 1.047) * 0.14, 0.17 + Math.sin(i * 1.047) * 0.14, z + e * 0.44], 0.008, { seg: 4 });
    S.ring(M.iron, x + 0.55, 0.09, z + e * 0.3, 0.06, 0.025, 'z', { seg: 8, tube: 4 });
    S.rod(M.iron, [x + 0.55, 0.09, z + e * 0.3], [x + 0.55, 0.3, z + e * 0.3], 0.015, { seg: 4 });
    S.rod(M.iron, [x + 0.74, 0.3, z + e * 0.36], [x + 0.84, 1.05, z + e * 0.36], 0.018, { seg: 5 });
  }
  S.rod(M.iron, [x - 0.4, 0.17, z - 0.44], [x - 0.4, 0.17, z + 0.44], 0.015, { seg: 5 });
  S.rod(M.iron, [x + 0.84, 1.05, z - 0.36], [x + 0.84, 1.05, z + 0.36], 0.02, { seg: 5 });
  // two or three trunks on it, a cage on top
  let y = 0.355;
  const n = 2 + (rnd() > 0.5 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const w = 1.05 - i * 0.14 - rnd() * 0.1;
    const h = 0.34 + rnd() * 0.1;
    buildTrunk(S, M, x - 0.08 + (rnd() - 0.5) * 0.1, y, z, w, h, 0.58 - i * 0.05, (rnd() - 0.5) * 0.3, i === 1 ? M.leather2 : M.leather);
    y += h;
  }
  if (rnd() > 0.25) buildCage(S, M, x - 0.1, y, z + (rnd() - 0.5) * 0.1, rnd);
}

export function buildFence(S, M, x0, x1, z, { pitch = 0.17 } = {}) {
  for (let x = x0; x <= x1 + 1e-3; x += 2.38) S.box(M.fence, x, 0.66, z + 0.05, 0.11, 1.32, 0.11);
  for (const y of [0.35, 0.95]) S.box(M.fence, (x0 + x1) / 2, y, z + 0.03, x1 - x0, 0.08, 0.04);
  for (let x = x0 + 0.1; x < x1; x += pitch) {
    S.box(M.fence, x, 0.6, z, 0.075, 1.0, 0.022);
    S.cone(M.fence, x, 1.1, z, 0.053, 0.08, { seg: 4, ry: Math.PI / 4 });
  }
}

// a sash window in a wall facing −z: the stone sill and lintel, the frame, the glazing bars, the lit room behind
function sash(S, M, x, y, z, w, h) {
  S.box(M.ashlar, x, y - 0.07, z - 0.06, w + 0.3, 0.14, 0.34);
  S.box(M.ashlar, x, y + h + 0.13, z - 0.02, w + 0.4, 0.26, 0.3);
  const zi = z + 0.12; // the frame, set back in the reveal
  for (const e of [-1, 1]) S.box(M.frame, x + e * (w / 2 - 0.035), y + h / 2, zi, 0.07, h, 0.07);
  for (const yy of [y + 0.035, y + h / 2, y + h - 0.035]) S.box(M.frame, x, yy, zi, w, 0.07, 0.07);
  S.box(M.frame, x, y + h / 2, zi, 0.035, h, 0.04);
  for (const yy of [y + h * 0.25, y + h * 0.75]) S.box(M.frame, x, yy, zi, w, 0.03, 0.04);
  // (the room: warm glass, a blind half down, a lamp’s brighter patch low on one side)
  S.box(M.window, x, y + h / 2, zi + 0.05, w, h, 0.02);
  S.box(M.blind, x, y + h * 0.84, zi + 0.035, w - 0.08, h * 0.3, 0.012);
}

export function buildHouse(S, M, H = HOUSE) {
  const front = H.z - H.d / 2; // the wall facing the platform
  const wins = [-4.6, -2.3, 2.7, 4.9];
  const door = 0.4;
  // the front wall with its openings cut, the other three, the gables
  const holes = [...wins.map((x) => [-x, 1.05, 1.1, 1.75, 0]), [-door, 0.12, 1.3, 2.75, 0.5]];
  // (the plate is drawn in xy facing +z; turned half about to face the platform, so x is mirrored)
  S.plate(M.stone, pierced(H.w, H.h, holes), 0.42, { at: [H.x, 0, front + 0.21], ry: Math.PI });
  S.box(M.stone, H.x, H.h / 2, H.z + H.d / 2 - 0.2, H.w, H.h, 0.4);
  for (const e of [-1, 1]) {
    S.box(M.stone, H.x + e * (H.w / 2 - 0.2), H.h / 2, H.z, 0.4, H.h, H.d - 0.8);
    const gable = new THREE.Shape();
    gable.moveTo(-H.d / 2, 0);
    gable.lineTo(H.d / 2, 0);
    gable.lineTo(0, H.rise);
    gable.closePath();
    S.plate(M.stone, gable, 0.4, { at: [H.x + e * (H.w / 2 - 0.2), H.h, H.z], ry: Math.PI / 2 });
    // a window high in each gable end, lit: the stationmaster’s rooms
    const gx = H.x + e * (H.w / 2 + 0.01);
    S.box(M.window, gx, H.h + 0.75, H.z, 0.02, 1.1, 0.8);
    S.box(M.ashlar, gx + e * 0.03, H.h + 0.14, H.z, 0.14, 0.12, 1.1);
    S.box(M.ashlar, gx + e * 0.03, H.h + 1.38, H.z, 0.14, 0.16, 1.1);
    S.box(M.frame, gx + e * 0.02, H.h + 0.75, H.z, 0.04, 1.1, 0.04);
    S.box(M.frame, gx + e * 0.02, H.h + 0.75, H.z, 0.04, 0.04, 0.8);
    for (const s of [-1, 1]) S.box(M.frame, gx + e * 0.02, H.h + 0.75, H.z + s * 0.4, 0.04, 1.1, 0.05);
    // the quoins up the front corners, long and short
    for (let i = 0; i < 9; i++) S.box(M.ashlar, H.x + e * (H.w / 2 - (i % 2 ? 0.2 : 0.32)), 0.25 + i * 0.46, front - 0.03, i % 2 ? 0.4 : 0.64, 0.4, 0.1);
    // a bargeboard down each slope of the gable
    for (const s of [-1, 1]) S.box(M.frame, H.x + e * (H.w / 2 + 0.32), H.h + H.rise / 2 + 0.05, H.z + s * (H.d / 4 + 0.1), 0.05, 0.22, Math.hypot(H.d / 2 + 0.3, H.rise) + 0.1, { rx: s * Math.atan2(H.rise, H.d / 2) });
  }
  // the plinth either side of the door, the string course under the eaves
  const dl = H.x + door - 0.8;
  const dr = H.x + door + 0.8;
  S.box(M.ashlar, (H.x - H.w / 2 + dl) / 2, 0.25, front - 0.04, dl - (H.x - H.w / 2), 0.5, 0.1);
  S.box(M.ashlar, (H.x + H.w / 2 + dr) / 2, 0.25, front - 0.04, H.x + H.w / 2 - dr, 0.5, 0.1);
  S.box(M.ashlar, H.x, H.h - 0.12, front - 0.04, H.w + 0.1, 0.2, 0.12);
  const windows = [];
  for (const x of wins) {
    sash(S, M, H.x + x, 1.05, front, 1.1, 1.75);
    windows.push([H.x + x, front]);
  }
  // the door set back in its arch: the leaf’s boards and panels, the knob, a fanlight lit over it, the step
  const dx = H.x + door;
  S.box(M.darkoak, dx, 1.2, front + 0.36, 1.3, 2.3, 0.08);
  for (const e of [-1, 1]) for (const yy of [0.7, 1.7]) S.box(M.doorPanel, dx + e * 0.3, yy, front + 0.31, 0.42, 0.7, 0.03);
  S.ball(M.brass, dx + 0.48, 1.2, front + 0.28, 0.045, { seg: 8 });
  S.box(M.frame, dx, 2.36, front + 0.34, 1.3, 0.07, 0.1);
  S.box(M.window, dx, 2.62, front + 0.38, 1.2, 0.5, 0.02);
  for (const a of [-0.5, 0, 0.5]) S.box(M.frame, dx + Math.sin(a) * 0.22, 2.4 + Math.cos(a) * 0.22, front + 0.35, 0.03, 0.46, 0.04, { rz: -a });
  S.box(M.ashlar, dx, 0.06, front - 0.2, 1.9, 0.12, 0.7);
  const arch = new THREE.Shape();
  arch.absarc(0, 0, 0.83, 0, Math.PI, false);
  arch.absarc(0, 0, 0.65, Math.PI, 0, true);
  S.plate(M.ashlar, arch, 0.12, { at: [dx, 2.37, front - 0.03] });
  for (const e of [-1, 1]) S.box(M.ashlar, dx + e * 0.74, 1.25, front - 0.03, 0.18, 2.26, 0.12);

  // the roof: two slopes of slate proud of the walls, the ridge, the gutter, two chimney stacks and their pots
  const pitch = Math.atan2(H.rise, H.d / 2);
  const run = Math.hypot(H.d / 2, H.rise) + 0.55;
  for (const s of [-1, 1]) {
    const off = (run / 2 - 0.02) * Math.cos(pitch);
    S.box(M.slate, H.x, H.h + H.rise - (run / 2) * Math.sin(pitch) + 0.1, H.z + s * off, H.w + 0.7, 0.12, run, { rx: s * pitch });
    // (courses of slate: a lip every half metre down the slope, so the roof is not one sheet)
    for (let k = 0.5; k < run - 0.1; k += 0.5) S.box(M.slate, H.x, H.h + H.rise - k * Math.sin(pitch) + 0.165, H.z + s * k * Math.cos(pitch), H.w + 0.7, 0.03, 0.5, { rx: s * (pitch - 0.05) });
    S.rod(M.iron, [H.x - H.w / 2 - 0.3, H.h + 0.02, H.z + s * (H.d / 2 + 0.42)], [H.x + H.w / 2 + 0.3, H.h + 0.02, H.z + s * (H.d / 2 + 0.42)], 0.06, { seg: 6 });
  }
  S.box(M.ashlar, H.x, H.h + H.rise + 0.14, H.z, H.w + 0.7, 0.16, 0.26);
  S.rod(M.iron, [H.x - H.w / 2 - 0.25, H.h, front - 0.4], [H.x - H.w / 2 - 0.25, 0.1, front - 0.1], 0.045, { seg: 6 });
  for (const cx of [-3.6, 3.9]) {
    S.box(M.stone, H.x + cx, H.h + H.rise + 0.2, H.z + 0.5, 0.95, 2.3, 0.7);
    S.box(M.ashlar, H.x + cx, H.h + H.rise + 1.36, H.z + 0.5, 1.1, 0.14, 0.85);
    for (const e of [-0.24, 0.24]) {
      S.cyl(M.pot, H.x + cx + e, H.h + H.rise + 1.68, H.z + 0.5, 0.11, 0.14, 0.5, 'y', { seg: 8 });
      S.ring(M.pot, H.x + cx + e, H.h + H.rise + 1.92, H.z + 0.5, 0.115, 0.022, 'y', { seg: 8, tube: 4 });
    }
  }
  return { windows, front, door: dx };
}

export function buildCanopy(S, M, H = HOUSE) {
  const front = H.z - H.d / 2;
  const { z0, y } = H.canopy;
  const x0 = H.x - H.w / 2 - 1;
  const x1 = H.x + H.w / 2 + 1;
  const yw = y + 0.45; // m: where it meets the wall
  const span = front - z0;
  const slope = Math.atan2(yw - y, span);
  // the columns: plinth, shaft, capital, and a bracket curling out each way under the beam
  const cols = [];
  for (let x = x0 + 0.5; x <= x1 - 0.4; x += (x1 - x0 - 1) / 4) cols.push(x);
  const cz = z0 + 0.4;
  for (const x of cols) {
    S.cyl(M.column, x, 0.15, cz, 0.16, 0.2, 0.3, 'y', { seg: 8 });
    S.cyl(M.column, x, 0.5, cz, 0.1, 0.13, 0.4, 'y', { seg: 8 });
    S.cyl(M.column, x, 1.95, cz, 0.065, 0.085, 2.5, 'y', { seg: 10 });
    S.ring(M.column, x, 0.72, cz, 0.095, 0.025, 'y', { seg: 10, tube: 5 });
    S.cyl(M.column, x, y - 0.24, cz, 0.13, 0.07, 0.14, 'y', { seg: 8 });
    for (const e of [-1, 1]) {
      S.ring(M.column, x + e * 0.75, y - 0.92, cz, 0.75, 0.022, 'z', { seg: 10, tube: 4, arc: Math.PI / 2, turn: e > 0 ? Math.PI / 2 : 0 });
      S.ring(M.column, x + e * 0.38, y - 0.52, cz, 0.16, 0.014, 'z', { seg: 10, tube: 4 });
    }
    S.ring(M.column, x, y - 0.92, cz + 0.75, 0.75, 0.022, 'x', { seg: 10, tube: 4, arc: Math.PI / 2, turn: Math.PI });
    // a rafter from the beam back to the wall
    S.box(M.darkoak, x, (y + yw) / 2 - 0.1, (cz + front) / 2, 0.09, 0.16, span - 0.3, { rx: -slope });
  }
  S.box(M.column, (x0 + x1) / 2, y - 0.12, cz, x1 - x0, 0.14, 0.1);
  // the roof’s boards and the lead over them, proud of the beam; the valance with its saw teeth along the front and the ends
  S.box(M.boards, (x0 + x1) / 2, (y + yw) / 2, (z0 + front) / 2, x1 - x0, 0.05, Math.hypot(span, yw - y) + 0.1, { rx: -slope });
  S.box(M.slate, (x0 + x1) / 2, (y + yw) / 2 + 0.05, (z0 + front) / 2, x1 - x0 + 0.1, 0.04, Math.hypot(span, yw - y) + 0.16, { rx: -slope });
  S.box(M.valance, (x0 + x1) / 2, y - 0.16, z0, x1 - x0, 0.3, 0.03);
  for (let x = x0 + 0.11; x < x1; x += 0.22) S.box(M.valance, x, y - 0.31, z0, 0.156, 0.156, 0.03, { rz: Math.PI / 4 });
  for (const x of [x0, x1]) {
    S.box(M.valance, x, y + 0.06, (z0 + front) / 2, 0.03, 0.3, span, { rx: -slope });
    for (let z = z0 + 0.11; z < front; z += 0.22) S.box(M.valance, x, y - 0.09 + (z - z0) * Math.tan(slope), z, 0.03, 0.156, 0.156, { rx: Math.PI / 4 });
  }
  // two lanterns hung under it, and the clock on its bracket, a face each way along the platform
  const hung = [];
  for (const x of [cols[1] - 0.1, cols[3] + 0.1]) {
    const lz = (z0 + front) / 2;
    S.rod(M.iron, [x, y + 0.2, lz], [x, y - 0.42, lz], 0.012, { seg: 4 });
    S.cone(M.iron, x, y - 0.5, lz, 0.2, 0.12, { seg: 6 });
    S.cyl(M.lampglass, x, y - 0.62, lz, 0.13, 0.09, 0.24, 'y', { seg: 6, open: true });
    S.ball(M.mantle, x, y - 0.62, lz, 0.05, { seg: 8 });
    S.cyl(M.iron, x, y - 0.76, lz, 0.09, 0.05, 0.04, 'y', { seg: 6 });
    hung.push([x, y - 0.62, lz]);
  }
  const clock = [cols[2], y - 0.95, (z0 + front) / 2 - 0.3];
  S.rod(M.iron, [clock[0], y + 0.2, clock[2]], [clock[0], clock[1] + 0.4, clock[2]], 0.025, { seg: 5 });
  S.cyl(M.iron, clock[0], clock[1], clock[2], 0.4, 0.4, 0.22, 'x', { seg: 24 });
  for (const e of [-1, 1]) {
    const fx = clock[0] + e * 0.112;
    S.cyl(M.clockface, fx, clock[1], clock[2], 0.35, 0.35, 0.006, 'x', { seg: 24 });
    S.ring(M.brass, fx, clock[1], clock[2], 0.365, 0.022, 'x', { seg: 24, tube: 5 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      S.box(M.soot, fx + e * 0.005, clock[1] + Math.cos(a) * 0.29, clock[2] + Math.sin(a) * 0.29, 0.006, i % 3 ? 0.05 : 0.09, 0.018, { rx: a });
    }
    // (the hands at eight minutes to nine: the feast is waiting)
    S.box(M.soot, fx + e * 0.008, clock[1] + 0.045, clock[2] + e * 0.085, 0.006, 0.2, 0.026, { rx: e * 1.08 });
    S.box(M.soot, fx + e * 0.008, clock[1] + 0.1, clock[2] + e * 0.075, 0.006, 0.29, 0.018, { rx: e * 0.64 });
    S.cyl(M.brass, fx + e * 0.01, clock[1], clock[2], 0.022, 0.022, 0.01, 'x', { seg: 8 });
  }
  // under it: a bench against the wall, milk churns, crates and a row of fire buckets
  buildBench(S, M, H.x - 3.4, front - 0.4);
  for (const [dx, dz] of [[2.0, -0.5], [2.45, -0.42], [2.2, -0.9]]) {
    S.cyl(M.churn, H.x + dx + 1.6, 0.3, front + dz, 0.17, 0.19, 0.6, 'y', { seg: 12 });
    S.cyl(M.churn, H.x + dx + 1.6, 0.67, front + dz, 0.11, 0.17, 0.14, 'y', { seg: 12 });
    S.cyl(M.churn, H.x + dx + 1.6, 0.76, front + dz, 0.14, 0.14, 0.05, 'y', { seg: 12 });
  }
  for (const [dx, y0, s] of [[5.8, 0, 0.6], [6.45, 0, 0.5], [6.0, 0.6, 0.45]]) {
    S.box(M.bench, H.x + dx, y0 + s / 2, front - 0.45, s + 0.1, s, s);
    for (const e of [-1, 1]) S.box(M.boards, H.x + dx, y0 + s / 2, front - 0.45 + e * (s / 2 + 0.008), s + 0.12, 0.07, 0.016, { rz: e * 0.6 });
  }
  S.box(M.frame, H.x + 3.8, 1.75, front - 0.06, 1.5, 0.07, 0.05);
  for (const dx of [3.3, 3.8, 4.3]) {
    S.cyl(M.bucket, H.x + dx, 1.5, front - 0.2, 0.14, 0.1, 0.26, 'y', { seg: 10, open: true });
    S.cyl(M.bucket, H.x + dx, 1.38, front - 0.2, 0.1, 0.1, 0.01, 'y', { seg: 10 });
    S.ring(M.iron, H.x + dx, 1.63, front - 0.2, 0.14, 0.008, 'z', { seg: 8, tube: 4, arc: Math.PI });
  }
  return { hung, clock, cols };
}

export function buildSignBoard(S, M, x, z, w = 3.5) {
  for (const e of [-1, 1]) {
    S.box(M.frame, x + e * (w / 2 + 0.08), 1.3, z, 0.12, 2.6, 0.12);
    S.ball(M.frame, x + e * (w / 2 + 0.08), 2.66, z, 0.09, { seg: 8 });
  }
  S.box(M.signBoard, x, 2.0, z, w, 0.72, 0.06);
  for (const dy of [-0.39, 0.39]) S.box(M.frame, x, 2.0 + dy, z, w + 0.04, 0.06, 0.1);
}

export function buildSignal(S, M, x, z, y = -0.9) {
  // a lattice post on its foot, the ladder, the arm pulled off, its spectacle and lamp
  const top = y + 7.2;
  for (const [ex, ez] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) S.rod(M.iron, [x + ex * 0.22, y, z + ez * 0.22], [x + ex * 0.1, top, z + ez * 0.1], 0.025, { seg: 4 });
  for (let i = 0; i < 9; i++) {
    const a = y + 0.3 + i * 0.75;
    const w = 0.22 - (i / 9) * 0.12;
    const w2 = 0.22 - ((i + 1) / 9) * 0.12;
    for (const e of [-1, 1]) {
      S.rod(M.iron, [x - w, a, z + e * w], [x + w2, a + 0.75, z + e * w2], 0.012, { seg: 4 });
      S.rod(M.iron, [x + e * w, a, z - w], [x + e * w2, a + 0.75, z + w2], 0.012, { seg: 4 });
    }
  }
  S.cone(M.iron, x, top, z, 0.12, 0.5, { seg: 4, ry: Math.PI / 4 });
  S.rod(M.iron, [x + 0.3, y, z + 0.4], [x + 0.14, top - 0.8, z + 0.3], 0.014, { seg: 4 });
  S.rod(M.iron, [x - 0.1, y, z + 0.4], [x - 0.1, top - 0.8, z + 0.3], 0.014, { seg: 4 });
  for (let h = y + 0.4; h < top - 1; h += 0.36) S.rod(M.iron, [x - 0.1, h, z + 0.38], [x + 0.26, h, z + 0.38], 0.01, { seg: 4 });
  const ay = top - 0.6;
  S.box(M.signalRed, x - 0.75, ay - 0.42, z + 0.16, 1.5, 0.26, 0.03, { rz: 0.6 });
  S.box(M.frame, x - 1.05, ay - 0.63, z + 0.178, 0.12, 0.27, 0.01, { rz: 0.6 });
  S.box(M.iron, x + 0.2, ay, z + 0.16, 0.36, 0.5, 0.03, { rz: 0.6 });
  S.cyl(M.signalGreen, x + 0.2, ay - 0.02, z + 0.2, 0.09, 0.09, 0.03, 'z', { seg: 10 });
  S.box(M.iron, x + 0.2, ay - 0.02, z + 0.3, 0.2, 0.24, 0.18);
}

export function buildPines(S, M, rnd, spots) {
  for (const [x, y, z] of spots) {
    const h = 9 + rnd() * 9;
    const r = h * (0.17 + rnd() * 0.05);
    S.cyl(M.bark, x, y + h * 0.2, z, 0.12, 0.26, h * 0.4, 'y', { seg: 5 });
    const tiers = 5;
    for (let i = 0; i < tiers; i++) {
      const k = i / tiers;
      S.cone(M.pine, x + (rnd() - 0.5) * 0.3, y + h * (0.2 + k * 0.62), z + (rnd() - 0.5) * 0.3, r * (1 - k * 0.78), h * 0.3, { seg: 7, ry: rnd() * 3 });
    }
  }
}
