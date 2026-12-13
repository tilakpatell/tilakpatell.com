// The Tiffin Room (its name on the board ../names.js's `house` and
// `houseTe`, read as it's painted), built: its front on the
// court under the lit board (Telugu over English, a row of bulbs round it),
// the glass doors open, a toran over them, banana plants either side, the
// steel benches and the tiffin cart on the forecourt; inside, the dining
// hall (terrazzo underfoot, white tiles to the dado and mint paint over
// them, the granite-topped tables and their chairs, the cash counter with
// its till and the Lakshmi picture, the menu boards, the wash basin, the
// tube lights, the fans), and through the swing door the kitchen (white
// tiles, steel worktops along the back wall under the hood and a painted
// backsplash over them (./splash.js), the burners, the rail of ladles, the
// spice shelf and the rest of a working kitchen (./kitchen.js),
// the plating table, the coffee counter, the sink, the shelves). All from
// ./plan.js's numbers, on the party's kit (../herokit.js) in its scanned
// surfaces where they're in (`public/dickansh/tex/`, ../materials.js's way),
// painted ones until then. What lives there (the staff, the food, the
// stations' work, the scanned props) is ./run.js's, built when you come near.
//
// buildTiffin(scene, { detail, renderer }) → { group, anchors, decor, setDecor(ids),
//   lit(k), doors, front, update(dt, t), ready, dispose }
//   anchors: { stations: { kind: Object3D at its top's middle }, tables:
//     [Object3D at a table top's middle], pass: Object3D on the pass's
//     counter, rail: Object3D where the tickets hang, fans: [Object3D],
//     menu: the boards' mesh }
//   decor: the rank's unlocks (./menu.js RANKS), each a group shown by setDecor
//   lit(k): the hall's and the kitchen's lights, 0 to 1 (./run.js eases them up as you come near)
//   doors: ./doors.js's (./run.js moves them); front: ./front.js's (its group put away indoors)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { budget } from '../../../lib/device';
import { createKit, neonSign, paint } from '../herokit';
import { garland, kolamMaterial, lamp, toran } from '../housekit';
import { nameOf, upper } from '../names';
import { paintSign } from '../signs';
import { CEILING, FLOOR, SEATS, STATIONS, TIFFIN, WALL } from './plan';
import { dressKitchen } from './kitchen';
import { dressHall } from './hall';
import { hangPhotos } from './photos';
import { paintOver, splashGeo, splashMaterial } from './splash';
import { scanInto, tiledBox } from './scans';
import { buildDoors } from './doors';
import { buildFront } from './front';

const [X0, X1, Z0, Z1] = TIFFIN.box;
const MID = TIFFIN.partition;
const ZC = (TIFFIN.door[0] + TIFFIN.door[1]) / 2;
const DADO = 1.25; // the hall's tiles, to here
const KTILE = 2.1; // the kitchen's
const t = WALL / 2;

export function buildTiffin(scene, { detail = 'high', renderer = null } = {}) {
  const low = detail === 'low';
  const small = budget().tier === 'low';
  const group = new THREE.Group();
  group.name = 'tiffin';
  scene.add(group);
  // (the house's own kit, built into its own group, so it's let go of with it)
  const k = createKit({ bead: low ? 0 : 1, few: low, coarse: low });
  const own = [];
  const keep = (x) => (own.push(x), x);

  // ---- materials: the scans' sets over the colours they're painted in ----
  // (lit by the room, not from inside: no surface glows to look lit. The house's own light
  // is the tube lights' two lamps, the bins' lamp and the room's reflections, ./run.js `indoors`)
  // (a tiffin centre's front is washed in a pale turmeric distemper, the plaster's stains through it)
  const outside = k.mat('tf-outside', { color: 0xfff1c6, roughness: 0.9 });
  const band = k.mat('tf-band', { color: 0x8e1420, roughness: 0.7 });
  // (the hall's mint and the kitchen's butter yellow: distemper over plaster, its stains and patches the scan's)
  const mint = k.mat('tf-mint', { color: 0xc2ecd0, roughness: 0.9 });
  const hallTile = k.mat('tf-halltile', { color: 0xf4f3ee, roughness: 3 });
  const kitchenTile = k.mat('tf-ktile', { color: 0xeef0ee, roughness: 0.2 });
  const ceiling = k.mat('tf-ceiling', { color: 0xfaf3e2, roughness: 0.95, emissive: 0x16140f });
  const hallFloor = k.mat('tf-hallfloor', { color: 0xe6dccb, roughness: 1 });
  const kitchenFloor = k.mat('tf-kfloor', { color: 0xffffff, roughness: 0.9 });
  const granite = k.mat('tf-granite', { color: 0x3a3a3c, roughness: 2.5, metalness: 0.05 });
  const steel = k.mat('tf-steel', { color: 0xd8dade, roughness: 0.8, metalness: 1 });
  // (the kitchen's worktops: brushed steel, its grain the scan's, reflecting the room rather than glowing)
  const counter = k.mat('tf-counter', { color: 0xd6dade, roughness: 1, metalness: 1 });
  const kpaint = k.mat('tf-kpaint', { color: 0xfbe2a0, roughness: 0.9 });
  // (the kitchen's walls over the tiles: cream glazed tiles, a kolam diamond now and then, ./splash.js)
  const painted = paintOver(kitchenTile);
  if (painted) keep(painted), keep(kitchenTile.normalMap), keep(kitchenTile.roughnessMap);
  const wood = k.mat('tf-wood', { color: 0x7a4a26, roughness: 1.6 });
  const frame = k.mat('tf-frame', { color: 0x3b2a1e, roughness: 0.5 });
  const glass = k.mat('tf-glass', new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transmission: 0, transparent: true, opacity: 0.18, depthWrite: false }));
  // (the front's panes and the doors': each its own draw, so three sorts them back to front among
  // themselves, never one merged draw that can't be both in front of a thing and behind it; clear,
  // a little green at the edge as float glass is, reflecting the room and the court, seen from both sides)
  const pane = keep(new THREE.MeshStandardMaterial({ color: 0xe4f1ec, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, envMapIntensity: 1.6, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }));
  // (one pass for both sides: a flat pane has no back to sort before its front, and two passes drew
  // every pane twice)
  // (pushed back a hair in depth: where a pane meets its frame, the frame always wins the tie, which
  // shimmered at the door leaves' edges as the view breathed)
  const black = k.mat('tf-black', { color: 0x141416, roughness: 0.6 });
  const iron = k.mat('tf-iron', { color: 0x1d1b1a, roughness: 0.7, metalness: 0.6 });
  const tube = k.glow('tf-tube', 0xfff6e8, 2.2);
  const flame = k.glow('tf-flame', 0x4a8cff, 2.6);
  const paving = k.mat('tf-paving', { color: 0x8a8174, roughness: 0.9 });
  // (a scanned material is kept its own draw: on `low` the kit puts every plain material in a few
  // draws at build, before the scans have come, and a scan laid on one after was never seen)
  const lay = (mat, set, o = {}) => scanInto(k.live(mat), set, { small, renderer, ...o });
  const scans = Promise.all([
    lay(outside, 'plaster'),
    lay(mint, 'paint', { normal: !low }),
    lay(kpaint, 'paint', { normal: !low }),
    lay(ceiling, 'ceiling', { normal: !low, scale: 0.3 }),
    lay(hallTile, 'walltile'),
    painted ? null : lay(kitchenTile, 'walltile'),
    lay(hallFloor, 'hallfloor'),
    lay(kitchenFloor, 'kfloor'),
    lay(granite, 'granite'),
    lay(steel, 'steel', { arm: !low }),
    lay(counter, 'steel'),
    lay(wood, 'wood'),
  ]);
  // (the roughness above multiplies each scan's own: the steel's is about 0.47, the floor's 0.5, the
  // granite's 0.1, the tiles' 0.05, the wood's 0.25; so the granite and the tiles' 2.5 and 3 are
  // polished and glazed, not the mirrors they were at a quarter)
  // each scan's tile as big as it is in the world (the metres one repeat covers): the hall's floor
  // 40 cm squares (its scan is four by four), the tiles 21 cm, the terracotta 26 cm
  const SIZE = { floor: 1.6, kfloor: 2.08, tile: 1.5, paint: 2, ceiling: 2, granite: 1.2, wood: 1.2 };

  const boxAt = (mat, [x0, x1, z0, z1], y0, y1, tile = 1) => k.addGeo(tiledBox(x1 - x0, y1 - y0, z1 - z0, tile), mat, { p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] });
  const F = FLOOR;
  const C = F + CEILING;
  const TOP = TIFFIN.parapet;

  // ---- the ground: the forecourt's paving, the plinth, the floors, the ceiling ----
  const [lx0] = TIFFIN.lot;
  boxAt(paving, [lx0, X0, Z0 - 1, Z1 + 1], 0, 0.04, 0.6);
  boxAt(outside, [X0 - 0.35, X1 + 0.1, Z0 - 0.1, Z1 + 0.1], 0, F - 0.01, 1); // (its top a hair under the floors', so they don't fight)
  boxAt(hallFloor, [X0 + t, MID - t, Z0 + t, Z1 - t], F - 0.02, F, SIZE.floor);
  boxAt(kitchenFloor, [MID + t, X1 - t, Z0 + t, Z1 - t], F - 0.02, F, SIZE.kfloor);
  boxAt(ceiling, [X0 + t, X1 - t, Z0 + t, Z1 - t], C, C + 0.05, SIZE.ceiling);
  // (the roof over it, flat, and the parapet round it)
  boxAt(outside, [X0 - t, X1 + t, Z0 - t, Z1 + t], C + 0.05, C + 0.3, 2);

  // ---- the walls: plaster outside, tiles and paint in ----
  // (the hall's dado capped with a border of deep green glazed tile, and a granite skirting
  // along the floor, each standing a little proud of the tiles, as they're laid: the joints
  // that say where the wall turns from tile to paint and from wall to floor)
  const border = k.mat('tf-border', { color: 0x1f5e4c, roughness: 0.18 });
  // a wall's inside lining between lo and hi: rect(d0, d1) is the box from d0 to d1 into the room off its face
  const lining = (rect, lo, hi, inside) => {
    const dado = inside === 'kitchen' ? KTILE : DADO;
    const tiles = inside === 'kitchen' ? kitchenTile : hallTile;
    if (lo < F + dado) boxAt(tiles, rect(-0.01, 0.01), lo, Math.min(hi, F + dado), inside === 'kitchen' ? 0.6 : SIZE.tile);
    if (hi > F + dado) boxAt(inside === 'kitchen' ? kpaint : mint, rect(-0.01, 0.01), Math.max(lo, F + dado), hi, SIZE.paint);
    if (inside !== 'hall') return;
    if (lo < F + DADO + 0.04 && hi > F + DADO - 0.04) boxAt(border, rect(-0.01, 0.022), F + DADO - 0.04, F + DADO + 0.04, SIZE.tile);
    if (lo < F + 0.1) boxAt(granite, rect(-0.01, 0.025), F, F + 0.1, SIZE.granite);
  };
  // a wall piece along z at x (or along x at z), its outside face and its inside lining
  const wallZ = (x, z0, z1, y0 = 0, y1 = TOP, inside = null, out = -1) => {
    boxAt(outside, [x - t, x + t, z0, z1], y0, y1, 1.5);
    if (!inside) return;
    const face = x - out * (t + 0.01);
    const lo = Math.max(y0, F);
    const hi = Math.min(y1, C);
    if (hi <= lo) return;
    lining((d0, d1) => [Math.min(face - out * d0, face - out * d1), Math.max(face - out * d0, face - out * d1), z0, z1], lo, hi, inside);
  };
  const wallX = (z, x0, x1, y0 = 0, y1 = TOP, inside = null, out = -1) => {
    boxAt(outside, [x0, x1, z - t, z + t], y0, y1, 1.5);
    if (!inside) return;
    const face = z - out * (t + 0.01);
    const lo = Math.max(y0, F);
    const hi = Math.min(y1, C);
    if (hi <= lo) return;
    lining((d0, d1) => [x0, x1, Math.min(face - out * d0, face - out * d1), Math.max(face - out * d0, face - out * d1)], lo, hi, inside);
  };
  // the front: either side of the doors, with the two windows in it (sill to head)
  const [w0, w1] = TIFFIN.windows;
  const SILL = F + 0.9;
  const HEAD = F + 2.45;
  const frontRun = (z0, z1) => wallZ(X0, z0, z1, 0, TOP, 'hall', -1);
  frontRun(Z0, w0[0]);
  wallZ(X0, w0[0], w0[1], 0, SILL, 'hall', -1);
  wallZ(X0, w0[0], w0[1], HEAD, TOP, 'hall', -1);
  frontRun(w0[1], TIFFIN.door[0]);
  wallZ(X0, TIFFIN.door[0], TIFFIN.door[1], F + 2.4, TOP, 'hall', -1);
  frontRun(TIFFIN.door[1], w1[0]);
  wallZ(X0, w1[0], w1[1], 0, SILL, 'hall', -1);
  wallZ(X0, w1[0], w1[1], HEAD, TOP, 'hall', -1);
  frontRun(w1[1], Z1);
  // the back, the sides (each its hall's length and its kitchen's)
  wallZ(X1, Z0, Z1, 0, TOP, 'kitchen', 1);
  wallX(Z0, X0, MID, 0, TOP, 'hall', -1);
  wallX(Z0, MID, X1, 0, TOP, 'kitchen', -1);
  wallX(Z1, X0, MID, 0, TOP, 'hall', 1);
  wallX(Z1, MID, X1, 0, TOP, 'kitchen', 1);
  // the wall between: its hall face and its kitchen face, the pass's counter, the swing door's gap
  const between = (z0, z1, y0 = 0, y1 = C) => {
    wallZ(MID, z0, z1, y0, y1, 'hall', 1);
    wallZ(MID + 0.0001, z0, z1, y0, y1, 'kitchen', -1);
  };
  between(Z0, TIFFIN.pass[0]);
  between(TIFFIN.pass[0], TIFFIN.pass[1], 0, F + TIFFIN.passTop - 0.05);
  between(TIFFIN.pass[0], TIFFIN.pass[1], F + TIFFIN.passLintel, C);
  between(TIFFIN.pass[1], TIFFIN.swing[0]);
  between(TIFFIN.swing[0], TIFFIN.swing[1], F + 2.3, C);
  between(TIFFIN.swing[1], Z1);
  // the pass's steel shelf, a hand's width over the wall either side
  boxAt(steel, [MID - 0.32, MID + 0.32, TIFFIN.pass[0], TIFFIN.pass[1]], F + TIFFIN.passTop - 0.05, F + TIFFIN.passTop, 0.5);

  // the windows: an anodised frame lining the opening, its mullions with depth, a granite sill
  // outside, and its panes (each window's one draw: `pane`, above; a window's lights never overlap,
  // so they need no sorting among themselves, only against the doors' and the other window's)
  // (satin, not polished: a thin bar that glints shimmers as the view moves; ./doors.js the same)
  const anodised = k.mat('tf-bronze', { color: 0x4a4038, roughness: 0.7, metalness: 0.6 });
  for (const [z0, z1] of TIFFIN.windows) {
    boxAt(granite, [X0 - t - 0.06, X0 + t + 0.02, z0 - 0.06, z1 + 0.06], SILL - 0.05, SILL, SIZE.granite);
    boxAt(anodised, [X0 - t, X0 + t, z0, z1], HEAD - 0.06, HEAD, 1);
    for (const z of [z0, z1 - 0.06]) boxAt(anodised, [X0 - t, X0 + t, z, z + 0.06], SILL, HEAD, 1);
    const n = 4;
    for (let i = 1; i < n; i++) {
      const z = z0 + ((z1 - z0) * i) / n;
      boxAt(anodised, [X0 - 0.05, X0 + 0.05, z - 0.03, z + 0.03], SILL, HEAD - 0.06, 1);
    }
    // (a transom bar across, the top lights over the fixed panes)
    boxAt(anodised, [X0 - 0.05, X0 + 0.05, z0 + 0.06, z1 - 0.06], HEAD - 0.42, HEAD - 0.37, 1);
    const lights = [];
    for (let i = 0; i < n; i++) {
      const a = z0 + ((z1 - z0) * i) / n + (i ? 0.03 : 0.06);
      const b = z0 + ((z1 - z0) * (i + 1)) / n - (i < n - 1 ? 0.03 : 0.06);
      lights.push(new THREE.PlaneGeometry(b - a, HEAD - 0.06 - SILL).rotateY(-Math.PI / 2).translate(0, 0, (a + b) / 2 - (z0 + z1) / 2));
    }
    const p = new THREE.Mesh(mergeGeometries(lights, false), pane);
    for (const g of lights) g.dispose();
    p.position.set(X0, (SILL + HEAD - 0.06) / 2, (z0 + z1) / 2);
    p.renderOrder = 2;
    p.name = 'tiffin-pane';
    group.add(p);
    own.push(p.geometry);
  }
  // the doors: the front's pair of glass doors and the kitchen's swing door, their frames (./doors.js)
  const doors = buildDoors(group, { detail, renderer, glass: pane, steel, k, boxAt });

  // ---- the front: the board, its bulbs, the toran, the plants, the benches, the cart ----
  const B = TIFFIN.board;
  const boardMat = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.55 }));
  const board = new THREE.Mesh(new THREE.PlaneGeometry(B.z1 - B.z0, B.y1 - B.y0), boardMat);
  // (3 cm proud of its frame's face, at B.x − 0.02: on that face the two fought in depth, the lettering torn
  // into streaks that moved as you walked)
  board.position.set(B.x - 0.05, (B.y0 + B.y1) / 2, (B.z0 + B.z1) / 2);
  board.rotation.y = -Math.PI / 2;
  group.add(board);
  own.push(board.geometry);
  boxAt(frame, [B.x - 0.02, B.x + 0.12, B.z0 - 0.12, B.z1 + 0.12], B.y0 - 0.12, B.y1 + 0.12, 1);
  const ready = paintSign({
    w: 4096,
    h: 328,
    bg: '#8e0f1c',
    edge: '#f2c562',
    lines: [
      { te: `${nameOf('houseTe')} టిఫిన్ రూమ్`, en: `${upper('house')} TIFFIN ROOM`, y: 116, size: 128, color: '#ffe680', stroke: '#3a0408' },
      { text: `${upper('house')} TIFFIN ROOM  ·  TIFFINS · MEALS · COFFEE`, family: 'Cinzel, Georgia, serif', y: 246, size: 80, color: '#fff3d6', stroke: '#3a0408' },
    ],
  })
    .then((tex) => {
      if (gone) return tex.dispose();
      boardMat.map = keep(tex);
      boardMat.emissiveMap = tex;
      boardMat.needsUpdate = true;
    })
    .catch(() => {});
  // (a row of bulbs round the board: 6 cm, every 40 cm, glowing a little under the bloom's knee, so from
  // across the court each is a pixel or two, not a speck that comes and goes and blooms as you walk)
  const bulbs = [];
  for (let z = B.z0 - 0.1; z <= B.z1 + 0.1; z += 0.4) bulbs.push(new THREE.Vector3(B.x - 0.07, B.y1 + 0.18, z), new THREE.Vector3(B.x - 0.07, B.y0 - 0.18, z));
  for (let y = B.y0; y <= B.y1; y += 0.4) bulbs.push(new THREE.Vector3(B.x - 0.07, y, B.z0 - 0.18), new THREE.Vector3(B.x - 0.07, y, B.z1 + 0.18));
  k.beads(bulbs, [0xfff0b0, 0xffc040], 0.06, 2);
  // the toran over the doors, hung from the shutter's box (./front.js: the sunshade, the shutter,
  // the step, the plants, the cart); the dado along the front's foot, the house's green
  toran(k, TIFFIN.door[0] - 0.15, TIFFIN.door[1] + 0.15, F + 2.42, X0 - t - 0.38, true);
  const dado = k.mat('tf-dado', { color: 0x2c5e4e, roughness: 0.9 });
  boxAt(dado, [X0 - t - 0.012, X0 - t, Z0 - t, TIFFIN.door[0] - 0.2], 0, F + 0.72, 1);
  boxAt(dado, [X0 - t - 0.012, X0 - t, TIFFIN.door[1] + 0.2, Z1 + t], 0, F + 0.72, 1);
  // a small neon in the window: TIFFINS READY
  const neon = neonSign(k, [{ text: 'TIFFINS READY', color: '#3fffa0', size: 150 }], { w: 1.6, h: 0.45, frame: '#ff3fa4' });
  neon.position.set(X0 + 0.05, SILL + 0.6, (w1[0] + w1[1]) / 2);
  neon.rotation.y = -Math.PI / 2;
  group.add(neon);
  // the kolam on the forecourt's paving before the step (its rice flour 6 mm over the paving, offset in depth)
  const kolam = kolamMaterial(k);
  k.addGeo(new THREE.CircleGeometry(0.72, low ? 24 : 48).rotateX(-Math.PI / 2), kolam, { p: [X0 - 1.32, 0.046, ZC] });
  // the steel benches a tiffin centre puts out: a seat of four slats on a welded frame, a rail to lean on
  for (const [x, z] of TIFFIN.benches) {
    for (let i = 0; i < 4; i++) boxAt(steel, [x - 0.24 + i * 0.122, x - 0.24 + i * 0.122 + 0.1, z - 0.9, z + 0.9], 0.425, 0.45, 0.5);
    for (const dz of [-0.82, 0.82]) {
      for (const dx of [-0.2, 0.2]) boxAt(steel, [x + dx - 0.018, x + dx + 0.018, z + dz - 0.018, z + dz + 0.018], 0, 0.425, 1);
      boxAt(steel, [x - 0.22, x + 0.22, z + dz - 0.015, z + dz + 0.015], 0.13, 0.16, 1);
      boxAt(steel, [x + 0.2, x + 0.236, z + dz - 0.018, z + dz + 0.018], 0.45, 0.82, 1);
    }
    boxAt(steel, [x + 0.19, x + 0.245, z - 0.9, z + 0.9], 0.78, 0.83, 1);
    k.shade(x, z, 0.8, 2.1, 0, 0.046);
  }

  // the lot's compound wall down each side and across the back, its coping, a light at the corners
  {
    const [x0, x1, z0, z1] = TIFFIN.lot;
    for (const z of [z0, z1]) boxAt(outside, [x0, x1, z - 0.15, z + 0.15], 0, 1.3, 1.5);
    boxAt(outside, [x1 - 0.15, x1 + 0.15, z0, z1], 0, 1.3, 1.5);
    for (const z of [z0, z1]) boxAt(band, [x0 - 0.02, x1, z - 0.18, z + 0.18], 1.3, 1.38, 1);
    boxAt(band, [x1 - 0.18, x1 + 0.18, z0, z1], 1.3, 1.38, 1);
    for (const z of [z0, z1]) boxAt(outside, [x0 - 0.25, x0 + 0.25, z - 0.25, z + 0.25], 0, 1.7, 1);
  }
  // the roof: the black water tank on its stand, the dish, a string of lights along the parapet
  {
    const roof = C + 0.3;
    for (const [dx, dz] of [
      [-0.5, -0.5],
      [0.5, -0.5],
      [-0.5, 0.5],
      [0.5, 0.5],
    ])
      boxAt(iron, [36.5 + dx - 0.04, 36.5 + dx + 0.04, 72 + dz - 0.04, 72 + dz + 0.04], roof, roof + 0.9, 1);
    k.add('cyl', black, { p: [36.5, roof + 1.55, 72], s: [1.3, 1.3, 1.3] });
    k.add('half', black, { p: [36.5, roof + 2.2, 72], s: [1.3, 0.3, 1.3] });
    k.add('cyl', k.mat('tf-dish', { color: 0xdedede, roughness: 0.4, metalness: 0.3 }), { p: [35, roof + 0.9, 85.4], r: [0.6, 0.4, 0], s: [0.7, 0.04, 0.7] });
    // the parapet's lip, and its string of lights out front: either side of the board, never across
    // it (the lip stood 25 mm proud of the board's face, a dark bar through its lettering)
    for (const [a, b] of [
      [Z0 - t, B.z0 - 0.14],
      [B.z1 + 0.14, Z1 + t],
    ])
      boxAt(band, [X0 - t - 0.06, X0 + t, a, b], TOP - 0.08, TOP, 1);
    const along = [];
    for (let z = Z0; z <= Z1; z += 0.35) if (z < B.z0 - 0.2 || z > B.z1 + 0.2) along.push(new THREE.Vector3(X0 - t - 0.08, TOP - 0.15 - 0.12 * Math.abs(Math.sin((z - Z0) * 0.9)), z));
    k.beads(along, [0xff3fa4, 0xffd34a, 0x3fd0ff, 0x7aff6a], 0.06, 2);
  }

  // a tube light's fitting, as they're hung in every such room: a white enamel batten screwed to the
  // ceiling, the tube under it round and lit, its two holders at the ends (it was a lit box on a steel bar)
  const enamel = k.mat('tf-batten', { color: 0xf3f1ea, roughness: 0.35 });
  const tubeLight = (x, z) => {
    boxAt(enamel, [x - 0.04, x + 0.04, z - 0.64, z + 0.64], C - 0.035, C, 1);
    k.add('cyl', tube, { p: [x, C - 0.05, z], r: [Math.PI / 2, 0, 0], s: [0.026, 1.2, 0.026] });
    for (const e of [-0.61, 0.61]) boxAt(enamel, [x - 0.025, x + 0.025, z + e - 0.02, z + e + 0.02], C - 0.07, C - 0.035, 1);
  };

  // ---- the hall ----
  // the tube lights along the ceiling, the fans' places
  const fans = [];
  for (const [x, z] of [
    [27.3, 75.0],
    [30.6, 75.0],
    [27.3, 83.7],
    [30.6, 83.7],
  ]) {
    tubeLight(x, z);
    const f = new THREE.Object3D();
    f.position.set(x + 0.9, C, z);
    group.add(f);
    fans.push(f);
  }
  // the tables: granite tops on steel legs; their chairs (red plastic, until the scanned ones come)
  // (a jug a hand and a half tall, its belly and its lip; a tumbler with its rolled rim, open at the top)
  const lathe = (pts, seg) => keep(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg));
  const jugGeo = lathe([[0, 0], [0.05, 0], [0.058, 0.01], [0.062, 0.08], [0.056, 0.16], [0.046, 0.2], [0.05, 0.215], [0.053, 0.222], [0.047, 0.222], [0.04, 0.2], [0.05, 0.16], [0.056, 0.08], [0, 0.012]], low ? 16 : 24);
  const tumblerGeo = lathe([[0, 0], [0.027, 0], [0.03, 0.004], [0.034, 0.09], [0.036, 0.094], [0.033, 0.094], [0.031, 0.09], [0.027, 0.006], [0, 0.006]], low ? 14 : 20);
  const tables = TIFFIN.tables.map(([x, z]) => {
    const h = TIFFIN.table / 2;
    boxAt(granite, [x - h, x + h, z - h, z + h], F + TIFFIN.tableTop - 0.04, F + TIFFIN.tableTop, SIZE.granite);
    for (const dx of [-h + 0.06, h - 0.06]) for (const dz of [-h + 0.06, h - 0.06]) boxAt(steel, [x + dx - 0.02, x + dx + 0.02, z + dz - 0.02, z + dz + 0.02], F, F + TIFFIN.tableTop - 0.04, 1);
    // (the steel water jug and its tumblers, turned as they are: a tiffin centre's table is set with them)
    const top = F + TIFFIN.tableTop;
    k.addGeo(jugGeo, steel, { p: [x + 0.25, top, z - 0.25], r: [0, x * 1.7, 0] });
    for (const [dx, dz] of [
      [-0.3, 0.3],
      [-0.18, 0.34],
      [0.32, 0.12],
    ])
      k.addGeo(tumblerGeo, steel, { p: [x + dx, top, z + dz] });
    // (the soft dark where the table stands, under its top)
    k.shade(x, z, TIFFIN.table + 0.35, TIFFIN.table + 0.35, 0, F + 0.004);
    const a = new THREE.Object3D();
    a.position.set(x, F + TIFFIN.tableTop, z);
    group.add(a);
    return a;
  });
  const plastic = k.mat('tf-plastic', { color: 0xc81f2a, roughness: 0.45 });
  const chairs = new THREE.Group();
  for (const s of SEATS) {
    const g = new THREE.Group();
    g.position.set(s.x + Math.sin(s.face) * 0.12, F, s.z + Math.cos(s.face) * 0.12);
    // (the chair's back away from the table: the yaw sat facing it, turned)
    g.rotation.y = s.face + Math.PI;
    chairs.add(g);
    k.shade(g.position.x, g.position.z, 0.62, 0.6, g.rotation.y, F + 0.005);
  }
  group.add(chairs);
  const chairGeo = keep(new THREE.BoxGeometry(0.44, 0.04, 0.42));
  const chairBack = keep(new THREE.BoxGeometry(0.44, 0.42, 0.04));
  const chairLeg = keep(new THREE.CylinderGeometry(0.018, 0.022, 0.45, 12));
  const fallback = [];
  for (const g of chairs.children) {
    const seat = new THREE.Mesh(chairGeo, plastic);
    seat.position.y = 0.45;
    const back = new THREE.Mesh(chairBack, plastic);
    back.position.set(0, 0.68, -0.2);
    g.add(seat, back);
    for (const [dx, dz] of [
      [-0.19, -0.18],
      [0.19, -0.18],
      [-0.19, 0.18],
      [0.19, 0.18],
    ]) {
      const leg = new THREE.Mesh(chairLeg, plastic);
      leg.position.set(dx, 0.225, dz);
      g.add(leg);
    }
    fallback.push(...g.children);
  }
  // the cash counter: a wooden body, a granite top, the till, the bell, the sweets' glass case
  {
    const [x0, x1, z0, z1] = TIFFIN.counter;
    boxAt(wood, [x0, x1, z0, z1], F, F + 1.02, SIZE.wood);
    k.shade((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0 + 0.3, z1 - z0 + 0.3, 0, F + 0.004);
    boxAt(granite, [x0 - 0.04, x1 + 0.04, z0 - 0.04, z1 + 0.06], F + 1.02, F + 1.06, SIZE.granite);
    boxAt(black, [x0 + 0.6, x0 + 1.0, z0 + 0.25, z0 + 0.6], F + 1.06, F + 1.24, 1); // (the till)
    k.add('half', steel, { p: [x0 + 1.4, F + 1.06, z0 + 0.4], s: [0.09, 0.07, 0.09] }); // (the bell)
    boxAt(glass, [x1 - 1.1, x1 - 0.1, z0 + 0.1, z1 - 0.1], F + 1.06, F + 1.42, 1);
    const sweet = k.mat('tf-laddu', { color: 0xf0a020, roughness: 0.7 });
    for (let i = 0; i < 8; i++) k.add('sphere', sweet, { p: [x1 - 1.0 + (i % 4) * 0.25, F + 1.12, z0 + 0.25 + Math.floor(i / 4) * 0.25], s: 0.09 });
  }
  // the pictures over the till: Lakshmi (a painted frame of gold and pink), the calendar, the clock's place
  const pictures = keep(
    paint(512, 256, (g, w, h) => {
      // Lakshmi: a lotus pink frame, gold, a figure suggested in red and gold under a halo; the calendar beside
      g.fillStyle = '#5a0f1a';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#e8b13a';
      g.fillRect(10, 10, 236, 236);
      g.fillStyle = '#f7c6d4';
      g.fillRect(22, 22, 212, 212);
      const halo = g.createRadialGradient(128, 95, 10, 128, 95, 70);
      halo.addColorStop(0, '#fff6c2');
      halo.addColorStop(1, 'rgba(255,214,90,0)');
      g.fillStyle = halo;
      g.fillRect(22, 22, 212, 212);
      g.fillStyle = '#c4122b';
      g.beginPath();
      g.ellipse(128, 165, 52, 62, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#8a4a2a';
      g.beginPath();
      g.arc(128, 92, 24, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffd34a';
      g.beginPath();
      g.moveTo(104, 74);
      g.lineTo(128, 48);
      g.lineTo(152, 74);
      g.fill();
      g.fillStyle = '#f39ab5';
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.ellipse(70 + i * 29, 222, 16, 9, 0, 0, Math.PI * 2);
        g.fill();
      }
      // the calendar: a picture over its month
      g.fillStyle = '#fbf6ea';
      g.fillRect(286, 18, 200, 228);
      g.fillStyle = '#1f6f5c';
      g.fillRect(296, 28, 180, 96);
      g.fillStyle = '#c4122b';
      g.font = '700 22px Georgia, serif';
      g.textAlign = 'center';
      g.fillText('DECEMBER 2026', 386, 150);
      g.fillStyle = '#333';
      for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) g.fillRect(300 + c * 25, 164 + r * 19, 16, 10);
    }),
  );
  const picMat = keep(new THREE.MeshStandardMaterial({ map: pictures, roughness: 0.6, emissive: 0xffffff, emissiveMap: pictures, emissiveIntensity: 0.25 }));
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), picMat);
  pic.position.set(25.6, F + 2.2, Z0 + t + 0.02);
  group.add(pic);
  own.push(pic.geometry);
  // the menu boards over the pass, painted by ./run.js once the menu's in (a board to a side of the pass)
  const menuMat = keep(new THREE.MeshStandardMaterial({ color: 0x14301f, roughness: 0.8, emissive: 0xffffff, emissiveIntensity: 0 }));
  const menu = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 1.1), menuMat);
  menu.position.set(MID - t - 0.03, F + 2.85, ZC);
  menu.rotation.y = -Math.PI / 2;
  group.add(menu);
  own.push(menu.geometry);
  boxAt(wood, [MID - t - 0.06, MID - t - 0.02, ZC - 4.8, ZC + 4.8], F + 2.27, F + 2.31, 1);
  boxAt(wood, [MID - t - 0.06, MID - t - 0.02, ZC - 4.8, ZC + 4.8], F + 3.39, F + 3.43, 1);
  // the wash basin and its mirror, the steel water drum and its tap
  {
    const [x0, x1, z0, z1] = TIFFIN.wash;
    boxAt(k.mat('tf-basin', { color: 0xf2f2f0, roughness: 0.2 }), [x0, x1, z0, z1 + 0.05], F + 0.8, F + 0.95, 1);
    k.add('cyl', steel, { p: [(x0 + x1) / 2, F + 0.82, z0 + 0.1], s: [0.06, 1.6, 0.06] });
    boxAt(k.mat('tf-mirror', { color: 0xcfe0ea, roughness: 0.02, metalness: 1 }), [x0 + 0.1, x1 - 0.1, Z0 + t + 0.01, Z0 + t + 0.03], F + 1.3, F + 2.0, 1);
    k.add('cyl', steel, { p: [28.2, F + 0.45, Z0 + 0.6], s: [0.5, 0.9, 0.5] });
    k.add('cyl', steel, { p: [28.2, F + 0.62, Z0 + 0.88], r: [Math.PI / 2, 0, 0], s: [0.03, 0.12, 0.03] });
  }

  // the hall's walls by the pass and the cash counter, dressed for service (./hall.js)
  for (const tex of dressHall(k, { F, MID, t, steel, low })) keep(tex);
  for (const x of hangPhotos(k, { F, MID, t, group })) keep(x); // (his photos: ./photos.js)

  // ---- the kitchen ----
  // the back wall's worktop: steel over its cupboards (./kitchen.js), the burners in it
  const back = X1 - t;
  // (its top's grain along its length, as a worktop's steel is brushed: the scan's runs across u, and
  // across this one's depth it read as streaks running away from the cook)
  k.addGeo(tiledBox(1.12, 0.04, 83.0 - Z0 - t, 0.6, [0, 0], true), counter, { p: [back - 0.56, F + 0.9, (Z0 + t + 83.0) / 2] });
  // the painted backsplash over the worktops (./splash.js): along the back wall, behind the steamer and the coffee
  const splash = splashMaterial();
  if (splash) {
    keep(splash);
    keep(splash.map);
    if (splash.normalMap) keep(splash.normalMap), keep(splash.roughnessMap);
    const SH = 0.62;
    const sy = F + 0.92 + SH / 2;
    const off = t + 0.025; // (in front of the walls' tile lining, wallZ's and wallX's)
    k.addGeo(keep(splashGeo(83.0 - Z0 - t, SH)), splash, { p: [X1 - off, sy, (Z0 + t + 83.0) / 2], r: [0, -Math.PI / 2, 0] });
    const [s0, s1] = STATIONS.steamer.box;
    k.addGeo(keep(splashGeo(s1 - s0, SH)), splash, { p: [(s0 + s1) / 2, sy, Z0 + off] });
    const [c0, c1] = STATIONS.coffee.box;
    k.addGeo(keep(splashGeo(c1 - c0, SH)), splash, { p: [(c0 + c1) / 2, sy, Z1 - off], r: [0, Math.PI, 0] });
  }
  // the plating table: steel all over, a shelf under it, steel plates stacked, leaves in a pile
  {
    const [x0, x1, z0, z1] = STATIONS.plating.box;
    boxAt(steel, [x0, x1, z0, z1], F + 0.88, F + 0.92, 0.5);
    boxAt(steel, [x0 + 0.03, x1 - 0.03, z0 + 0.03, z1 - 0.03], F + 0.25, F + 0.28, 0.5);
    for (const [dx, dz] of [
      [x0 + 0.04, z0 + 0.04],
      [x1 - 0.04, z0 + 0.04],
      [x0 + 0.04, z1 - 0.04],
      [x1 - 0.04, z1 - 0.04],
    ])
      boxAt(steel, [dx - 0.02, dx + 0.02, dz - 0.02, dz + 0.02], F, F + 0.88, 1);
    for (let i = 0; i < 8; i++) k.add('cyl', steel, { p: [x1 - 0.25, F + 0.3 + i * 0.012, z0 + 0.3], s: [0.3, 0.01, 0.3] });
    k.add('cyl', k.mat('tf-leaf', { color: 0x2f8a2a, roughness: 0.5 }), { p: [x1 - 0.25, F + 0.33, z1 - 0.4], s: [0.45, 0.06, 0.3] });
  }
  // the steamer's and the coffee's counters: steel tops over their cupboards (./kitchen.js)
  for (const kind of ['steamer', 'coffee']) {
    const [x0, x1, z0, z1] = STATIONS[kind].box;
    boxAt(counter, [x0 - 0.02, x1 + 0.02, z0 - 0.02, z1 + 0.02], F + 0.88, F + 0.92, 0.6);
  }
  // the burners: a ring of blue flame under each station on the back worktop and the steamer
  // (each burner's cast-iron base turned round, its top edge eased: it fills the station's close-up,
  // where the kit's eighteen-sided cylinder showed every side)
  const burnerGeo = keep(
    new THREE.LatheGeometry(
      [[0, 0], [0.17, 0], [0.18, 0.006], [0.181, 0.03], [0.176, 0.038], [0.165, 0.04], [0, 0.04]].map(([r, y]) => new THREE.Vector2(r, y)),
      low ? 32 : 64,
    ),
  );
  for (const kind of ['tawa', 'stove', 'fryer', 'steamer']) {
    const [x0, x1, z0, z1] = STATIONS[kind].box;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    // (the ring, its short flames, and the iron stand over them that the pan sits on: all under BURNER, ./closeups.js)
    k.addGeo(burnerGeo, iron, { p: [cx, F + 0.92, cz] });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      k.add('cone', flame, { p: [cx + Math.cos(a) * 0.09, F + 0.9725, cz + Math.sin(a) * 0.09], s: [0.02, 0.025, 0.02] });
    }
    for (let i = 0; i < 4; i++) k.add('box', iron, { p: [cx, F + 0.975, cz], r: [0, (i * Math.PI) / 4, 0], s: [0.4, 0.03, 0.02] });
  }
  // the sink: steel, its tap, the plates in the rack beside it
  {
    const [x0, x1, z0, z1] = TIFFIN.sink;
    boxAt(steel, [x0, x1, z0, z1], F + 0.85, F + 0.9, 0.5);
    k.add('cyl', steel, { p: [x1 - 0.15, F + 1.1, (z0 + z1) / 2], s: [0.03, 0.4, 0.03] });
    for (let i = 0; i < 6; i++) k.add('cyl', steel, { p: [x0 + 0.2, F + 1.05, z0 + 0.25 + i * 0.12], r: [Math.PI / 2, 0, 0], s: [0.26, 0.01, 0.26] });
  }
  // sacks of rice and dal against the back wall, crates of onions and tomatoes, a row of steel drums
  // the dry store's sacks and crates, on `low` only: elsewhere they're models (./props.js)
  if (low) {
    const sack = k.mat('tf-sack', { color: 0xd8c39a, roughness: 1 });
    // (in the dry store, TIFFIN.store, where ./props.js stands the models on the other tiers)
    const [sx0, sx1, sz0] = TIFFIN.store;
    const sx = (sx0 + sx1) / 2;
    for (let i = 0; i < 3; i++) k.add('sphere', sack, { p: [sx, F + 0.35, sz0 + 1.35 + i * 0.6], s: [0.4, 0.75, 0.5] });
    const onion = k.mat('tf-onion', { color: 0x9a3a4a, roughness: 0.6 });
    const tomato = k.mat('tf-tomato', { color: 0xd8301e, roughness: 0.4 });
    for (let i = 0; i < 2; i++) {
      const z = sz0 + 0.25 + i * 0.48;
      boxAt(wood, [sx - 0.2, sx + 0.2, z - 0.15, z + 0.15], F, F + 0.26, 1);
      for (let j = 0; j < 6; j++) k.add('sphere', i ? tomato : onion, { p: [sx - 0.12 + (j % 3) * 0.12, F + 0.28, z - 0.06 + Math.floor(j / 3) * 0.12], s: 0.09 });
    }
  }
  // the rest of a working kitchen: the cupboards, the hood, the utensil rail, the spice shelf, the masala dabba, the mats… (./kitchen.js)
  const kitchenScans = [];
  const scan = (mat, set, o = {}) => kitchenScans.push(lay(mat, set, { normal: !low, ...o }));
  dressKitchen(k, { steel, counter, brass: k.mat('brass', { color: 0xd9a441, metalness: 1, roughness: 0.25 }), F, C, X1, Z0, Z1, MID, t, ktile: KTILE, scan, low });
  // the ticket rail over the pass (the kitchen's side), the orders' clips
  boxAt(steel, [MID + 0.15, MID + 0.2, TIFFIN.pass[0], TIFFIN.pass[1]], F + 2.0, F + 2.04, 1);
  // the kitchen's tube lights
  for (const z of [72.5, 77.8, 83.1]) tubeLight(35.6, z);
  // a brass lamp lit on the coffee counter's end (every kitchen's own little puja)
  lamp(k, STATIONS.coffee.box[0] + 0.15, STATIONS.coffee.box[3] - 0.15, 0.12, F + 0.92);

  // anchors for ./run.js: each station's top's middle, the pass's counter, the rail
  const anchor = (x, y, z) => {
    const a = new THREE.Object3D();
    a.position.set(x, y, z);
    group.add(a);
    return a;
  };
  const stations = Object.fromEntries(Object.values(STATIONS).map((s) => [s.kind, anchor((s.box[0] + s.box[1]) / 2, F + s.top, (s.box[2] + s.box[3]) / 2)]));
  const pass = anchor(MID, F + TIFFIN.passTop, ZC);
  const rail = anchor(MID + 0.18, F + 2.0, ZC);

  // ---- the rank's decor, each its own group, shown as it's unlocked ----
  const decor = {};
  const piece = (id, build) => {
    const dk = createKit({ bead: low ? 0 : 1, coarse: low });
    const g = new THREE.Group();
    g.name = `decor-${id}`;
    g.visible = false;
    build(dk, g);
    dk.build(g);
    group.add(g);
    decor[id] = { group: g, kit: dk };
  };
  piece('torans', (dk) => {
    toran(dk, TIFFIN.swing[0] - 0.1, TIFFIN.swing[1] + 0.1, F + 2.45, MID - 0.2, true);
    toran(dk, TIFFIN.pass[0], TIFFIN.pass[1], F + 2.2, MID - 0.2, true);
  });
  piece('marigolds', (dk) => {
    for (const z of [Z0 + 0.5, Z1 - 0.5]) garland(dk, new THREE.Vector3(X0 + 0.4, C - 0.1, z), new THREE.Vector3(MID - 0.4, C - 0.1, z), 0.5);
    garland(dk, new THREE.Vector3(X0 + 0.4, C - 0.1, Z0 + 0.5), new THREE.Vector3(X0 + 0.4, C - 0.1, Z1 - 0.5), 0.7);
  });
  piece('brass_lamp', (dk) => lamp(dk, X0 + 1.2, Z1 - 0.8, 0.55, F));
  piece('film_posters', (dk, g) => {
    const posters = dk.keep(
      paint(1024, 512, (c, w, h) => {
        const cols = ['#c4122b', '#1d4f9a', '#e8b13a', '#2f8a2a'];
        cols.forEach((col, i) => {
          const x = (i * w) / 4;
          const grd = c.createLinearGradient(0, 0, 0, h);
          grd.addColorStop(0, col);
          grd.addColorStop(1, '#0a0606');
          c.fillStyle = grd;
          c.fillRect(x + 8, 8, w / 4 - 16, h - 16);
          c.fillStyle = '#ffe680';
          c.font = '900 44px Impact, sans-serif';
          c.textAlign = 'center';
          c.fillText(['MASS', 'JATHARA', 'TIFFIN', upper('nick')][i], x + w / 8, h - 90);
          c.font = '700 22px Georgia, serif';
          c.fillText(['RELEASING SOON', 'BLOCKBUSTER', 'HOUSE FULL', 'THAGGEDHE LE'][i], x + w / 8, h - 50);
          c.fillStyle = 'rgba(255,255,255,0.18)';
          c.beginPath();
          c.arc(x + w / 8, h * 0.38, 70, 0, Math.PI * 2);
          c.fill();
        });
      }),
    );
    const m = dk.keep(new THREE.MeshStandardMaterial({ map: posters, roughness: 0.7, emissive: 0xffffff, emissiveMap: posters, emissiveIntensity: 0.2 }));
    const p = new THREE.Mesh(dk.keep(new THREE.PlaneGeometry(4.4, 2.2)), m);
    p.position.set((X0 + MID) / 2, F + 2.3, Z1 - t - 0.03);
    p.rotation.y = Math.PI;
    g.add(p);
  });
  piece('neon_sign', (dk, g) => {
    const n = neonSign(dk, [{ text: `${upper('neon', nameOf('king'))} APPROVED`, color: '#ff3fa4', size: 140 }], { w: 3.4, h: 0.7, frame: '#3fd0ff' });
    n.position.set(X0 + t + 0.04, F + 2.75, 80.6 + 2.5);
    n.rotation.y = Math.PI / 2;
    g.add(n);
  });
  piece('big_board', (dk) => {
    for (const s of [-1, 1]) dk.add('box', dk.glow('tf-boardglow', 0xffd34a, 3), { p: [X0 - 0.3, C + 1.2, ZC + s * 8.6], s: [0.12, 1.6, 0.12] });
    dk.beads(
      Array.from({ length: 60 }, (_, i) => new THREE.Vector3(X0 - 0.3, C + 1.9, ZC - 8.6 + (i * 17.2) / 59)),
      [0xff3fa4, 0x3fd0ff, 0xffd34a],
      0.06,
      3,
    );
  });
  piece('tv', (dk, g) => {
    dk.add('box', dk.mat('tf-tvbody', { color: 0x111111, roughness: 0.4 }), { p: [X0 + 0.25, F + 2.7, Z1 - 1.4], r: [0, Math.PI / 2 + 0.5, 0], s: [1.2, 0.7, 0.06] });
    const scr = new THREE.Mesh(dk.keep(new THREE.PlaneGeometry(1.1, 0.62)), dk.glow('tf-tvscreen', 0x3a9a4a, 1.4));
    scr.position.set(X0 + 0.25 + Math.cos(0.5) * 0.04, F + 2.7, Z1 - 1.4 - Math.sin(0.5) * 0.04);
    scr.rotation.y = Math.PI / 2 + 0.5;
    g.add(scr);
  });
  piece('chandelier', (dk) => {
    const at = new THREE.Vector3((X0 + MID) / 2, C - 0.6, ZC);
    dk.add('cyl', dk.mat('tf-brass', { color: 0xe2ac4c, metalness: 1, roughness: 0.3 }), { p: [at.x, C - 0.3, at.z], s: [0.03, 0.6, 0.03] });
    const ring = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ring.push(new THREE.Vector3(at.x + Math.cos(a) * 0.6, at.y, at.z + Math.sin(a) * 0.6), new THREE.Vector3(at.x + Math.cos(a) * 0.35, at.y - 0.25, at.z + Math.sin(a) * 0.35));
    }
    dk.beads(ring, [0xfff6d0, 0xffe0a0], 0.05, 3);
  });

  // the front out on the court (./front.js): its own kit and group, put away while you're walled in
  // (its tube lights in the house's kit, with the house's own tubes: no draw of their own)
  const front = buildFront(group, { detail, renderer, small, steel, tube, house: k, batten: enamel });
  k.build(group);

  // the lights inside: one warm over the hall, one over the kitchen's worktop; lit while you're near.
  // Never hidden, only dimmed to nought: a light shown or hidden has every material in the scene
  // built again (the decision of 2026-12-12, a glow is a glare and the light is a light). Decay 2,
  // as light falls off, each as strong as it was at decay 1.4 where it works (old × d^0.6: the
  // hall's tables 4 m below, the kitchen's worktop 3 m)
  const POWER = [41, 31];
  const lights = [new THREE.PointLight(0xfff1dc, 0, 11, 2), new THREE.PointLight(0xfff6ea, 0, 9, 2)];
  lights[0].position.set((X0 + MID) / 2, C - 0.4, ZC);
  lights[1].position.set(36, C - 0.4, 77.5);
  for (const l of lights) group.add(l);

  let gone = false;
  return {
    group,
    anchors: { stations, tables, pass, rail, fans, menu, menuMat, chairs, fallback },
    decor,
    doors,
    front,
    ready: Promise.all([ready, scans, ...kitchenScans, doors.ready, front.ready]),
    setDecor(ids) {
      const on = new Set(ids);
      for (const [id, d] of Object.entries(decor)) d.group.visible = on.has(id);
    },
    lit(on) {
      const k = typeof on === 'number' ? on : on ? 1 : 0;
      lights.forEach((l, i) => (l.intensity = k * POWER[i]));
    },
    update() {},
    dispose() {
      gone = true;
      for (const d of Object.values(decor)) d.kit.dispose();
      doors.dispose();
      front.dispose();
      k.dispose();
      for (const x of own) x.dispose?.();
      group.removeFromParent();
    },
  };
}
