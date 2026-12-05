// The Slytherin common room (the design’s §4.4, and docs/superpowers/specs/
// 2026-12-03-hogwarts-houses-design.md): a long low room under the Black
// Lake, in through a bare stretch of dungeon wall that slides back at the
// password. One long wall is all glass into the lake (it lies south of the
// castle, so the glass faces south): green water, weed, fish going by, an
// eel, now and then the giant squid’s arm; the lake’s light moves over the
// floor and the ceiling near it. The ceiling is carved dark oak in deep
// coffers on stone corbels; the walls rough cold stone panelled in carved
// oak to the shoulder. At the west end a chimneypiece the height of the room,
// serpents in silver along its frieze, the fire in it small and green at its
// heart. Carved high-backed chairs at a long carved table, black leather
// sofas, green lamps on chains, a chess game by the glass, a cabinet of the
// house’s old silver. Cold and green, the lake humming through the glass.
// The Bloody Baron drifts through and says nothing.

import * as THREE from 'three';
import { uniform } from 'three/tsl';
import { HOUSES } from '../../rules/sorting';
import { commonRoom, lowTable, sofa } from './shared';
import { carvedChair, trunk } from './furnish';
import { lakeMaterial, caustics } from './lake';
import { createRoomSound } from './sound';
import { createBanners } from '../banners';
import { chain, frame, table } from '../parts/furniture';
import { PROFILES, course } from '../parts/stone';
import { archPanel } from '../parts/glass';
import { bookpile, candlestick, cushion, sconce } from './dress';

const W = 11; // m from the middle to the end walls (the room runs along x)
const L = 4.5; // m to the long walls (+z is the lake’s)
const H = 3.4;
const [GREEN, SILVER] = HOUSES.slytherin.colours;
const PANES = [-7.2, -2.4, 2.4, 7.2]; // the lake windows’ middles along the glass wall
const PANE = 3.4; // m wide
const SILL = 0.45;
const HEAD = 3.0;
const SQUID_EVERY = 45; // s between the squid’s passes, unless it’s called

// the chimneypiece: jambs carved as coiled columns, a deep frieze with serpents in silver
// along it, an overmantel of carved panels to the ceiling; a narrow deep firebox
function chimneypiece(kit, { at, ry }) {
  const f = frame(kit, { at, ry });
  const silver = kit.paint(SILVER, { rough: 0.3, metal: 0.9 });
  const w = 1.6;
  const h = 1.4;
  f.box('stonedark', 0, 0, -0.5, 4.2, H, 0.6);
  for (const x of [-1, 1]) {
    f.box('masonrydark', x * (w / 2 + 0.3), 0, 0, 0.6, h + 0.2, 0.7);
    // (a jamb’s coil: rings stacked up it, each turned a little)
    for (let i = 0; i < 9; i++) f.add('masonrydark', new THREE.TorusGeometry(0.17, 0.05, 6, 14).rotateX(Math.PI / 2), { x: x * (w / 2 + 0.3), y: 0.15 + i * 0.15, z: 0.38, ry: i * 0.6 });
  }
  f.box('masonrydark', 0, h + 0.2, 0, w + 1.6, 0.55, 0.78);
  f.add('masonrydark', course(PROFILES.cornice, w + 1.9), { x: -(w + 1.9) / 2, y: h + 0.75, z: 0.3 });
  // the serpents along the frieze: two, their bodies a wave of silver scales meeting at a boss
  for (const side of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const x = side * (0.18 + i * 0.075);
      f.add(silver, new THREE.SphereGeometry(0.05 - i * 0.002, 8, 6), { x, y: h + 0.47 + Math.sin(i * 0.9) * 0.09, z: 0.4, scale: [1.3, 0.8, 0.6] });
    }
    f.add(silver, new THREE.ConeGeometry(0.06, 0.14, 8).rotateZ(side * Math.PI / 2), { x: side * 0.12, y: h + 0.47, z: 0.42 });
  }
  f.add(silver, new THREE.SphereGeometry(0.09, 12, 8), { y: h + 0.47, z: 0.42 });
  // the overmantel: carved oak panels to the ceiling
  f.box('darkoak', 0, h + 0.9, -0.05, w + 1.2, H - h - 0.9, 0.3);
  for (const x of [-0.75, 0, 0.75]) {
    f.box('oak', x, h + 1.05, 0.12, 0.6, H - h - 1.25, 0.03);
    f.add('darkoak', new THREE.TorusGeometry(0.16, 0.025, 5, 16), { x, y: h + 1.05 + (H - h - 1.25) / 2, z: 0.15 });
  }
  // the firebox: soot, a fireback, the logs, the embers
  const soot = kit.paint('#0e0c0a', { rough: 1 });
  f.box(soot, 0, 0, -0.18, w, h + 0.2, 0.06);
  for (const x of [-w / 2, w / 2]) f.box(soot, x, 0, 0.05, 0.06, h + 0.2, 0.5);
  f.box('iron', 0, 0.05, -0.12, w * 0.6, h * 0.5, 0.03);
  f.box('flags', 0, 0, 0.55, w + 1.4, 0.06, 0.7);
  const log = kit.paint('#2a1c10', { rough: 1, scan: 'wood', metres: 0.7, strength: 0.7 });
  for (const [x, y, z, r] of [[-0.1, 0.12, 0.05, 0.07], [0.12, 0.12, 0.15, 0.065], [0, 0.24, 0.1, 0.06]]) f.cyl(log, x, y, z, r, r, 0.8, { seg: 8, rz: Math.PI / 2 });
  const ember = kit.glow('#3aff8a', 1.3);
  for (let i = 0; i < 6; i++) f.add(ember, new THREE.SphereGeometry(0.05 + (i % 2) * 0.02, 6, 4), { x: (i / 5 - 0.5) * 0.7, y: 0.06, z: 0.12 + (i % 3) * 0.05, scale: [1.3, 0.5, 1] });
  const [x, z] = f.to(0, 0.1);
  return [x, at[1] + 0.1, z];
}

// the coffered ceiling: beams both ways on corbels at the walls, deep panels between, a boss at every crossing
function coffers(kit) {
  const nx = 11;
  const nz = 4;
  kit.box('darkoak', 0, H, 0, W * 2 + 1, 0.3, L * 2 + 1);
  for (let i = 0; i <= nx; i++) {
    const x = -W + (i * W * 2) / nx;
    kit.box('darkoak', x, H - 0.38, 0, 0.26, 0.38, L * 2);
    for (const z of [-L + 0.15, L - 0.15]) kit.box('masonrydark', x, H - 0.75, z, 0.34, 0.37, 0.3);
  }
  for (let j = 0; j <= nz; j++) {
    const z = -L + (j * L * 2) / nz;
    kit.box('darkoak', 0, H - 0.3, z, W * 2, 0.3, 0.2);
  }
  // (the panels: a raised field in each coffer, and a carved boss at each crossing)
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = -W + ((i + 0.5) * W * 2) / nx;
    const z = -L + ((j + 0.5) * L * 2) / nz;
    kit.box('oak', x, H - 0.08, z, 1.3, 0.04, 1.6);
  }
  for (let i = 1; i < nx; i++) for (let j = 1; j < nz; j++) kit.add('darkoak', new THREE.SphereGeometry(0.1, 8, 6), { at: [-W + (i * W * 2) / nx, H - 0.42, -L + (j * L * 2) / nz], scale: [1, 0.6, 1] });
}

export default commonRoom({
  id: 'slytherin',
  name: 'The Slytherin common room',
  house: 'slytherin',
  bounds: { x0: -W + 0.6, x1: W - 0.6, z0: -L + 0.6, z1: L - 0.6 },
  colliders: [
    { kind: 'box', at: [-W + 0.6, 0], w: 1.4, d: 3.2, turn: 0 },
    { kind: 'box', at: [-7.2, -1.3], w: 2.4, d: 0.9, turn: 0 },
    { kind: 'box', at: [-7.2, 1.3], w: 2.4, d: 0.9, turn: 0 },
    { kind: 'circle', at: [-7.2, 0], r: 0.55 },
    { kind: 'box', at: [0.5, -2.6], w: 4.6, d: 1.0, turn: 0 },
    { kind: 'box', at: [5.6, 3.0], w: 1.0, d: 0.9, turn: 0 },
    { kind: 'box', at: [2.4, -L + 0.4], w: 1.6, d: 0.6, turn: 0 },
    { kind: 'box', at: [-2.6, 2.6], w: 2.4, d: 0.9, turn: 0 },
  ],
  spawn: { at: [W - 1.4, 0, 0], yaw: Math.PI / 2 },
  floo: [-W + 2.2, 0],
  dorm: { at: [-3.6, -L + 1.0], to: 'slytherinDorm', name: 'The passage to the dormitories' },
  boardAt: [W - 2.6, -L + 1.3],
  ghostPath: [[-5, -1], [5, -1.5], [6, 1.5], [-4, 1.5]],
  // (the lake's green is the windows' and the hemisphere's; the hanging lamps burn a paler green-white under their
  // green shades, so the oak, the leather and the stone keep their own colours under them, where a lamp of the
  // shade's own green washed the whole room one green)
  light: { hemi: [0x6ab89c, 0x060c08, 0.42], points: [[-W + 1.8, 0.9, 0, 0xff9a4a, 7], [-2.4, 2.6, 3.0, 0xa8dcc0, 9], [4.8, 2.6, 3.0, 0xa8dcc0, 9], [0.5, 2.7, -2.4, 0xb4ecc8, 4], [-7.2, 2.6, 0, 0xb4ecc8, 3]] },
  full: 0.85,
  exposure: 1.45,
  shade: 0x08140f,
  // (for the paintings lane: the north wall over the panelling, clear of the sconces, the passage and the cabinet)
  hangs: [-6.6, -0.6, 4.2, 7].map((x) => ({ at: [x, 2.05, -L + 0.02], ry: 0, w: 1.0, h: 1.1 })),
  poses: {
    lake: { at: [-3, 1.5, -2], look: [3, 1.6, L] },
    nearLake: { at: [2.4, 1.5, 2.6], look: [2.4, 1.6, L + 1] },
    hearth: { at: [-2, 1.5, 0], look: [-W, 1.4, 0] },
    length: { at: [W - 1.4, 1.6, 0], look: [-W, 1.3, 0] },
    nearCeiling: { at: [0, 2.2, 0], look: [1.5, H, 0.8] },
  },
  make(kit, { renderer, group, toast, rt }) {
    // the walls: rough dark stone, the lake wall glass between stone piers
    kit.box('stonedark', -W - 0.5, 0, 0, 1, H, L * 2 + 2);
    kit.box('stonedark', 0, 0, -L - 0.5, W * 2, H, 1);
    kit.box('flags', 0, -0.3, 0, W * 2, 0.3, L * 2);
    // (the east wall, the bare one you came in through: a doorway where its stones have slid back)
    for (const z of [-2.95, 2.95]) kit.box('stonedark', W + 0.5, 0, z, 1, H, 4.1);
    kit.box('stonedark', W + 0.5, 2.3, 0, 1, H - 2.3, 1.8);
    kit.box(kit.paint('#0a0c0a'), W + 0.95, 0, 0, 0.1, 2.4, 2);
    let z0 = -W;
    for (const x of [...PANES, W + PANE]) {
      const a = x - PANE / 2;
      if (a > z0) kit.box('stonedark', (z0 + a) / 2, 0, L + 0.5, a - z0, H, 1);
      z0 = x + PANE / 2;
    }
    for (const x of PANES) {
      kit.box('stonedark', x, 0, L + 0.5, PANE, SILL, 1);
      kit.add('stonedark', archPanel(PANE, HEAD - SILL, 1, { point: 0.2, frame: 0.01 }), { at: [x, SILL, L + 0.5] });
      kit.box('stonedark', x, HEAD, L + 0.5, PANE, H - HEAD, 1);
      kit.box('freestone', x, SILL - 0.06, L - 0.12, PANE + 0.1, 0.08, 0.3);
    }
    coffers(kit);
    // carved oak panelling to the shoulder on the north wall and the west end, a rail along it
    for (let x = -W + 0.6; x < W - 0.6; x += 1.2) {
      kit.box('darkoak', x, 0, -L + 0.04, 1.2, 1.3, 0.08);
      kit.box('oak', x, 0.22, -L + 0.09, 0.9, 0.9, 0.03);
    }
    kit.add('darkoak', course(PROFILES.string, W * 2 - 1.2), { at: [-W + 0.6, 1.3, -L + 0.1], ry: 0 });
    // the chimneypiece at the west end
    const fireAt = chimneypiece(kit, { at: [-W + 0.4, 0, 0], ry: Math.PI / 2 });
    // black leather by the fire, and a sofa by the glass
    sofa(kit, { at: [-7.2, 0, -1.3], ry: 0, cloth: '#121614', len: 2.4 });
    sofa(kit, { at: [-7.2, 0, 1.3], ry: Math.PI, cloth: '#121614', len: 2.4 });
    lowTable(kit, { at: [-7.2, 0, 0], r: 0.55, mat: 'darkoak' });
    sofa(kit, { at: [-2.6, 0, 2.6], ry: Math.PI, cloth: '#1a221e', len: 2.4 });
    // the long carved table and its chairs
    table(kit, { at: [0.5, 0, -2.6], ry: 0, len: 4.6, w: 1.0, top: 0.78, mat: 'darkoak' });
    for (let i = 0; i < 4; i++) {
      carvedChair(kit, { at: [-1.2 + i * 1.15, 0, -3.45], ry: 0, cloth: '#1c2a22' });
      carvedChair(kit, { at: [-1.2 + i * 1.15, 0, -1.75], ry: Math.PI, cloth: '#1c2a22' });
    }
    carvedChair(kit, { at: [3.2, 0, -2.6], ry: -Math.PI / 2, cloth: GREEN });
    // the chess table by the glass, mid-game
    table(kit, { at: [5.6, 0, 3.0], ry: 0, len: 1.0, w: 0.9, top: 0.74 });
    carvedChair(kit, { at: [4.75, 0, 3.0], ry: Math.PI / 2, cloth: '#1c2a22' });
    carvedChair(kit, { at: [6.45, 0, 3.0], ry: -Math.PI / 2, cloth: '#1c2a22' });
    kit.box(kit.paint('#d8d4c4', { rough: 0.4 }), 5.6, 0.74, 3.0, 0.5, 0.02, 0.5);
    for (let i = 0; i < 16; i++) kit.box(kit.paint('#101412', { rough: 0.4 }), 5.6 - 0.1875 + (i % 4) * 0.125, 0.745, 3.0 - 0.1875 + Math.floor(i / 4) * 0.125, 0.062, 0.02, 0.062, (Math.floor(i / 4) + i) % 2 ? {} : { ry: 0 });
    for (let i = 0; i < 14; i++) kit.cyl(kit.paint(i % 2 ? '#101412' : '#e4e0d0', { rough: 0.35 }), 5.6 - 0.19 + ((i * 3) % 7) * 0.063, 0.765, 3.0 - 0.19 + ((i * 5) % 7) * 0.063, 0.012, 0.022, 0.05 + (i % 3) * 0.02, { seg: 6 });
    // the cabinet of old silver against the north wall
    const cab = frame(kit, { at: [2.4, 0, -L + 0.35], ry: 0 });
    cab.box('darkoak', 0, 0, 0, 1.6, 2.2, 0.5);
    cab.box(kit.glow('#2a3a34', 0.6), 0, 0.9, 0.26, 1.4, 1.1, 0.01);
    for (const y of [1.2, 1.6]) cab.box('darkoak', 0, y, 0.2, 1.4, 0.03, 0.2);
    const silver = kit.paint(SILVER, { rough: 0.25, metal: 0.95 });
    for (let i = 0; i < 5; i++) cab.cyl(silver, -0.5 + i * 0.25, 1.23, 0.15, 0.05, 0.07, 0.22 + (i % 2) * 0.1, { seg: 10 });
    for (let i = 0; i < 4; i++) cab.add(silver, new THREE.SphereGeometry(0.06, 10, 8), { x: -0.4 + i * 0.27, y: 1.68, z: 0.15 });
    // the green lamps on chains, down the room
    const lamps = [[-7.2, 0], [-2.4, 2.4], [0.5, -2.6], [5.6, 2.4], [8, -1]];
    for (const [x, z] of lamps) {
      chain(kit, [x, 2.45, z], [x, H - 0.4, z], { link: 0.06 });
      kit.cyl(kit.glow('#7cffb0', 1.5), x, 2.2, z, 0.12, 0.18, 0.26, { seg: 10 });
      kit.cyl('iron', x, 2.44, z, 0.2, 0.1, 0.07, { seg: 10 });
    }
    // silver sticks on the tables, sconces in green on the north wall
    const tapers = [
      ...[-8.5, -4.5, 5.5, 8.6].map((x) => sconce(kit, { at: [x, 1.95, -L + 0.08], ry: 0 })),
      candlestick(kit, { at: [-7.2, 0.455, 0.1], h: 0.2, mat: 'pewter' }),
      candlestick(kit, { at: [-0.4, 0.8, -2.6], h: 0.24, mat: 'pewter' }),
      candlestick(kit, { at: [1.4, 0.8, -2.6], h: 0.24, mat: 'pewter' }),
    ];
    cushion(kit, { at: [-6.5, 0.62, -1.25], ry: 0.2, colour: GREEN, s: 0.38 });
    cushion(kit, { at: [-3.2, 0.62, 2.55], ry: -0.3, colour: SILVER, s: 0.38 });
    bookpile(kit, { at: [-7.4, 0.455, -0.1], n: 3, seed: 5 });
    bookpile(kit, { at: [1.0, 0.8, -2.4], n: 2, seed: 9 });
    trunk(kit, { at: [-4.6, 0, -L + 0.9], ry: 0, colour: '#1e2420' });
    // the passage to the dormitories, in the north wall
    kit.box(kit.paint('#0a0c0a'), -3.6, 0, -L + 0.02, 1.3, 2.4, 0.06);
    kit.add('masonrydark', archPanel(1.3, 2.4, 0.2, { point: 0.5, frame: 0.2 }), { at: [-3.6, 0, -L + 0.06] });
    kit.box('darkoak', W - 2.6, 1.0, -L + 0.1, 1.9, 1.25, 0.08);
    // the lake through the glass, its light on the floor and the ceiling near it
    const uSquid = uniform(2);
    const lake = lakeMaterial(uSquid);
    const glass = new THREE.Group();
    const geos = [];
    for (const x of PANES) {
      const g = new THREE.PlaneGeometry(PANE + 0.1, HEAD - SILL + 0.1);
      geos.push(g);
      const m = new THREE.Mesh(g, lake);
      m.position.set(x, (SILL + HEAD) / 2, L + 0.6);
      m.rotation.y = Math.PI;
      glass.add(m);
      // (the glass is held in bronze: a frame and three bars)
      for (const dx of [-PANE / 4, 0, PANE / 4]) kit.box('brass', x + dx, SILL, L + 0.45, 0.05, HEAD - SILL - 0.3, 0.05);
      kit.box('brass', x, (SILL + HEAD) / 2, L + 0.45, PANE, 0.05, 0.05);
    }
    const shine = caustics({ from: L, axis: 'z', reach: 4.5, k: 0.14 });
    const dim = caustics({ from: L, axis: 'z', reach: 3.5, k: 0.07 });
    for (const y of [0.012, H - 0.12]) {
      const g = new THREE.PlaneGeometry(W * 2, L * 2);
      geos.push(g);
      const m = new THREE.Mesh(g, y < 1 ? shine : dim);
      m.rotation.x = y < 1 ? -Math.PI / 2 : Math.PI / 2;
      m.position.set(0, y, 0);
      m.renderOrder = 2;
      glass.add(m);
    }
    group.add(glass);
    const banners = createBanners([{ house: 'slytherin', at: [-W + 0.15, H - 0.2, -2.8], ry: Math.PI / 2 }, { house: 'slytherin', at: [-W + 0.15, H - 0.2, 2.8], ry: Math.PI / 2 }], { renderer, w: 1.1, h: 2.4 });
    group.add(banners.group);
    const sound = createRoomSound(rt, 'slytherin');
    let t = 7;
    let called = false;
    return {
      fires: [{ at: fireAt, w: 1.0, h: 0.8, tongues: 4, colour: '#ff8a3c' }],
      board: { w: 1.75, h: 1.12, at: [W - 2.6, 1.62, -L + 0.16], ry: 0 },
      rug: { colours: [GREEN, SILVER, '#101410'], r: 2.0, at: [-7.2, 0.01, 0] },
      tapers,
      flame: '#6affa0',
      shades: [{ kind: 'box', at: [5.6, 3.0], w: 1.2, d: 2.6 }],
      live: [
        {
          // (the squid’s pass: across the windows over fourteen seconds, every so often, or when it’s knocked for)
          step(dt) {
            t += dt;
            sound.step(dt);
            const k = (t % SQUID_EVERY) / 14;
            uSquid.value = k <= 1 ? k : 2;
          },
          dispose() {
            for (const g of geos) g.dispose();
            lake.dispose();
            shine.dispose();
            dim.dispose();
            banners.dispose();
            sound.dispose();
          },
        },
      ],
      doors: [
        {
          id: 'glass',
          at: [-2.4, L - 1.2],
          r: 1.2,
          verb: 'Knock on',
          name: 'The glass',
          act: () => {
            // (the squid comes, slowly, if it isn’t already going by)
            if ((t % SQUID_EVERY) / 14 <= 1) return toast('The squid is already here. It doesn’t look round.');
            t = Math.ceil(t / SQUID_EVERY) * SQUID_EVERY - 2;
            toast(called ? 'You knock again. Something large turns over in the green.' : 'You knock on the glass. Far out in the green, something very large turns towards you.');
            called = true;
          },
        },
        {
          id: 'chess',
          at: [5.6, 2.0],
          r: 1.0,
          verb: 'Make a move at',
          name: 'The chess game',
          act: () => toast(['Your knight goes forward. The black bishop sighs and takes it.', 'You move a pawn. The other side’s queen tuts at you.', 'Check. The black king shuffles off the square muttering.'][Math.floor(Math.random() * 3)]),
        },
        {
          id: 'cabinet',
          at: [2.4, -L + 1.3],
          r: 1.0,
          verb: 'Look in',
          name: 'The silver cabinet',
          act: () => toast('Old cups and a locket with the lid rusted shut. A card in faded ink: “For services to the house, 1891.”'),
        },
      ],
    };
  },
});
