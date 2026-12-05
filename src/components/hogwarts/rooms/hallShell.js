// The Great Hall’s shell (the design’s §4.4), built into the room’s kit:
// coursed masonry walls a metre thick with the windows set deep in them
// under moulded arches and stone tracery, a string course under the sills,
// oak panelling below it in framed and fielded panels, wall shafts between
// the bays carrying corbels, and on those a hammerbeam roof of nine trusses
// with its purlins and its ridge under the enchanted ceiling; the dais and
// its steps, the great window behind the high table, the doors at the foot.
// Static, merged by the kit: a draw a material.
//
//   panelling(box, from, to, h): framed and fielded oak along a wall; box(mat, u, y, w, h, proud, off) puts a board on it
//   hallShell(kit, plan) → { trusses: [z], cressets: [{ at: [x, y, z], side }], glass: [{ at, w, h, ry }] }
//     trusses: where each truss stands; cressets: where an iron basket of fire hangs on a shaft;
//     glass: the windows’ lights, set back in their reveals (for parts/glass.js)

import * as THREE from 'three';
import { HALL } from './plan/greatHall';
import { archPanel } from './parts/glass';
import { PROFILES, archMould, corbel, course, shaft, tracery } from './parts/stone';
import { hammerbeam } from './parts/roof';
import { doors } from './parts/furniture';

const W = HALL.width / 2;
const L = HALL.length / 2;
const DEEP = 0.62; // m the glass sits back from the wall’s face
const DROP = 3.6; // m below the wall plate a truss’s corbel sits
export const PANEL_H = 3.1;

// oak panelling along a wall: `from` → `to` along the wall’s own x, its face toward +z
// (box(mat, u, y, w, h, proud, off): a board on the wall, u along it, its foot at y, its middle `off` from the wall’s face)
export function panelling(box, from, to, h = PANEL_H) {
  const len = to - from;
  const mid = (from + to) / 2;
  box('oak', mid, 0, len, h, 0.04, 0.02);
  // the skirting, the middle rail and the top rail
  // (a wainscot under 2.2 m has one row of panels and no middle rail: two rows in a low one gave the upper a height
  // under nothing and its rail across the top rail, the Charms classroom's broken caps)
  const tall = h >= 2.2;
  box('darkoak', mid, 0, len, 0.3, 0.09, 0.045);
  if (tall) box('darkoak', mid, 1.12, len, 0.14, 0.07, 0.035);
  box('darkoak', mid, h - 0.2, len, 0.2, 0.08, 0.04);
  const n = Math.max(1, Math.round(len / 1.16));
  const bay = len / n;
  for (let i = 0; i <= n; i++) box('darkoak', from + i * bay, 0.3, 0.13, h - 0.5, 0.07, 0.035);
  for (let i = 0; i < n; i++) {
    const x = from + (i + 0.5) * bay;
    // the fielded panels: a low one and a tall one, each raised a little off its ground
    if (!tall) {
      box('oak', x, 0.42, bay - 0.37, h - 0.74, 0.035, 0.0575);
      continue;
    }
    box('oak', x, 0.42, bay - 0.37, 0.58, 0.035, 0.0575);
    box('oak', x, 1.38, bay - 0.37, h - 1.7, 0.035, 0.0575);
  }
}

export function hallShell(kit, plan) {
  const { wall, dais, peak } = HALL;
  // the floor in great flags; the dais and its three steps, each with a nosing
  kit.box('flags', 0, -0.3, 0, HALL.width + 2, 0.3, HALL.length + 2);
  kit.box('flags', 0, 0, -L + (L + dais.z) / 2 - 0.5, HALL.width, dais.height, L + dais.z + 1);
  for (let i = 0; i < dais.steps; i++) {
    const h = dais.height * (1 - (i + 1) / dais.steps) + 1e-3;
    if (h > 0.01) {
      kit.box('ashlar', 0, 0, dais.z + 0.2 + i * 0.4 + 0.2, HALL.width - 1, h, 0.4);
      kit.box('freestone', 0, h - 0.05, dais.z + 0.2 + i * 0.4 + 0.22, HALL.width - 0.96, 0.05, 0.44);
    }
  }
  kit.box('freestone', 0, dais.height - 0.05, dais.z + 0.02, HALL.width, 0.05, 0.1);

  const win = plan.windows[0];
  const bays = plan.windows.filter((w) => w.side > 0).map((w) => w.z);
  const sill = win.y;
  const glass = [];
  const cressets = [];
  // where the trusses stand: on the shafts between the bays, and two more over the dais
  const step = bays[1] - bays[0];
  const trusses = [];
  for (let z = bays[0] - step / 2 - step * 2; z <= bays.at(-1) + step / 2 + 0.1; z += step) trusses.push(z);

  for (const side of [-1, 1]) {
    const x = side * (W + 0.5);
    const ry = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    // (the wall’s own frame: u along it from the dais end for the far wall, v up, proud toward the room)
    const onWall = (mat, u, y, w, h, proud, off) => kit.box(mat, side * (W - off), y, u, proud, h, w);
    // the long wall, broken by the windows: below them, between them, above them
    kit.box('masonry', x, 0, 0, 1, sill, HALL.length);
    kit.box('masonry', x, sill + win.h, 0, 1, wall - sill - win.h + 0.6, HALL.length);
    let z0 = -L;
    for (const z of bays) {
      const a = z - win.w / 2;
      kit.box('masonry', x, sill, (z0 + a) / 2, 1, win.h, a - z0);
      z0 = z + win.w / 2;
    }
    kit.box('masonry', x, sill, (z0 + L) / 2, 1, win.h, L - z0);
    for (const z of bays) {
      // the stone round each light’s pointed head, a roll round the arch, the tracery in it
      kit.add('masonry', archPanel(win.w, win.h, 0.98), { at: [x, sill, z], ry });
      kit.add('freestone', archMould(win.w, win.h, PROFILES.roll), { at: [side * W, sill, z], ry });
      kit.add('freestone', tracery(win.w, win.h, { lights: 2, bar: 0.15, depth: 0.2 }), { at: [side * (W + DEEP), sill, z], ry });
      // the sill, sloped down into the room
      kit.box('freestone', side * (W + DEEP / 2 + 0.02), sill - 0.16, z, DEEP + 0.1, 0.2, win.w, { rz: side * 0.22 });
      glass.push({ at: [side * (W + DEEP + 0.03), sill, z], w: win.w, h: win.h, ry });
    }
    // the string course under the sills and the cornice where the roof begins
    const along = side > 0 ? -L : L;
    kit.add('freestone', course(PROFILES.string, HALL.length), { at: [side * W, sill - 0.42, along], ry });
    kit.add('freestone', course(PROFILES.cornice, HALL.length), { at: [side * W, wall - 0.5, along], ry });
    // the panelling below, in framed and fielded oak, a moulded rail along its top
    panelling(onWall, -L + 0.1, L - 0.1);
    kit.add('darkoak', course(PROFILES.rail, HALL.length - 0.2), { at: [side * (W - 0.04), PANEL_H, along + (side > 0 ? 0.1 : -0.1)], ry });
    // the shafts between the bays, each to a corbel under its truss
    const top = wall - DROP;
    for (const z of trusses) {
      const over = plan.fire.some((f) => Math.abs(f.at[2] - z) < 2.4); // (over a fireplace: the shaft starts on a corbel above its hood)
      const y0 = over ? 5.4 : 0;
      kit.add('freestone', shaft(0.19, top - 0.5 - y0, { base: over ? 0.01 : 0.62, cap: 0.55, seg: 14 }), { at: [side * (W - 0.2), y0, z] });
      if (over) kit.add('freestone', corbel(0.6, 0.55, 0.34), { at: [side * W, y0 - 0.55, z], ry });
      kit.add('freestone', corbel(0.9, 0.5, 0.5), { at: [side * W, top - 0.5, z], ry });
      if (!over && Math.abs(z) < L - 3) cressets.push({ at: [side * (W - 0.75), 4.05, z], side });
    }
  }
  // the end walls up into the gable: the dais end round the great window, the doors’ end round the doors
  const g = plan.great;
  for (const [z, open] of [
    [-L - 0.5, g],
    [L + 0.5, { x: 0, w: HALL.doors.width + 1.6, h: HALL.doors.height + 0.2, y: 0 }],
  ]) {
    const side = (HALL.width - open.w) / 2;
    kit.box('masonry', -W + side / 2, 0, z, side, peak + 1, 1);
    kit.box('masonry', W - side / 2, 0, z, side, peak + 1, 1);
    if (open.y > 0) kit.box('masonry', 0, 0, z, open.w, open.y, 1);
    kit.box('masonry', 0, open.y + open.h, z, open.w, peak + 1 - open.y - open.h, 1);
  }
  // the great window: its arch moulded in two orders, four lights and a wheel in its head
  kit.add('masonry', archPanel(g.w, g.h, 0.98), { at: [0, g.y, -L - 0.5] });
  kit.add('freestone', archMould(g.w, g.h, PROFILES.roll.map(([o, z]) => [o * 1.6, z * 1.6])), { at: [0, g.y, -L] });
  kit.add('freestone', tracery(g.w, g.h, { lights: 4, bar: 0.2, depth: 0.3 }), { at: [0, g.y, -L - DEEP] });
  kit.box('freestone', 0, g.y - 0.2, -L - DEEP / 2, g.w, 0.22, DEEP + 0.1, { rx: 0.2 });
  kit.add('freestone', course(PROFILES.string, HALL.width), { at: [-W, g.y - 0.45, -L] });
  glass.push({ at: [0, g.y, -L - DEEP - 0.03], w: g.w, h: g.h, ry: 0 });
  // the panelling across the dais end, and either side of the doors
  panelling((mat, u, y, w, h, proud, off) => kit.box(mat, u, y, -L + off, w, h, proud), -W + 0.1, W - 0.1, PANEL_H + 0.1);
  const byDoors = (mat, u, y, w, h, proud, off) => kit.box(mat, u, y, L - off, w, h, proud);
  panelling(byDoors, HALL.doors.width / 2 + 0.9, W - 0.1);
  panelling(byDoors, -W + 0.1, -HALL.doors.width / 2 - 0.9);
  // the doors at the hall’s foot, a moulded arch over them
  doors(kit, { at: [0, 0, L - 0.05], ry: Math.PI, w: HALL.doors.width, h: HALL.doors.height + 1.2, open: 0 });

  // the roof: a hammerbeam truss on every pair of corbels, the purlins and the ridge along them
  for (const z of trusses) kit.add('roofoak', hammerbeam({ half: W, spring: wall, peak, drop: DROP, reach: 2.8, thick: 0.44 }), { at: [0, 0, z] });
  const rise = peak - wall;
  const slope = Math.atan2(rise, W);
  for (const side of [-1, 1]) {
    for (const k of [0.3, 0.62]) kit.box('roofoak', side * W * (1 - k), wall + rise * k + 0.12, 0, 0.34, 0.3, HALL.length, { rz: -side * slope });
    kit.box('roofoak', side * (W - 0.18), wall - 0.02, 0, 0.4, 0.3, HALL.length);
  }
  kit.box('roofoak', 0, peak - 0.1, 0, 0.3, 0.42, HALL.length);
  return { trusses, cressets, glass };
}

// an iron basket of fire on a bracket out of the wall (its flame and its wash are the room’s)
export function cresset(kit, { at, side }) {
  const [x, y, z] = at;
  const arm = new THREE.BoxGeometry(0.62, 0.05, 0.05);
  kit.add('iron', arm, { at: [x + side * 0.3, y - 0.12, z] });
  kit.box('iron', x + side * 0.42, y - 0.6, z, 0.04, 0.5, 0.04, { rz: side * 0.7 });
  kit.cyl('iron', x, y - 0.14, z, 0.2, 0.11, 0.26, { seg: 10, open: true });
  kit.cyl('iron', x, y + 0.1, z, 0.215, 0.215, 0.03, { seg: 10 });
  kit.cyl('iron', x, y - 0.16, z, 0.11, 0.11, 0.03, { seg: 10 });
  kit.cyl(kit.paint('#241208', { rough: 1 }), x, y - 0.1, z, 0.17, 0.1, 0.16, { seg: 8 });
}
