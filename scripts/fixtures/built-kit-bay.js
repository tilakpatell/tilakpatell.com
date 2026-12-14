// The built kit’s test bay (scripts/built-kit-check.mjs): one hangar bay and
// the end of a hall seen through its door, built from the kit alone
// (src/lib/three/built/), with every kind of thing a station’s room is made
// of in it: a deck that mirrors, clad walls, ribs and roof beams, lamps you
// can see with real lights beside them, a grated catwalk, pipes, crates,
// barrels, a door frame, floor paint, and a shelf of the plain materials
// (chrome, gold, a clear coat, glass). The same builder calls serve both
// renderers: `lib` is library.js’s or libraryNodes.js’s.
//
//   buildBay({ lib, bevel }) → { rooms: [{ id, group, min, max, probe, floors: [Mesh], lamps }], hide: [] }
//     lamps: { spots: [{ at, to, colour, strength, angle, soft, reach }], points: [{ at, colour, strength, reach }] }
//     strengths in candela; a spot’s angle its cone’s half angle
//   VIEWS: { [name]: { eye, look } }, the fixed cameras

import * as THREE from 'three';
import { createBuilder } from '../../src/lib/three/built/builder.js';

export const VIEWS = {
  door: { eye: [-7.5, 1.7, 13.5], look: [1.5, 2.2, -6] },
  deck: { eye: [3, 0.9, 6], look: [-2, 0.6, -8] },
  shelf: { eye: [6.2, 1.6, 4.6], look: [9.2, 1.1, 0.6] },
  wall: { eye: [-9.6, 1.7, 2], look: [-11.4, 1.5, -1.5] },
  hall: { eye: [0, 1.7, -8], look: [0, 1.6, -30] },
  high: { eye: [-9.5, 5.6, 12], look: [4, 1, -8] },
};

const W = 12; // the bay’s half width
const D = 16; // and half depth
const H = 9;

// a floor: one plane, its UVs from where it lies (so it meets the next floor with no seam)
function floor(group, material, x0, x1, z0, z1, y = 0) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
  const tile = material.userData.tile || 2;
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * (x1 - x0)) / tile, (z0 + (1 - uv.getY(i)) * (z1 - z0)) / tile);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, material);
  m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  m.receiveShadow = true;
  m.matrixAutoUpdate = false;
  m.updateMatrix();
  group.add(m);
  return m;
}

function bay({ lib, bevel }) {
  const group = new THREE.Group();
  group.name = 'bay';
  const b = createBuilder(group, { bevel });
  const L = (n) => lib.get(n);
  const hull = L('hull');
  const floors = [floor(group, L('deck'), -W - 0.4, W + 0.4, -D - 0.4, D + 0.4)];
  // the shell: clad walls, the door’s wall cut for the opening, the roof
  b.span(L('wall'), -W - 0.6, -W, 0, H, -D - 0.6, D + 0.6);
  b.span(L('wall'), W, W + 0.6, 0, H, -D - 0.6, D + 0.6);
  b.span(L('wall'), -W, W, 0, H, D, D + 0.6);
  b.span(L('wall'), -W, -4, 0, H, -D - 0.6, -D).span(L('wall'), 4, W, 0, H, -D - 0.6, -D).span(L('wall'), -4, 4, 4.6, H, -D - 0.6, -D);
  b.span(L('panelDark'), -W - 0.6, W + 0.6, H, H + 0.5, -D - 0.6, D + 0.6);
  // ribs, a strip of amber light up each, and the beams they carry
  for (const z of [-11, -3.5, 4, 11.5]) {
    for (const s of [-1, 1]) {
      b.box(hull, 0.9, H, 0.7, s * (W - 0.45), H / 2, z);
      b.box(hull, 1.3, 0.3, 0.9, s * (W - 0.6), 1.1, z);
      b.box(hull, 3.2, 0.4, 0.45, s * (W - 1.7), H - 1.25, z, { rz: s * 0.72 });
      b.box(lib.glow('#ffb454', 3), 0.05, 2.6, 0.1, s * (W - 0.92), 2.9, z);
    }
    b.box(hull, W * 2, 0.8, 0.6, 0, H - 0.4, z).box(hull, W * 2, 0.2, 1.1, 0, H - 0.86, z);
  }
  for (const x of [-7, 0, 7]) b.box(hull, 0.45, 0.5, D * 2, x, H - 0.25, 0);
  // the lamps you can see: a housing, its lit face, its hangers
  const lit = [];
  for (const z of [-7.5, 0.5, 8.5])
    for (const x of [-4.2, 4.2]) {
      b.box(hull, 2.3, 0.32, 4.4, x, H - 1.2, z);
      b.box(lib.glow('#fff0dc', 4.5), 1.9, 0.04, 4, x, H - 1.38, z);
      for (const dz of [-1.7, 1.7]) b.tube(L('steel'), 0.04, 0.5, x, H - 0.8, z + dz, { sides: 12 });
      lit.push([x, H - 1.5, z]);
    }
  // the door: its frame, its warning stripes, a line of cold light round the opening
  for (const s of [-1, 1]) {
    b.box(hull, 0.6, 4.9, 1.6, s * 4.3, 2.45, -D + 0.1);
    b.box(L('hazard'), 0.06, 4.4, 1.0, s * 3.98, 2.3, -D + 0.1);
    b.box(lib.glow('#bfe8ff', 6), 0.07, 4.2, 0.07, s * 3.95, 2.25, -D + 0.95);
  }
  b.box(hull, 9.2, 0.7, 1.6, 0, 4.95, -D + 0.1).box(L('hazard'), 7.6, 0.06, 1.0, 0, 4.58, -D + 0.1).box(lib.glow('#bfe8ff', 6), 7.6, 0.07, 0.07, 0, 4.56, -D + 0.95);
  // the west catwalk: a grating you can see through, its rail, its brackets
  b.span(L('grate'), -W, -W + 2.4, 4, 4.05, -D + 0.5, D - 0.5, { bevel: 0 });
  b.span(hull, -W + 2.3, -W + 2.5, 3.8, 4.1, -D + 0.5, D - 0.5);
  for (let z = -D + 1; z <= D - 1; z += 2.5) b.box(L('steel'), 0.06, 1.05, 0.06, -W + 2.4, 4.6, z);
  for (const y of [4.6, 5.12]) b.box(L('steel'), 0.05, 0.05, D * 2 - 1, -W + 2.4, y, 0);
  for (const z of [-11, -3.5, 4, 11.5]) b.box(hull, 2.3, 0.22, 0.26, -W + 1.3, 3.85, z).box(hull, 2.5, 0.18, 0.22, -W + 1.2, 3.05, z, { rz: -0.62 });
  // pipes along the east wall, on their brackets
  for (const [y, r, m] of [
    [6.2, 0.13, 'copper'],
    [6.7, 0.19, 'steel'],
    [7.25, 0.12, 'paint:red'],
  ])
    b.tube(L(m), r, D * 2, W - 0.3, y, 0, { rx: Math.PI / 2, sides: 16 });
  for (const z of [-11, -3.5, 4, 11.5]) b.box(hull, 0.45, 1.5, 0.1, W - 0.3, 6.7, z + 0.6);
  // crates and barrels
  const crate = (name, s, x, z, y = 0, ry = 0) => b.box(L(`crate:${name}`), s, s, s, x, y + s / 2, z, { ry, bevel: 0.03 });
  crate('blue', 2, -8.6, 12.6, 0, 0.04);
  crate('sand', 2, -6.3, 13, 0, -0.06);
  crate('olive', 2, -7.5, 12.8, 2, 0.12);
  crate('grey', 1.1, -4.6, 11.6, 0, 0.5);
  crate('orange', 1.1, -9.3, 9.9, 0, 0.1);
  crate('blue', 1.1, -9.2, 10, 1.1, -0.2);
  for (const [x, z, p] of [
    [8.6, 11.4, 'red'],
    [9.4, 11.1, 'blue'],
    [9, 12.2, 'white'],
    [9.9, 12, 'red'],
  ]) {
    b.tube(L(`paint:${p}`), 0.31, 0.92, x, 0.46, z, { sides: 20, tile: 1 });
    for (const y of [0.25, 0.68]) b.tube(L(`paint:${p}`), 0.325, 0.04, x, y, z, { sides: 20 });
    b.tube(L('steel'), 0.28, 0.02, x, 0.93, z, { sides: 20 });
  }
  // the shelf of plain materials: what a probe and a mirror are for
  b.box(L('blackMetal'), 4.2, 0.9, 1.2, 9.4, 0.45, 0.6, { bevel: 0.03 });
  b.add(L('chrome'), new THREE.SphereGeometry(0.42, 48, 24), 8, 1.32, 0.6);
  b.add(L('gold'), new THREE.TorusKnotGeometry(0.26, 0.09, 128, 16), 9.1, 1.36, 0.6);
  b.box(L('redGloss'), 0.7, 0.5, 0.5, 10.1, 1.15, 0.6, { ry: 0.3, bevel: 0.04 });
  b.add(L('copper'), new THREE.CylinderGeometry(0.2, 0.2, 0.6, 32), 10.95, 1.2, 0.6);
  b.box(L('brushed'), 1.2, 1.6, 0.05, 9.4, 2.1, 1.19, { bevel: 0 });
  // a tank, clear coated, on its cradle
  b.tube(L('whiteGloss'), 0.8, 3, 6.5, 1.5, -9, { rz: Math.PI / 2, sides: 32 });
  for (const s of [-1, 1]) b.add(L('whiteGloss'), new THREE.SphereGeometry(0.8, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), 6.5 + s * 1.5, 1.5, -9, { rz: -s * (Math.PI / 2), sy: 0.5 });
  b.box(hull, 3.6, 0.2, 1.4, 6.5, 0.55, -9);
  for (const sx of [-1.3, 1.3]) for (const sz of [-0.75, 0.75]) b.tube(L('rubber'), 0.33, 0.22, 6.5 + sx, 0.33, -9 + sz, { rx: Math.PI / 2, sides: 20 });
  // floor paint, a hair over the deck
  const line = lib.get('paint:yellow');
  for (const s of [-1, 1]) b.box(line, 0.14, 0.008, D * 2 - 3, s * 5.2, 0.006, 0, { cast: false, bevel: 0 });
  b.box(L('hazard'), 8.2, 0.01, 1.1, 0, 0.007, -D + 1.6, { cast: false, bevel: 0 });
  // a work light on its stand
  b.tube(L('blackMetal'), 0.03, 2, -5, 1, -6, { sides: 12 });
  b.box(L('paint:yellow'), 0.6, 0.4, 0.14, -5, 2.1, -6, { ry: 2.3 });
  b.box(lib.glow('#ffe2b8', 9), 0.52, 0.32, 0.02, -5 + Math.sin(2.3) * 0.08, 2.1, -6 + Math.cos(2.3) * 0.08, { ry: 2.3, bevel: 0 });
  // a pane of glass by the door (a control booth’s window)
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.6), L('glass'));
  pane.position.set(-8, 2.2, -D + 0.02);
  group.add(pane);
  b.finish();
  return {
    id: 'bay',
    group,
    min: [-W, 0, -D],
    max: [W, H, D],
    probe: [0, 3.6, 2],
    floors,
    pane,
    lamps: {
      spots: [
        { at: [4.2, H - 1.5, 0.5], to: [1, 0, -1.5], colour: '#fff1de', strength: 1500, angle: 0.72, soft: 0.65, reach: 30 },
        { at: [-4.2, H - 1.5, 8.5], to: [-5, 0, 9], colour: '#fff1de', strength: 900, angle: 0.95, soft: 0.75, reach: 26 },
        { at: [-4.2, H - 1.5, -7.5], to: [-3, 0, -8], colour: '#e6f0ff', strength: 900, angle: 0.95, soft: 0.75, reach: 26 },
        { at: [4.2, H - 1.5, 8.5], to: [7.5, 0.5, 5], colour: '#fff1de', strength: 800, angle: 0.9, soft: 0.7, reach: 26 },
      ],
      points: [
        { at: [-5 + Math.sin(2.3) * 0.5, 2.1, -6 + Math.cos(2.3) * 0.5], colour: '#ffd9a8', strength: 60, reach: 14 },
        { at: [0, 4.2, -D + 1.6], colour: '#9fd8ff', strength: 90, reach: 18 },
      ],
    },
  };
}

function hall({ lib, bevel }) {
  const group = new THREE.Group();
  group.name = 'hall';
  const b = createBuilder(group, { bevel });
  const set = lib.room('concourse');
  const z0 = -D - 0.6;
  const z1 = -40;
  const floors = [floor(group, set.floor, -4, 4, z1, z0)];
  for (const s of [-1, 1]) b.span(set.wall, s < 0 ? -4.6 : 4, s < 0 ? -4 : 4.6, 0, 4.6, z1, z0);
  b.span(set.wall, -4.6, 4.6, 0, 4.6, z1 - 0.6, z1);
  b.span(set.ceil, -4.6, 4.6, 4.6, 5.2, z1 - 0.6, z0);
  for (const x of [-2.2, 2.2]) {
    b.box(lib.glow('#fff2e0', 5.5), 0.22, 0.05, z0 - z1 - 0.6, x, 4.57, (z0 + z1) / 2, { bevel: 0 });
    for (const s of [-1, 1]) b.box(lib.get('hull'), 0.07, 0.1, z0 - z1 - 0.4, x + s * 0.18, 4.55, (z0 + z1) / 2);
  }
  for (let z = z0 - 3; z > z1; z -= 5.5)
    for (const s of [-1, 1]) {
      b.box(lib.get('hull'), 0.3, 4.6, 0.5, s * 3.85, 2.3, z);
      b.box(lib.glow('#ffb454', 2.6), 0.03, 3.4, 0.05, s * 3.69, 2.2, z, { bevel: 0 });
    }
  for (const s of [-1, 1]) b.box(lib.glow('#7fd4ff', 2.6), 0.035, 0.035, z0 - z1 - 0.4, s * 3.96, 0.07, (z0 + z1) / 2, { bevel: 0 });
  b.finish();
  return {
    id: 'hall',
    group,
    min: [-4, 0, z1],
    max: [4, 4.6, z0],
    probe: [0, 2.3, (z0 + z1) / 2],
    floors,
    lamps: {
      spots: [
        { at: [0, 4.4, -21], to: [0, 0, -21], colour: '#fff0dc', strength: 240, angle: 1.0, soft: 0.8, reach: 14 },
        { at: [0, 4.4, -28], to: [0, 0, -28], colour: '#fff0dc', strength: 240, angle: 1.0, soft: 0.8, reach: 14 },
        { at: [0, 4.4, -35], to: [0, 0, -35], colour: '#fff0dc', strength: 240, angle: 1.0, soft: 0.8, reach: 14 },
      ],
      points: [{ at: [0, 3, -24], colour: '#ffe6cc', strength: 16, reach: 10 }],
    },
  };
}

export function buildBay(opts) {
  const rooms = [bay(opts), hall(opts)];
  return { rooms, hide: [], noShade: rooms.map((r) => r.pane).filter(Boolean) };
}
