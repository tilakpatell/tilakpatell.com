// The mansion’s rooms, through its open front doors (./mansion.js builds
// its walls; ./granbyplan.js says where everything in them stands, and is
// walked by). Marble underfoot, a kolam in the foyer round a brass urli of
// floating flowers and diyas; a staircase up the middle to a landing and
// back along each side to the gallery, its runner held by brass rods; a
// chandelier hung two floors down. The living hall: sofas round a silk
// carpet, the cricket on the television, a jhula swinging on its chains, a
// puja corner with its lamps lit. The dining room laid with banana leaves
// for the feast, the sweets by the window, the kitchen behind with the
// biryani on. Dressed for the wedding: a toranam over every doorway,
// marigolds and jasmine looped along the gallery, photos in gilt frames.
// (What stands in the rooms is ./mansionrooms.js’s; the rooms are this.)
//
// buildInside(kit, scene, { detail }) → { update(dt, t) } (the jhula’s
// swing and the fans going round)

import * as THREE from 'three';
import { HOUSE, LEVEL, ROOMS, STAIRS } from './granbyplan';
import { createKit } from './herokit';
import { createPhotoWall } from './photowall';
import { cellOf, floorPlane, kolamMaterial, marbleTexture, photoCell, photoTexture, rugTexture, toran } from './housekit';
import { furnish } from './mansionrooms';
import { catenary } from './signs';

const G = LEVEL.ground;
const C = LEVEL.ceiling;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TIER = { low: 0, mid: 1, high: 2, ultra: 3 };
const MARIGOLD = [0xff8a00, 0xffc21a, 0xff8a00, 0xf2ede2];
const JASMINE = [0xfbf7ea];

export function buildInside(kit, scene, { detail = 'high' } = {}) {
  const tier = TIER[detail] ?? 2;
  const low = tier === 0;
  const marbleTex = kit.keep(marbleTexture());
  const marble = kit.mat('marble', { map: marbleTex, roughness: 0.32, emissive: 0x262118, emissiveMap: marbleTex });
  const ceiling = kit.mat('ceiling', { color: 0xfbf3e4, roughness: 0.9, emissive: 0x2c2418 });
  const paintIn = kit.mat('innerPaint', { color: 0xf4e3c6, roughness: 0.8, emissive: 0x2a1c0c });
  const white = kit.mat('render', { color: 0xf2ece0, roughness: 0.75 });
  const stone = kit.mat('stone', { color: 0xc9bca4, roughness: 0.85 });
  const teak = kit.mat('teak', { color: 0x5a3216, roughness: 0.55 });
  const brass = kit.mat('brass', { color: 0xd9a441, metalness: 1, roughness: 0.25 });
  const gilt = kit.mat('gilt', { color: 0xc8962e, metalness: 0.9, roughness: 0.35 });
  const maroon = kit.mat('curtain', { color: 0x7d0f1c, roughness: 0.9, emissive: 0x1a0204 });
  const dark = kit.mat('frame', { color: 0x1d1714, roughness: 0.5 });
  const water = kit.mat('nightGlass', { color: 0x0b1424, roughness: 0.08, metalness: 0.6, emissive: 0x060a18 });
  const copper = kit.mat('copper', { color: 0xb8733a, metalness: 0.9, roughness: 0.35 });
  const mango = kit.mat('mangoLeaf', { color: 0x2f7a2a, roughness: 0.6, side: THREE.DoubleSide });
  const granite = kit.mat('granite', { color: 0x1d1a1c, roughness: 0.25, metalness: 0.1 });
  const runner = kit.mat('runner', { color: 0x9a1022, roughness: 0.95, emissive: 0x1c0206 });
  const velvet = kit.mat('velvet', { color: 0x0f5a42, roughness: 0.85, emissive: 0x03120c });
  const silk = kit.mat('silkGold', { color: 0xe0a82a, roughness: 0.45, metalness: 0.2, emissive: 0x1c1204 });
  const pink = kit.mat('silkPink', { color: 0xd8356f, roughness: 0.45, emissive: 0x1c0610 });
  const steel = kit.mat('steel', { color: 0xd4d8dc, metalness: 1, roughness: 0.28 });
  const leafMat = kit.mat('leafPlate', { color: 0x3f9a2e, roughness: 0.45, emissive: 0x0a1a06, side: THREE.DoubleSide });
  const cove = kit.glow('cove', 0xffcf8a, 1.3);
  const kolam = kolamMaterial(kit);
  // (his photos, once they've opened, in the frames' one picture: ./photowall.js)
  const wall = kit.keep(createPhotoWall({ slots: low ? 9 : 20, use: ['portrait', 'standing', 'wall'], standIn: photoTexture(), standInCell: (i) => photoCell(i % 8), tier: ['low', 'mid', 'high', 'high'][tier] }));
  const photoTex = wall.texture;
  const photos = kit.mat('photos', { map: photoTex, roughness: 0.55, emissive: 0xffffff, emissiveMap: photoTex, emissiveIntensity: 0.22 });

  const box = (m, [x0, x1, z0, z1], y0, y1) => kit.add('box', m, { p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], s: [x1 - x0, y1 - y0, z1 - z0] });
  // a box from a to b, its length along the line between them
  const beam = (m, a, b, w, h) => {
    const d = b.clone().sub(a);
    kit.add('box', m, { p: a.clone().lerp(b, 0.5).toArray(), r: [-Math.atan2(d.y, Math.hypot(d.x, d.z)), Math.atan2(d.x, d.z), 0], order: 'YXZ', s: [w, h, d.length()] });
  };
  const rod = (m, a, b, r, k = kit) => {
    const d = b.clone().sub(a);
    k.add('cyl', m, { p: a.clone().lerp(b, 0.5).toArray(), r: [Math.atan2(Math.hypot(d.x, d.z), d.y), Math.atan2(d.x, d.z), 0], order: 'YXZ', s: [r * 2, d.length(), r * 2] });
  };
  const floor = (m, [x0, x1, z0, z1], y, tile = 2.4) => kit.addGeo(floorPlane(x1 - x0, z1 - z0, tile), m, { p: [(x0 + x1) / 2, y, (z0 + z1) / 2] });
  const piece =
    (fr) =>
    (shape, m, [a, y, f], [sa, sy, sf], r) =>
      kit.add(shape, m, { p: fr.p(a, y, f), s: fr.s(sa, sy, sf), r });

  // what’s strung or heaped: one draw a pool however many (flowers and
  // fruit; little things, food and jasmine; and three that shine)
  const pools = { big: [], small: [], fairy: [], bulbs: [], crystals: [] };
  const SIZE = { big: [0.07, 0], small: [0.034, 0], fairy: [0.035, 3], bulbs: [0.05, 4], crystals: [0.026, 1.6] };
  const put = (pool, p, hex) => pools[pool].push([p, hex]);
  const swag = (a, b, sag, hexes = MARIGOLD, pool = 'big', step = 0.14) => {
    const n = Math.max(4, Math.round(a.distanceTo(b) / step));
    catenary(a, b, sag, n).forEach((p, i) => put(pool, p, hexes[i % hexes.length]));
  };
  // a heap of round things on a plate: rings of them, smaller going up
  const heap = (pool, x, y, z, r, hexes, rows = 3) => {
    const d = SIZE[pool][0] * 2;
    for (let k = 0, rr = r; k < rows && rr >= 0; k++, rr -= d * 0.9) {
      const n = Math.max(1, Math.floor((Math.PI * 2 * rr) / d));
      for (let i = 0; i < n; i++) put(pool, V(x + Math.cos((i / n) * Math.PI * 2) * rr, y + k * d * 0.8, z + Math.sin((i / n) * Math.PI * 2) * rr), hexes[(i + k) % hexes.length]);
    }
  };

  // underfoot: marble through the rooms, the doorways’ thresholds, the foyer’s border in granite
  const R = ROOMS;
  // (8 mm proud of the slab: three depth steps from the overview, 80 m off at near 0.15, where 4 mm was under two)
  for (const room of [R.foyer, R.living, R.alcove, R.dining, R.sweets, R.kitchen]) floor(marble, room, G + 0.008);
  for (const t of [
    [-1.9, 1.9, HOUSE.front - HOUSE.t, HOUSE.front],
    [-7.15, -6.85, -38, -34],
    [6.85, 7.15, -38, -34],
    [13, 15, -41.15, -40.85],
  ])
    box(granite, t, G - 0.02, G + 0.016);
  for (const [x0, x1, z0, z1] of [
    [-6.3, 6.3, -38.35, -38.15],
    [-6.3, 6.3, -33.15, -32.95],
    [-6.3, -6.1, -38.35, -32.95],
    [6.1, 6.3, -38.35, -32.95],
  ])
    box(granite, [x0, x1, z0, z1], G, G + 0.013); // (5 mm over the marble)
  kit.addGeo(floorPlane(3.5, 3.5, 3.5), kolam, { p: [0, G + 0.016, -36.4] });
  const rugTex = kit.keep(rugTexture());
  const rug = kit.mat('rug', { map: rugTex, roughness: 0.95, emissive: 0xffffff, emissiveMap: rugTex, emissiveIntensity: 0.12, polygonOffset: true, polygonOffsetFactor: -2 });
  kit.addGeo(new THREE.PlaneGeometry(8, 5.1).rotateX(-Math.PI / 2), rug, { p: [-17.6, G + 0.014, -41], r: [0, Math.PI / 2, 0] });

  // overhead: the rooms’ ceilings with a cove of light round the living hall’s
  // and the dining room’s; the foyer’s two floors up, coffered in maroon and gilt
  for (const room of [R.living, R.alcove, R.dining, R.sweets, R.kitchen]) box(ceiling, room, C, LEVEL.first);
  for (const [x0, x1, z0, z1] of [R.living, R.dining]) {
    const i = 0.8;
    for (const b of [
      [x0, x1, z0, z0 + i],
      [x0, x1, z1 - i, z1],
      [x0, x0 + i, z0 + i, z1 - i],
      [x1 - i, x1, z0 + i, z1 - i],
    ])
      box(ceiling, b, C - 0.22, C);
    for (const b of [
      [x0 + i, x1 - i, z0 + i, z0 + i + 0.05],
      [x0 + i, x1 - i, z1 - i - 0.05, z1 - i],
      [x0 + i, x0 + i + 0.05, z0 + i, z1 - i],
      [x1 - i - 0.05, x1 - i, z0 + i, z1 - i],
    ])
      box(cove, b, C - 0.25, C - 0.2);
    for (const b of [
      [x0, x1, z0, z0 + 0.06],
      [x0, x1, z1 - 0.06, z1],
      [x0, x0 + 0.06, z0, z1],
      [x1 - 0.06, x1, z0, z1],
    ])
      box(gilt, b, C - 0.3, C - 0.22);
  }
  const [fx0, fx1, fz0, fz1] = R.foyer;
  box(ceiling, R.foyer, LEVEL.foyerTop, LEVEL.foyerTop + 0.2);
  for (let x = fx0 + 0.25; x < fx1 - 1; x += 2.25)
    for (let z = fz0 + 0.3; z < fz1 - 1; z += 2.55) {
      box(maroon, [x, x + 2.0, z, z + 2.3], LEVEL.foyerTop - 0.04, LEVEL.foyerTop);
      box(gilt, [x - 0.06, x + 2.06, z - 0.06, z + 2.36], LEVEL.foyerTop - 0.03, LEVEL.foyerTop - 0.005);
    }
  for (const b of [
    [fx0, fx1, fz0, fz0 + 0.1],
    [fx0, fx1, fz1 - 0.1, fz1],
    [fx0, fx0 + 0.1, fz0, fz1],
    [fx1 - 0.1, fx1, fz0, fz1],
  ])
    box(gilt, b, LEVEL.foyerTop - 0.2, LEVEL.foyerTop);

  // the landing, panelled in teak under it, and the galleries round the foyer
  const [lx0, lx1, , lz1] = STAIRS.landing;
  box(paintIn, STAIRS.landing, G, LEVEL.landing - 0.02);
  floor(marble, STAIRS.landing, LEVEL.landing);
  for (const s of [-1, 1]) {
    const [a0, a1] = s < 0 ? [-4.85, -2.35] : [2.35, 4.85];
    box(teak, [a0, a1, lz1 - 0.02, lz1 + 0.03], G, LEVEL.landing - 0.05);
    for (let y = G + 0.25; y < LEVEL.landing - 0.6; y += 1) for (const k of [0, 1]) box(gilt, [a0 + 0.18 + k * 1.15, a0 + 1.12 + k * 1.15, lz1 + 0.03, lz1 + 0.05], y, y + 0.03);
  }
  box(gilt, [lx0, lx1, lz1, lz1 + 0.06], LEVEL.landing - 0.06, LEVEL.landing + 0.01);
  for (const g of STAIRS.gallery) {
    const [x0, x1, z0, z1] = g;
    const z = Math.min(z1, HOUSE.front - HOUSE.t); // (the front one runs into the wall, to the balcony’s door)
    box(ceiling, [x0, x1, z0, z], C, LEVEL.first - 0.02);
    floor(marble, [x0, x1, z0, z], LEVEL.first);
    if (z0 > -36) box(gilt, [x0, x1, z0 - 0.05, z0 + 0.01], C - 0.02, LEVEL.first + 0.02);
    else box(gilt, x0 < 0 ? [x1 - 0.01, x1 + 0.05, z0, z1] : [x0 - 0.05, x0 + 0.01, z0, z1], C - 0.02, LEVEL.first + 0.02);
  }

  // the stairs: marble steps, a red runner down the middle of each held by brass rods
  const flight = (r, run) => {
    const [x0, x1, z0, z1] = r.box;
    const n = Math.round(Math.abs(r.to - r.from) / 0.15);
    const rise = (r.to - r.from) / n; // (going from z0 to z1)
    const dz = (z1 - z0) / n;
    const cx = (x0 + x1) / 2;
    for (let i = 0; i < n; i++) {
      const top = r.from + rise * (i + (rise > 0 ? 1 : 0));
      const [a, b] = [z0 + dz * i, z0 + dz * (i + 1)];
      box(marble, [x0, x1, a, b], G, top);
      box(runner, [cx - run / 2, cx + run / 2, a, b], top, top + 0.012);
      // (the riser, the side that faces down the flight)
      const edge = rise > 0 ? a : b;
      const out = rise > 0 ? -1 : 1;
      box(runner, [cx - run / 2, cx + run / 2, edge + out * 0.012 - 0.006, edge + out * 0.012 + 0.006], top - Math.abs(rise), top);
      if (!low) rod(brass, V(cx - run / 2 - 0.06, top - Math.abs(rise) + 0.03, edge + out * 0.03), V(cx + run / 2 + 0.06, top - Math.abs(rise) + 0.03, edge + out * 0.03), 0.014);
    }
  };
  flight(STAIRS.middle, 2.4);
  flight(STAIRS.west, 1.2);
  flight(STAIRS.east, 1.2);

  // the balustrades: a teak rail, white turned balusters (a panel where there’s
  // little detail), a newel post with a brass cap at each end
  const baluster = kit.keep(
    new THREE.LatheGeometry(
      [
        [0.03, 0],
        [0.034, 0.06],
        [0.022, 0.12],
        [0.05, 0.3],
        [0.055, 0.38],
        [0.03, 0.5],
        [0.02, 0.8],
        [0.03, 0.9],
        [0.03, 1],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      8,
    ),
  );
  const balustrade = (a, b, h = 0.95) => {
    const len = a.distanceTo(b);
    const up = V(0, h, 0);
    beam(teak, a.clone().add(up), b.clone().add(up), 0.09, 0.08);
    beam(teak, a.clone().add(V(0, 0.08, 0)), b.clone().add(V(0, 0.08, 0)), 0.07, 0.05);
    if (low) beam(white, a.clone().add(V(0, h / 2 + 0.04, 0)), b.clone().add(V(0, h / 2 + 0.04, 0)), 0.03, h - 0.1);
    else
      for (let k = 0.16; k < len - 0.08; k += tier > 1 ? 0.16 : 0.32) {
        const p = a.clone().lerp(b, k / len);
        kit.addGeo(baluster, white, { p: [p.x, p.y + 0.08, p.z], s: [1, h - 0.08, 1] });
      }
    for (const p of [a, b]) {
      kit.add('box', teak, { p: [p.x, p.y + (h + 0.15) / 2, p.z], s: [0.2, h + 0.15, 0.2] });
      kit.add('sphere', brass, { p: [p.x, p.y + h + 0.22, p.z], s: 0.17 });
    }
  };
  const M = STAIRS.middle.box;
  for (const x of [-2.28, 2.28]) balustrade(V(x, G, M[3]), V(x, LEVEL.landing, M[2]));
  for (const x of [-4.92, 4.92]) balustrade(V(x, LEVEL.landing, -43), V(x, LEVEL.first, -38.5));
  for (const s of [-1, 1]) {
    balustrade(V(s * 2.35, LEVEL.landing, -43.08), V(s * 4.85, LEVEL.landing, -43.08));
    balustrade(V(s * 4.92, LEVEL.first, -38.5), V(s * 4.92, LEVEL.first, -34.58));
  }
  balustrade(V(-4.92, LEVEL.first, -34.58), V(4.92, LEVEL.first, -34.58));
  // (a stringer along each flight’s open side)
  for (const [x, y0, y1, z0, z1] of [
    [-2.22, G, LEVEL.landing, M[3], M[2]],
    [2.22, G, LEVEL.landing, M[3], M[2]],
    [-4.99, LEVEL.landing, LEVEL.first, -43, -38.5],
    [4.99, LEVEL.landing, LEVEL.first, -43, -38.5],
  ])
    beam(teak, V(x, y0 - 0.12, z0), V(x, y1 - 0.12, z1), 0.05, 0.34);

  // the chandelier: three tiers of brass rings and candles, strings of crystal swung between them
  const CH = V(0, 0, -38);
  rod(brass, V(CH.x, LEVEL.foyerTop, CH.z), V(CH.x, 7.0, CH.z), 0.03);
  kit.add('cyl', gilt, { p: [CH.x, LEVEL.foyerTop - 0.03, CH.z], s: [1.4, 0.06, 1.4] });
  kit.add('ring', gilt, { p: [CH.x, LEVEL.foyerTop - 0.07, CH.z], r: [Math.PI / 2, 0, 0], s: [1.6, 1.6, 0.8] });
  for (const [y, r] of [
    [8.3, 0.25],
    [7.8, 0.12],
  ])
    kit.add('sphere', brass, { p: [CH.x, y, CH.z], s: [r * 2, r * 2.6, r * 2] });
  kit.add('cone', brass, { p: [CH.x, 6.75, CH.z], r: [Math.PI, 0, 0], s: [0.2, 0.5, 0.2] });
  put('crystals', V(CH.x, 6.42, CH.z), 0xdfefff);
  const tiers = [
    [7.95, 1.5, 12],
    [7.45, 1.0, 8],
    [7.0, 0.55, 6],
  ].slice(0, low ? 2 : 3);
  for (const [y, r, n] of tiers) {
    kit.addGeo(kit.keep(new THREE.TorusGeometry(r, 0.035, 6, 48)), brass, { p: [CH.x, y, CH.z], r: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const p = V(CH.x + Math.cos(a) * r, y, CH.z + Math.sin(a) * r);
      rod(brass, V(CH.x, y + 0.25, CH.z), p, 0.016);
      kit.add('cyl', brass, { p: [p.x, y + 0.03, p.z], s: [0.1, 0.05, 0.1] });
      kit.add('cyl', white, { p: [p.x, y + 0.12, p.z], s: [0.05, 0.14, 0.05] });
      put('bulbs', V(p.x, y + 0.24, p.z), 0xffd9a0);
      if (low) continue;
      const q = V(CH.x + Math.cos(a + Math.PI / n) * r, y, CH.z + Math.sin(a + Math.PI / n) * r);
      catenary(p, V(CH.x + Math.cos(a + (Math.PI * 2) / n) * r, y, CH.z + Math.sin(a + (Math.PI * 2) / n) * r), 0.14, 6).forEach((c, k) => k && put('crystals', c, k % 2 ? 0xdfefff : 0xfff3d6));
      for (let k = 1; k <= (tier > 2 ? 6 : 4); k++) put('crystals', V(q.x, y - 0.1 - k * 0.06, q.z), 0xeaf4ff);
    }
  }

  const m = { brass, copper, dark, gilt, granite, kolam, leafMat, mango, maroon, marble, pink, silk, steel, stone, teak, velvet, water, white };
  const swings = furnish({ kit, scene, m, low, box, rod, piece, put, swag, heap });

  // the doorways inside: teak frames, a toranam over each, marigolds down their sides
  const F = HOUSE.front - HOUSE.t;
  for (const s of [-1, 1]) {
    for (const x of [s * 6.83, s * 7.17]) {
      const d = Math.sign(x - s * 7); // (off which face of the wall)
      const fx = x + d * 0.02;
      for (const z of [-38.1, -33.9]) box(teak, [fx - 0.04, fx + 0.04, z - 0.1, z + 0.1], G, 4.5);
      box(teak, [fx - 0.04, fx + 0.04, -38.2, -33.8], 4.4, 4.62);
      toran(kit, -38, -34, 4.58, x + d * 0.1, true);
      if (!low) for (const z of [-37.9, -34.1]) swag(V(x + d * 0.12, 4.4, z), V(x + d * 0.12, 2.6, z), 0.02);
    }
    box(teak, [s * 2.03 - 0.13, s * 2.03 + 0.13, F - 0.08, F], G, 4.6);
    box(teak, [s * 0.93 - 0.13, s * 0.93 + 0.13, F - 0.06, F], LEVEL.first, 7.9);
    box(maroon, [s * 1.25 - 0.22, s * 1.25 + 0.22, F - 0.14, F - 0.06], LEVEL.first, 8.2);
  }
  box(teak, [-2.16, 2.16, F - 0.08, F], 4.6, 4.9);
  box(teak, [-1.06, 1.06, F - 0.06, F], 7.9, 8.06);
  toran(kit, -1.9, 1.9, 4.85, F - 0.14);
  toran(kit, -0.8, 0.8, 8.1, F - 0.14);
  for (const z of [-40.83, -41.17]) {
    for (const x of [12.9, 15.1]) box(teak, [x - 0.1, x + 0.1, z - 0.03, z + 0.03], G, 3.7);
    box(teak, [12.8, 15.2, z - 0.03, z + 0.03], 3.6, 3.8);
    toran(kit, 13, 15, 3.78, z + (z > -41 ? 0.06 : -0.06));
  }

  // marigolds and jasmine looped along the gallery’s edge, and hung down from it
  const edge = -34.6;
  for (let x = -4.85; x < 4.8; x += 1.62) {
    swag(V(x, C - 0.05, edge), V(x + 1.62, C - 0.05, edge), 0.5);
    swag(V(x, C - 0.1, edge - 0.03), V(x + 1.62, C - 0.1, edge - 0.03), 0.7, JASMINE, 'small', 0.06);
    swag(V(x, C - 0.05, edge), V(x, C - 1.3, edge), 0.02);
  }
  for (const s of [-1, 1])
    for (let z = -38.5; z < -34.6; z += 1.3) {
      swag(V(s * 4.97, C - 0.05, z), V(s * 4.97, C - 0.05, z + 1.3), 0.45);
      swag(V(s * 4.97, C - 0.05, z), V(s * 4.97, C - 1.1, z), 0.02);
    }
  for (const x of [-2.28, 2.28]) {
    const a = V(x, G + 1.03, M[3]);
    const b = V(x, LEVEL.landing + 1.03, M[2]);
    for (let k = 0; k < 3; k++) swag(a.clone().lerp(b, k / 3), a.clone().lerp(b, (k + 1) / 3), 0.35);
  }
  // fairy lights along the gallery’s rail
  if (!low)
    for (const [a, b] of [
      [V(-4.92, LEVEL.first + 1.0, edge + 0.02), V(4.92, LEVEL.first + 1.0, edge + 0.02)],
      [V(-4.92, LEVEL.first + 1.0, -38.5), V(-4.92, LEVEL.first + 1.0, edge)],
      [V(4.92, LEVEL.first + 1.0, -38.5), V(4.92, LEVEL.first + 1.0, edge)],
    ])
      catenary(a, b, 0, Math.round(a.distanceTo(b) / 0.18)).forEach((p, i) => put('fairy', p, [0xfff1c4, 0xffc86a][i % 2]));

  // photos in gilt frames: up the stairs, over the landing, round the rooms
  const frame = (x, y, z, yaw, w, h) => {
    const [nx, nz] = [Math.sin(yaw), Math.cos(yaw)];
    kit.add('box', gilt, { p: [x + nx * 0.025, y, z + nz * 0.025], r: [0, yaw, 0], s: [w + 0.16, h + 0.16, 0.05] });
    kit.addGeo(cellOf(new THREE.PlaneGeometry(w, h), wall.cell(w, h)), photos, { p: [x + nx * 0.053, y, z + nz * 0.053], r: [0, yaw, 0] });
  };
  const E = Math.PI / 2;
  const frames = [
    [0, 4.95, -47.7, 0, 2.4, 1.5],
    [-6.85, 5.25, -41.8, E, 0.9, 1.2],
    [-6.85, 6.1, -39.6, E, 0.9, 1.2],
    [6.85, 5.25, -41.8, -E, 0.9, 1.2],
    [6.85, 6.1, -39.6, -E, 0.9, 1.2],
    [-6.85, 7.2, -36.5, E, 1.6, 1.1],
    [6.85, 7.2, -36.5, -E, 1.6, 1.1],
    [-3.6, 2.4, -42.95, 0, 1.0, 0.75],
    [3.6, 2.4, -42.95, 0, 1.0, 0.75],
    [-18, G + 2.3, -47.7, 0, 1.1, 0.8],
    [-14, G + 2.3, -47.7, 0, 1.1, 0.8],
    [-18, G + 2.3, -34.3, Math.PI, 1.1, 0.8],
    [-14, G + 2.3, -34.3, Math.PI, 1.1, 0.8],
    [-7.15, G + 2.4, -44.5, -E, 1.0, 1.3],
    [-7.15, G + 2.4, -41.4, -E, 1.4, 1.0],
    [18.7, G + 2.3, -40.85, 0, 2.2, 1.2],
    [21.7, G + 2.3, -39.6, -E, 0.8, 1.1],
    [14, G + 2.3, -34.3, Math.PI, 1.1, 0.8],
    [18, G + 2.3, -34.3, Math.PI, 1.1, 0.8],
  ];
  frames.slice(0, low ? 9 : frames.length).forEach(([x, y, z, yaw, w, h]) => frame(x, y, z, yaw, w, h));

  // the ceiling fans, going round (the living hall’s and the kitchen’s)
  const fans = [];
  if (!low)
    for (const [x, z] of [
      [-15, -41.6],
      [14.5, -44.5],
    ]) {
      const g = new THREE.Group();
      g.position.set(x, C, z);
      const sub = createKit();
      kit.keep({ dispose: () => sub.dispose() });
      sub.add('cyl', brass, { p: [0, -0.3, 0], s: [0.05, 0.6, 0.05] });
      sub.add('cyl', brass, { p: [0, -0.66, 0], s: [0.34, 0.16, 0.34] });
      sub.add('half', brass, { p: [0, -0.74, 0], r: [Math.PI, 0, 0], s: [0.3, 0.18, 0.3] });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        sub.add('box', teak, { p: [Math.cos(a) * 0.5, -0.66, Math.sin(a) * 0.5], r: [0, -a, 0.08], s: [0.72, 0.02, 0.15] });
      }
      sub.build(g);
      scene.add(g);
      fans.push(g);
    }

  // the strings and heaps, a draw each
  for (const [k, list] of Object.entries(pools))
    if (list.length)
      scene.add(
        kit.beads(
          list.map(([p]) => p),
          list.map(([, h]) => h),
          ...SIZE[k],
        ),
      );

  // warm light from within: the chandelier’s, then the living hall’s, then the dining room’s
  const lights = [
    [0xffcf8a, 30, 16, 0, 7.2, -38],
    [0xffc890, 16, 11, -14, 3.7, -40],
    [0xffcf90, 16, 11, 14.5, 3.7, -38],
  ].slice(0, tier);
  for (const [hex, k, d, x, y, z] of lights) {
    const l = new THREE.PointLight(hex, k, d, 1.5);
    l.position.set(x, y, z);
    scene.add(l);
  }

  return {
    update(dt, t) {
      for (const g of swings) g.rotation.x = Math.sin(t * 1.4) * 0.06;
      for (const g of fans) g.rotation.y += dt * 5;
    },
  };
}
