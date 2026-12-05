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
//
// buildInside(kit, scene, { detail }) → { update(dt, t) } (the jhula’s
// swing and the fans going round)

import * as THREE from 'three';
import { FURNITURE, HOUSE, LEVEL, ROOMS, STAIRS } from './granbyplan';
import { createKit, paint } from './herokit';
import { cellOf, floorPlane, kolamTexture, lamp, marbleTexture, photoCell, photoTexture, rugTexture, toran } from './housekit';
import { catenary } from './signs';

const G = LEVEL.ground;
const C = LEVEL.ceiling;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TIER = { low: 0, mid: 1, high: 2, ultra: 3 };
const MARIGOLD = [0xff8a00, 0xffc21a, 0xff8a00, 0xf2ede2];
const JASMINE = [0xfbf7ea];

// a piece’s own frame, from the middle of its box: `a` across it, `f` toward where it faces
export function facing(box, face = '+z') {
  const [x0, x1, z0, z1] = box;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const onX = face[1] === 'x';
  const k = face[0] === '-' ? -1 : 1;
  return {
    cx,
    cz,
    wide: onX ? z1 - z0 : x1 - x0,
    deep: onX ? x1 - x0 : z1 - z0,
    p: (a, y, f) => (onX ? [cx + k * f, y, cz + a] : [cx + a, y, cz + k * f]),
    s: (sa, sy, sf) => (onX ? [sf, sy, sa] : [sa, sy, sf]),
    lying: onX ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2], // (a cylinder lying across it)
    yaw: onX ? (k * Math.PI) / 2 : k > 0 ? 0 : Math.PI,
  };
}

// the television’s picture: the cricket, the last overs of a chase
function screenTexture() {
  return paint(512, 288, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#07122c');
    sky.addColorStop(0.45, '#16305c');
    sky.addColorStop(1, '#0c2414');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = ['#d8d0c0', '#2a5fd8', '#f2c230', '#e04a3a', '#ffffff'][i % 5];
      g.fillRect((i * 97) % w, 70 + ((i * 53) % 60), 2, 2);
    }
    for (const x of [40, w - 40]) {
      const glow = g.createRadialGradient(x, 30, 2, x, 30, 60);
      glow.addColorStop(0, 'rgba(255,255,240,1)');
      glow.addColorStop(1, 'rgba(255,255,240,0)');
      g.fillStyle = glow;
      g.fillRect(x - 60, 0, 120, 100);
    }
    g.fillStyle = '#2f8a3a';
    g.beginPath();
    g.ellipse(w / 2, h * 0.86, w * 0.72, h * 0.4, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.06)';
    for (let x = -w; x < w * 2; x += 56) {
      g.beginPath();
      g.moveTo(x, h);
      g.lineTo(x + 28, h);
      g.lineTo(w / 2 + (x - w / 2) * 0.35 + 10, h * 0.5);
      g.lineTo(w / 2 + (x - w / 2) * 0.35, h * 0.5);
      g.fill();
    }
    g.fillStyle = '#d6c08a';
    g.beginPath();
    g.moveTo(w / 2 - 12, h * 0.52);
    g.lineTo(w / 2 + 12, h * 0.52);
    g.lineTo(w / 2 + 34, h - 34);
    g.lineTo(w / 2 - 34, h - 34);
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.78)';
    g.fillRect(0, h - 34, w, 34);
    g.fillStyle = '#1d5fd8';
    g.fillRect(0, h - 34, 84, 34);
    g.fillStyle = '#ffffff';
    g.font = 'bold 20px sans-serif';
    g.textBaseline = 'middle';
    g.fillText('IND', 18, h - 17);
    g.fillText('287/4', 100, h - 17);
    g.font = '16px sans-serif';
    g.fillText('48.2 ov', 172, h - 17);
    g.fillStyle = '#ffd24a';
    g.fillText('NEED 12 OFF 10', 300, h - 17);
    g.fillStyle = '#d81e2c';
    g.fillRect(14, 12, 52, 22);
    g.fillStyle = '#ffffff';
    g.font = 'bold 14px sans-serif';
    g.fillText('LIVE', 22, 24);
  });
}

// a banana leaf as it’s laid for a meal: long, its tip rounded, a metre a unit
function leafShape() {
  const s = new THREE.Shape();
  s.moveTo(-0.5, -0.5);
  s.lineTo(0.3, -0.5);
  s.quadraticCurveTo(0.5, -0.5, 0.5, 0);
  s.quadraticCurveTo(0.5, 0.5, 0.3, 0.5);
  s.lineTo(-0.5, 0.5);
  s.closePath();
  return new THREE.ShapeGeometry(s, 6).rotateX(-Math.PI / 2);
}

export function buildInside(kit, scene, { detail = 'high' } = {}) {
  const tier = TIER[detail] ?? 2;
  const low = tier === 0;
  const marbleTex = kit.keep(marbleTexture());
  const marble = kit.mat('marble', { map: marbleTex, roughness: 0.18, emissive: 0x2e281e, emissiveMap: marbleTex });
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
  const flame = kit.glow('flame', 0xffa030, 4);
  const cove = kit.glow('cove', 0xffcf8a, 1.3);
  const kolamTex = kit.keep(kolamTexture());
  const kolam = kit.mat('kolam', { map: kolamTex, transparent: true, depthWrite: false, roughness: 0.9, emissive: 0xffffff, emissiveMap: kolamTex, emissiveIntensity: 0.18, polygonOffset: true, polygonOffsetFactor: -2 });
  const photoTex = kit.keep(photoTexture());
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
  const piece = (fr) => (shape, m, [a, y, f], [sa, sy, sf], r) => kit.add(shape, m, { p: fr.p(a, y, f), s: fr.s(sa, sy, sf), r });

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
  for (const room of [R.foyer, R.living, R.alcove, R.dining, R.sweets, R.kitchen]) floor(marble, room, G + 0.004);
  for (const t of [
    [-1.9, 1.9, HOUSE.front - HOUSE.t, HOUSE.front],
    [-7.15, -6.85, -38, -34],
    [6.85, 7.15, -38, -34],
    [13, 15, -41.15, -40.85],
  ])
    box(granite, t, G - 0.02, G + 0.012);
  for (const [x0, x1, z0, z1] of [
    [-6.3, 6.3, -38.35, -38.15],
    [-6.3, 6.3, -33.15, -32.95],
    [-6.3, -6.1, -38.35, -32.95],
    [6.1, 6.3, -38.35, -32.95],
  ])
    box(granite, [x0, x1, z0, z1], G, G + 0.008);
  kit.addGeo(floorPlane(3.5, 3.5, 3.5), kolam, { p: [0, G + 0.012, -36.4] });
  const rugTex = kit.keep(rugTexture());
  const rug = kit.mat('rug', { map: rugTex, roughness: 0.95, emissive: 0xffffff, emissiveMap: rugTex, emissiveIntensity: 0.12, polygonOffset: true, polygonOffsetFactor: -2 });
  kit.addGeo(new THREE.PlaneGeometry(8, 5.1).rotateX(-Math.PI / 2), rug, { p: [-17.6, G + 0.014, -41], r: [0, Math.PI / 2, 0] });

  // overhead: the rooms’ ceilings with a cove of light round the living hall’s
  // and the dining room’s; the foyer’s two floors up, coffered in maroon and gilt
  for (const room of [R.living, R.alcove, R.dining, R.sweets, R.kitchen]) box(ceiling, room, C, LEVEL.first);
  for (const [x0, x1, z0, z1] of [R.living, [R.dining[0], R.dining[1], R.dining[2], R.dining[3]]]) {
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
  const [lx0, lx1, lz0, lz1] = STAIRS.landing;
  box(paintIn, STAIRS.landing, G, LEVEL.landing - 0.02);
  floor(marble, STAIRS.landing, LEVEL.landing);
  for (const s of [-1, 1]) {
    const [a0, a1] = s < 0 ? [-4.85, -2.35] : [2.35, 4.85];
    box(teak, [a0, a1, lz1 - 0.02, lz1 + 0.03], G, LEVEL.landing - 0.05);
    for (let y = G + 0.25; y < LEVEL.landing - 0.6; y += 1)
      for (const k of [0, 1]) box(gilt, [a0 + 0.18 + k * 1.15, a0 + 1.12 + k * 1.15, lz1 + 0.03, lz1 + 0.05], y, y + 0.03);
  }
  box(gilt, [lx0, lx1, lz1, lz1 + 0.06], LEVEL.landing - 0.06, LEVEL.landing + 0.01);
  for (const g of STAIRS.gallery) {
    const [x0, x1, z0, z1] = g;
    const z = Math.max(z1 - 0.01, HOUSE.front - HOUSE.t);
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
  const balustrade = (a, b, h = 0.95) => {
    const len = a.distanceTo(b);
    const up = V(0, h, 0);
    beam(teak, a.clone().add(up), b.clone().add(up), 0.09, 0.08);
    beam(teak, a.clone().add(V(0, 0.08, 0)), b.clone().add(V(0, 0.08, 0)), 0.07, 0.05);
    if (low) beam(white, a.clone().add(V(0, h / 2 + 0.04, 0)), b.clone().add(V(0, h / 2 + 0.04, 0)), 0.03, h - 0.1);
    else
      for (let k = 0.16; k < len - 0.08; k += tier > 1 ? 0.16 : 0.32) {
        const p = a.clone().lerp(b, k / len);
        kit.add('cyl', white, { p: [p.x, p.y + 0.08 + (h - 0.08) / 2, p.z], s: [0.05, h - 0.08, 0.05] });
        kit.add('sphere', white, { p: [p.x, p.y + 0.08 + (h - 0.08) * 0.35, p.z], s: [0.1, 0.16, 0.1] });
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

  // the doors, open: teak, panelled both sides, studded in brass
  const doorLeaf = (f) => {
    const [x0, x1, z0, z1] = f.box;
    const x = (x0 + x1) / 2;
    box(teak, f.box, G + 0.02, f.y1);
    for (const side of [-1, 1]) {
      const fx = x + side * ((x1 - x0) / 2 + 0.012);
      for (let row = 0; row < 3; row++) {
        const y0 = G + 0.25 + row * 1.08;
        kit.add('box', dark, { p: [fx, y0 + 0.45, (z0 + z1) / 2], s: [0.025, 0.9, z1 - z0 - 0.4] });
        if (low) continue;
        for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) kit.add('sphere', brass, { p: [fx + side * 0.012, y0 + 0.12 + j * 0.33, z0 + 0.35 + i * ((z1 - z0 - 0.7) / 3)], s: 0.06 });
      }
      kit.add('ring', brass, { p: [fx + side * 0.03, G + 1.9, z0 + 0.25], r: [0, Math.PI / 2, 0], s: 0.22 });
    }
  };

  // the urli on the kolam: a stone foot, a brass bowl of water, petals and diyas floating
  const urli = ([x, z, r]) => {
    kit.add('cyl', stone, { p: [x, G + 0.16, z], s: [r * 1.2, 0.32, r * 1.2] });
    kit.add('half', brass, { p: [x, G + 0.58, z], r: [Math.PI, 0, 0], s: [r * 2, 0.55, r * 2] });
    kit.addGeo(kit.keep(new THREE.TorusGeometry(r, 0.035, 6, 40)), brass, { p: [x, G + 0.58, z], r: [Math.PI / 2, 0, 0] });
    kit.add('cyl', water, { p: [x, G + 0.55, z], s: [r * 1.9, 0.02, r * 1.9] });
    for (let i = 0; i < (low ? 24 : 70); i++) {
      const a = i * 2.399;
      const d = Math.sqrt((i + 0.5) / (low ? 24 : 70)) * r * 0.85;
      put('small', V(x + Math.cos(a) * d, G + 0.565, z + Math.sin(a) * d), [0xff8a00, 0xd81e3a, 0xffc21a, 0xf6f0e4, 0xe0457a][i % 5]);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const [dx, dz] = [x + Math.cos(a) * r * 0.55, z + Math.sin(a) * r * 0.55];
      kit.add('cyl', copper, { p: [dx, G + 0.58, dz], s: [0.12, 0.04, 0.12] });
      kit.add('cone', flame, { p: [dx, G + 0.64, dz], s: [0.035, 0.08, 0.035] });
    }
    for (let i = 0; i < 8; i++) put('big', V(x + Math.cos(i * 0.785) * 0.12, G + 0.6, z + Math.sin(i * 0.785) * 0.12), 0xf08ab0);
  };

  // the sofas: velvet, a gilt edge along the backs, silk cushions leant on them
  const sofa = (f) => {
    const fr = facing(f.box, f.face);
    const P = piece(fr);
    const { wide: W, deep: D } = fr;
    P('box', velvet, [0, G + 0.26, 0], [W, 0.32, D]);
    P('box', velvet, [0, G + 0.72, -D / 2 + 0.14], [W, 0.62, 0.28]);
    P('box', gilt, [0, G + 1.04, -D / 2 + 0.14], [W, 0.03, 0.3]);
    for (const s of [-1, 1]) P('box', velvet, [s * (W / 2 - 0.12), G + 0.58, 0], [0.24, 0.32, D]);
    const n = Math.max(2, Math.round((W - 0.5) / 1.1));
    const cw = (W - 0.5) / n;
    for (let i = 0; i < n; i++) P('box', velvet, [-W / 2 + 0.25 + cw * (i + 0.5), G + 0.5, 0.1], [cw - 0.03, 0.14, D - 0.36]);
    for (const s of [-1, 1]) for (const t of [-1, 1]) P('cyl', brass, [s * (W / 2 - 0.1), G + 0.05, t * (D / 2 - 0.1)], [0.07, 0.1, 0.07]);
    for (let i = 0; i <= n; i++) P('box', i % 2 ? pink : silk, [-W / 2 + 0.5 + ((W - 1) * i) / n, G + 0.8, -D / 2 + 0.34], [0.44, 0.42, 0.12]);
  };

  // a coffee table: teak, a marble top, brass legs, fruit on a brass plate
  const table = (f) => {
    const [x0, x1, z0, z1] = f.box;
    const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
    box(teak, f.box, f.y1 - 0.05, f.y1);
    box(marble, [x0 + 0.12, x1 - 0.12, z0 + 0.12, z1 - 0.12], f.y1, f.y1 + 0.006);
    box(teak, [x0 + 0.1, x1 - 0.1, z0 + 0.1, z1 - 0.1], G + 0.1, G + 0.13);
    for (const [px, pz] of [
      [x0 + 0.08, z0 + 0.08],
      [x1 - 0.08, z0 + 0.08],
      [x0 + 0.08, z1 - 0.08],
      [x1 - 0.08, z1 - 0.08],
    ])
      kit.add('cyl', brass, { p: [px, (G + f.y1 - 0.05) / 2, pz], s: [0.06, f.y1 - 0.05 - G, 0.06] });
    kit.add('cyl', brass, { p: [x, f.y1 + 0.02, z], s: [0.6, 0.02, 0.6] });
    heap('big', x, f.y1 + 0.1, z, 0.2, [0xff9a1a, 0xc41e2a, 0xf2d23a, 0x7fbf3a], 2);
  };

  // the television on its wall of teak and gilt, over a low cabinet
  const tv = (f) => {
    const [x0, x1, z0, z1] = f.box;
    const wall = x0;
    box(teak, [wall, wall + 0.04, -44.1, -37.9], G, G + 3.7);
    for (let z = -43.9; z < -37.9; z += 1.24) box(gilt, [wall + 0.04, wall + 0.06, z, z + 0.04], G, G + 3.7);
    box(teak, f.box, G, f.y1 - 0.03);
    box(gilt, f.box, f.y1 - 0.03, f.y1);
    for (let i = 0; i < 3; i++) box(brass, [x1, x1 + 0.02, z0 + 0.5 + i * 1.5, z0 + 0.8 + i * 1.5], G + 0.3, G + 0.34);
    box(dark, [wall + 0.07, wall + 0.13, -42.85, -39.15], G + 1.02, G + 3.08);
    const screen = kit.mat('tvScreen', new THREE.MeshBasicMaterial({ map: kit.keep(screenTexture()), toneMapped: false }));
    kit.addGeo(new THREE.PlaneGeometry(3.56, 1.96), screen, { p: [wall + 0.135, G + 2.05, (z0 + z1) / 2], r: [0, Math.PI / 2, 0] });
    // (a pair of speakers, and a brass Nataraja’s silhouette would be too much: a vase of lilies)
    for (const z of [z0 - 0.5, z1 + 0.5]) {
      box(dark, [x0 + 0.05, x0 + 0.35, z - 0.15, z + 0.15], G, G + 1.1);
      kit.add('cyl', brass, { p: [x0 + 0.2, G + 1.22, z], s: [0.18, 0.24, 0.18] });
    }
  };

  // the jhula: a teak plank on four brass chains from the ceiling, a silk
  // mattress and bolsters on it, swinging (its own group, so it can)
  const swings = [];
  const jhula = (f) => {
    const fr = facing(f.box, f.face);
    const { wide: W, deep: D } = fr;
    const g = new THREE.Group();
    g.position.set(fr.cx, C, fr.cz);
    g.rotation.order = 'YXZ';
    g.rotation.y = fr.yaw;
    const sub = createKit();
    kit.keep({ dispose: () => sub.dispose() });
    const drop = C - (G + 0.55);
    sub.add('box', teak, { p: [0, -drop, 0], s: [W - 0.2, 0.09, D - 0.3] });
    for (const s of [-1, 1]) sub.add('box', brass, { p: [0, -drop + 0.05, s * (D / 2 - 0.15)], s: [W - 0.2, 0.025, 0.03] });
    sub.add('box', silk, { p: [0, -drop + 0.09, 0], s: [W - 0.6, 0.08, D - 0.45] });
    for (const s of [-1, 1]) sub.add('cyl', pink, { p: [s * (W / 2 - 0.4), -drop + 0.22, 0], r: [Math.PI / 2, 0, 0], s: [0.26, D - 0.5, 0.26] });
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const [cx, cz] = [sx * (W / 2 - 0.2), sz * (D / 2 - 0.22)];
        if (tier > 1) for (let y = -drop + 0.1; y < -0.05; y += 0.12) sub.add('ring', brass, { p: [cx, y, cz], r: [0, (y * 8) % 2 > 1 ? Math.PI / 2 : 0, 0], s: [0.09, 0.14, 0.12] });
        else rod(brass, V(cx, -drop, cz), V(cx, 0, cz), 0.015, sub);
        kit.add('ring', brass, { p: [fr.cx + Math.cos(fr.yaw) * cx + Math.sin(fr.yaw) * cz, C - 0.06, fr.cz - Math.sin(fr.yaw) * cx + Math.cos(fr.yaw) * cz], s: 0.14 });
      }
    sub.build(g);
    scene.add(g);
    swings.push(g);
  };

  // the puja corner: a teak mandir with a gilt back, a kalash with mango leaves
  // and a coconut, little lamps lit, a bell, marigolds and jasmine across it
  const puja = (f) => {
    const fr = facing(f.box, f.face);
    const P = piece(fr);
    const { wide: W, deep: D } = fr;
    P('box', teak, [0, G + 0.45, 0], [W, 0.9, D]);
    P('box', gilt, [0, G + 0.915, 0], [W + 0.04, 0.03, D + 0.04]);
    for (let i = -1; i <= 1; i++) P('box', brass, [(i * W) / 3, G + 0.62, D / 2 + 0.01], [0.2, 0.03, 0.02]);
    P('box', teak, [0, G + 1.62, -D / 2 + 0.03], [W, 1.44, 0.06]);
    P('box', gilt, [0, G + 1.6, -D / 2 + 0.07], [W - 0.3, 1.2, 0.02]);
    for (const s of [-1, 1]) {
      P('cyl', teak, [s * (W / 2 - 0.12), G + 1.62, D / 2 - 0.12], [0.13, 1.4, 0.13]);
      P('box', gilt, [s * (W / 2 - 0.12), G + 2.28, D / 2 - 0.12], [0.2, 0.08, 0.2]);
      P('box', teak, [s * (W / 2 - 0.03), G + 1.62, -0.1], [0.04, 1.4, D - 0.25]);
    }
    for (const [y, sw, sd, m] of [
      [2.38, W + 0.12, D + 0.1, teak],
      [2.48, W - 0.15, D - 0.1, gilt],
      [2.58, W - 0.6, D - 0.3, teak],
    ])
      P('box', m, [0, G + y, 0], [sw, 0.1, sd]);
    P('half', gilt, [0, G + 2.63, 0], [0.7, 0.55, 0.5]);
    P('sphere', brass, [0, G + 2.98, 0], [0.13, 0.13, 0.13]);
    P('cone', brass, [0, G + 3.12, 0], [0.08, 0.22, 0.08]);
    P('sphere', brass, [0, G + 1.1, -0.08], [0.32, 0.3, 0.32]);
    P('cyl', brass, [0, G + 1.27, -0.08], [0.14, 0.08, 0.14]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      kit.add('cone', mango, { p: fr.p(Math.cos(a) * 0.1, G + 1.36, -0.08 + Math.sin(a) * 0.1), r: [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9], s: [0.07, 0.24, 0.02] });
    }
    P('sphere', teak, [0, G + 1.42, -0.08], [0.17, 0.2, 0.17]);
    for (const s of [-1, 1]) {
      const [x, , z] = fr.p(s * 0.62, 0, -0.05);
      lamp(kit, x, z, 0.3, G + 0.93);
    }
    for (let i = 0; i < 5; i++) {
      const a = -0.6 + i * 0.3;
      P('cyl', copper, [a, G + 0.95, D / 2 - 0.14], [0.09, 0.035, 0.09]);
      P('cone', flame, [a, G + 1.0, D / 2 - 0.14], [0.03, 0.07, 0.03]);
    }
    P('cone', brass, [W / 2 - 0.4, G + 2.0, D / 2 - 0.22], [0.12, 0.16, 0.12]);
    rod(brass, V(...fr.p(W / 2 - 0.4, G + 2.08, D / 2 - 0.22)), V(...fr.p(W / 2 - 0.4, G + 2.33, D / 2 - 0.22)), 0.01);
    const top = (s) => V(...fr.p(s * (W / 2 - 0.12), G + 2.25, D / 2 - 0.05));
    swag(top(-1), top(1), 0.4);
    swag(top(-1).add(V(0, -0.05, 0)), top(1).add(V(0, -0.05, 0)), 0.55, JASMINE, 'small', 0.06);
    for (const s of [-1, 1]) swag(top(s), top(s).add(V(0, -1.2, 0)), 0.02);
    for (let i = 0; i < 14; i++) put('small', V(...fr.p(-0.9 + i * 0.14, G + 0.95, D / 2 - 0.3 - (i % 2) * 0.06)), [0xff8a00, 0xd81e3a, 0xf6f0e4][i % 3]);
    kit.addGeo(floorPlane(1.2, 1.2, 1.2), kolam, { p: fr.p(0, G + 0.013, D / 2 + 0.75) });
  };

  // the dining table, laid for twelve on banana leaves: rice, the curries in
  // a row along each leaf’s top, a vada, a papad, a laddoo, a steel tumbler
  const leafGeo = kit.keep(leafShape());
  const dining = (f) => {
    const [x0, x1, z0, z1] = f.box;
    const zc = (z0 + z1) / 2;
    const [tx0, tx1, tz0, tz1] = [x0 + 0.6, x1 - 0.6, zc - 0.55, zc + 0.55];
    box(teak, [tx0, tx1, tz0, tz1], G + 0.72, G + 0.78);
    box(gilt, [tx0, tx1, tz0 - 0.01, tz0 + 0.01], G + 0.72, G + 0.76);
    box(gilt, [tx0, tx1, tz1 - 0.01, tz1 + 0.01], G + 0.72, G + 0.76);
    box(silk, [tx0 + 0.2, tx1 - 0.2, zc - 0.14, zc + 0.14], G + 0.78, G + 0.785);
    for (let x = tx0 + 0.25; x < tx1; x += (tx1 - tx0 - 0.5) / 3)
      for (const z of [tz0 + 0.2, tz1 - 0.2]) kit.add('cyl', teak, { p: [x, G + 0.36, z], s: [0.1, 0.72, 0.1] });
    for (const x of [tx0 + 2.6, tx1 - 2.6]) lamp(kit, x, zc, 0.24, G + 0.785);
    for (let i = 0; i < 6; i++) {
      const x = tx0 + 0.7 + i * 1.2;
      for (const side of [-1, 1]) {
        const lz = zc + side * 0.3; // (the leaf’s middle; its tip to the diner’s left)
        kit.addGeo(leafGeo, leafMat, { p: [x, G + 0.79, lz], r: [0, side > 0 ? 0 : Math.PI, 0], s: [0.66, 1, 0.36] });
        kit.add('half', white, { p: [x + side * 0.05, G + 0.79, lz + side * 0.03], s: [0.16, 0.12, 0.14] });
        for (let k = 0; k < 7; k++) put('small', V(x - side * (0.24 - k * 0.07), G + 0.805, lz - side * 0.11), [0xe8b23a, 0xc2561c, 0x5a9a2a, 0xd81e1e, 0xf0dcb0, 0x8a4a1a, 0xf6efe0][k]);
        put('small', V(x - side * 0.2, G + 0.81, lz + side * 0.06), 0xf59a1e);
        kit.add('ring', copper, { p: [x + side * 0.2, G + 0.8, lz + side * 0.05], r: [Math.PI / 2, 0, 0], s: [0.09, 0.09, 0.2] });
        kit.add('cyl', white, { p: [x - side * 0.08, G + 0.795, lz + side * 0.09], s: [0.16, 0.006, 0.16] });
        kit.add('cyl', steel, { p: [x + side * 0.3, G + 0.84, lz - side * 0.12], s: [0.07, 0.11, 0.07] });
        // (and the chair: teak, a maroon seat, a carved back with a gilt crest)
        const cz = side > 0 ? z1 - 0.25 : z0 + 0.25;
        box(maroon, [x - 0.24, x + 0.24, cz - 0.23, cz + 0.23], G + 0.42, G + 0.48);
        for (const [dx, dz] of [
          [-0.2, -0.19],
          [0.2, -0.19],
          [-0.2, 0.19],
          [0.2, 0.19],
        ])
          kit.add('box', teak, { p: [x + dx, G + 0.21, cz + dz], s: [0.05, 0.42, 0.05] });
        box(teak, [x - 0.24, x + 0.24, cz + side * 0.21 - 0.025, cz + side * 0.21 + 0.025], G + 0.48, G + 1.12);
        if (!low) kit.add('half', gilt, { p: [x, G + 1.12, cz + side * 0.21], s: [0.24, 0.16, 0.05] });
      }
    }
    for (const [x, s] of [
      [x0 + 0.25, -1],
      [x1 - 0.25, 1],
    ]) {
      box(maroon, [x - 0.23, x + 0.23, zc - 0.24, zc + 0.24], G + 0.42, G + 0.48);
      box(teak, [x + s * 0.21 - 0.025, x + s * 0.21 + 0.025, zc - 0.24, zc + 0.24], G + 0.48, G + 1.2);
      for (const dz of [-0.19, 0.19]) for (const dx of [-0.19, 0.19]) kit.add('box', teak, { p: [x + dx, G + 0.21, zc + dz], s: [0.05, 0.42, 0.05] });
    }
    // three brass pendants over it
    for (let k = 0; k < 3; k++) {
      const x = tx0 + 1.4 + k * ((tx1 - tx0 - 2.8) / 2);
      rod(brass, V(x, C - 0.25, zc), V(x, 3.75, zc), 0.012);
      kit.add('half', brass, { p: [x, 3.45, zc], s: [0.55, 0.5, 0.55] });
      put('bulbs', V(x, 3.47, zc), 0xffd9a0);
    }
  };

  // a sideboard: drawers with brass pulls, a marble top, an urli of flowers on it
  const sideboard = (f) => {
    const fr = facing(f.box, f.face);
    const P = piece(fr);
    const { wide: W, deep: D } = fr;
    P('box', teak, [0, G + 0.45, 0], [W, 0.9, D]);
    P('box', marble, [0, G + 0.92, 0], [W + 0.04, 0.04, D + 0.04]);
    for (let i = 0; i < 4; i++) {
      const a = -W / 2 + W / 8 + (i * W) / 4;
      P('box', dark, [a, G + 0.45, D / 2 + 0.005], [W / 4 - 0.12, 0.7, 0.01]);
      P('sphere', brass, [a, G + 0.62, D / 2 + 0.03], [0.05, 0.05, 0.05]);
    }
    P('half', brass, [0, G + 1.18, 0], [0.8, 0.45, 0.8], [Math.PI, 0, 0]);
    const [x, , z] = fr.p(0, 0, 0);
    heap('big', x, G + 1.2, z, 0.28, [0xff8a00, 0xffc21a, 0xd81e3a, 0xf6f0e4], 3);
    for (const s of [-1, 1]) {
      P('sphere', brass, [s * 1.6, G + 1.12, 0], [0.32, 0.36, 0.32]);
      P('cyl', brass, [s * 1.6, G + 1.36, 0], [0.12, 0.14, 0.12]);
    }
  };

  // the sweets: a table in silk, brass stands of laddoos and jalebis, katli in silver leaf
  const sweets = (f) => {
    const fr = facing(f.box, f.face);
    const P = piece(fr);
    const { wide: W, deep: D } = fr;
    P('box', maroon, [0, G + 0.42, 0], [W, 0.84, D]);
    P('box', silk, [0, G + 0.86, 0], [W + 0.04, 0.04, D + 0.04]);
    P('box', gilt, [0, G + 0.8, D / 2 + 0.025], [W, 0.06, 0.02]);
    for (const [a, hexes] of [
      [-0.62, [0xf59a1e, 0xf08a10]],
      [0.62, [0xff8c1a, 0xffa53a, 0xe8781a]],
    ]) {
      P('cyl', brass, [a, G + 0.9, 0], [0.5, 0.02, 0.5]);
      P('cyl', brass, [a, G + 1.06, 0], [0.04, 0.3, 0.04]);
      P('cyl', brass, [a, G + 1.21, 0], [0.32, 0.02, 0.32]);
      const [x, , z] = fr.p(a, 0, 0);
      heap('small', x, G + 0.95, z, 0.2, hexes, 3);
      heap('small', x, G + 1.25, z, 0.1, hexes, 3);
    }
    P('cyl', brass, [0, G + 0.9, 0.05], [0.52, 0.03, 0.52]);
    for (let i = 0; i < 12; i++) P('box', i % 3 ? steel : silk, [-0.15 + (i % 4) * 0.1, G + 0.93, -0.08 + Math.floor(i / 4) * 0.1], [0.07, 0.018, 0.07], [0, Math.PI / 4, 0]);
  };

  // the kitchen: cabinets, a granite top, a tiled splash, and on it what a
  // wedding’s kitchen has on: the biryani in a copper handi, the sambar, a
  // pressure cooker, a mixie, the tiffin carrier, the spice box
  const counter = (f) => {
    const fr = facing(f.box, f.face);
    const P = piece(fr);
    const { wide: W, deep: D } = fr;
    P('box', white, [0, G + 0.44, 0], [W, 0.8, D]);
    P('box', teak, [0, G + 0.05, 0.02], [W, 0.1, D - 0.04]);
    for (let a = -W / 2 + 0.6; a < W / 2 - 0.1; a += 0.6) P('box', teak, [a, G + 0.46, D / 2 + 0.005], [0.02, 0.66, 0.01]);
    P('box', granite, [0, G + 0.87, 0.02], [W, 0.05, D + 0.04]);
    P('box', stone, [0, G + 1.25, -D / 2 + 0.01], [W, 0.7, 0.02]);
    return { fr, P, W, D };
  };
  const kitchen = (f) => {
    const { fr, P, W } = counter(f);
    const top = G + 0.9;
    if (fr.wide > 5) {
      // the stove, the biryani on it, the cooker beside it, the sink under the window, the mixie
      P('box', dark, [-3.6, top + 0.02, 0], [0.86, 0.04, 0.5]);
      for (const [a, f2] of [
        [-3.82, -0.12],
        [-3.38, -0.12],
        [-3.82, 0.12],
        [-3.38, 0.12],
      ]) {
        P('ring', brass, [a, top + 0.045, f2], [0.16, 0.16, 0.16], [Math.PI / 2, 0, 0]);
        if (f2 > 0) P('cone', kit.glow('gasFlame', 0x3a7aff, 2.5), [a, top + 0.07, f2], [0.13, 0.04, 0.13]);
      }
      P('sphere', copper, [-3.6, top + 0.27, 0.05], [0.6, 0.46, 0.6]);
      P('half', copper, [-3.6, top + 0.44, 0.05], [0.5, 0.14, 0.5]);
      P('sphere', brass, [-3.6, top + 0.53, 0.05], [0.06, 0.06, 0.06]);
      P('cyl', steel, [-2.7, top + 0.15, 0], [0.26, 0.3, 0.26]);
      P('box', dark, [-2.7, top + 0.32, 0.18], [0.04, 0.04, 0.3]);
      P('box', steel, [1.5, top + 0.005, 0.02], [0.9, 0.01, 0.5]);
      P('box', dark, [1.5, top + 0.011, 0.02], [0.78, 0.005, 0.4]);
      rod(steel, V(...fr.p(1.5, top, -0.2)), V(...fr.p(1.5, top + 0.35, -0.2)), 0.018);
      rod(steel, V(...fr.p(1.5, top + 0.35, -0.2)), V(...fr.p(1.5, top + 0.33, 0.0)), 0.014);
      P('box', white, [4.4, top + 0.12, 0], [0.24, 0.24, 0.3]);
      P('cyl', steel, [4.4, top + 0.33, 0], [0.16, 0.2, 0.16]);
      P('cyl', steel, [5.5, top + 0.06, 0], [0.32, 0.12, 0.32]);
      for (let k = 0; k < 3; k++) P('cyl', steel, [-5.4, top + 0.07 + k * 0.13, 0], [0.18, 0.12, 0.18]);
      rod(steel, V(...fr.p(-5.49, top, 0)), V(...fr.p(-5.49, top + 0.5, 0)), 0.008);
      rod(steel, V(...fr.p(-5.31, top, 0)), V(...fr.p(-5.31, top + 0.5, 0)), 0.008);
      // (the wall cupboards, between the windows)
      for (const [a0, a1] of [
        [-W / 2 + 0.1, -3.7],
        [-1.4, 0.5],
        [2.5, 4.5],
      ]) {
        P('box', white, [(a0 + a1) / 2, G + 2.25, -fr.deep / 2 + 0.18], [a1 - a0, 0.9, 0.35]);
        P('box', teak, [(a0 + a1) / 2, G + 1.79, -fr.deep / 2 + 0.18], [a1 - a0, 0.03, 0.36]);
      }
    } else {
      // the spice box, its seven cups, the rice tins, coconuts
      P('cyl', steel, [-1.2, top + 0.05, 0], [0.36, 0.1, 0.36]);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        put('small', V(...fr.p(-1.2 + Math.cos(a) * 0.11, top + 0.1, Math.sin(a) * 0.11)), [0xd8a020, 0xb02a10, 0x3a2a1a, 0xe8d8a0, 0x6a8a2a, 0xc86a1a, 0xf2e8c8][i]);
      }
      for (let i = 0; i < 3; i++) P('cyl', steel, [0.2 + i * 0.32, top + 0.16 - i * 0.03, 0], [0.26, 0.32 - i * 0.06, 0.26]);
      for (let i = 0; i < 3; i++) P('sphere', teak, [1.4 + i * 0.2, top + 0.08, (i % 2) * 0.12], [0.16, 0.15, 0.16]);
    }
  };
  const island = (f) => {
    const { fr, P } = counter({ ...f, face: '+z' });
    const top = G + 0.9;
    P('cyl', steel, [-1.6, top + 0.25, 0], [0.6, 0.5, 0.6]);
    P('cyl', steel, [-0.6, top + 0.2, 0], [0.7, 0.4, 0.7]);
    P('half', white, [-0.6, top + 0.38, 0], [0.62, 0.2, 0.62]);
    for (let i = 0; i < 6; i++) kit.addGeo(leafGeo, leafMat, { p: fr.p(0.6, top + 0.01 + i * 0.012, 0), r: [0, i * 0.1, 0], s: [0.7, 1, 0.4] });
    P('half', teak, [1.6, top + 0.12, 0], [0.5, 0.28, 0.5], [Math.PI, 0, 0]);
    const [x, , z] = fr.p(1.6, 0, 0);
    heap('big', x, top + 0.16, z, 0.16, [0xff9a1a, 0xc41e2a, 0xf2d23a, 0x7fbf3a], 2);
  };
  const fridge = (f) => {
    const fr = facing(f.box, f.face);
    const P = piece(fr);
    const { wide: W, deep: D } = fr;
    P('box', steel, [0, G + 0.95, 0], [W, 1.9, D]);
    P('box', dark, [0, G + 1.3, D / 2 + 0.004], [W, 0.015, 0.01]);
    for (const [y, h] of [
      [G + 1.6, 0.5],
      [G + 0.75, 0.8],
    ])
      P('box', steel, [W / 2 - 0.12, y, D / 2 + 0.04], [0.03, h, 0.03]);
    for (const [a, y, m] of [
      [-0.2, G + 1.55, pink],
      [0.05, G + 1.7, silk],
      [-0.3, G + 1.0, velvet],
    ])
      P('box', m, [a, y, D / 2 + 0.006], [0.08, 0.06, 0.01]);
  };

  for (const f of FURNITURE) {
    if (f.kind === 'urli') urli(f.round);
    else if (f.kind === 'lamp') lamp(kit, f.round[0], f.round[1], 0.95, G);
    else if (f.kind === 'leaf') doorLeaf(f);
    else if (f.kind === 'tv') tv(f);
    else if (f.kind === 'sofa') sofa(f);
    else if (f.kind === 'table') table(f);
    else if (f.kind === 'jhula') jhula(f);
    else if (f.kind === 'puja') puja(f);
    else if (f.kind === 'dining') dining(f);
    else if (f.kind === 'sideboard') sideboard(f);
    else if (f.kind === 'sweets') sweets(f);
    else if (f.kind === 'counter') kitchen(f);
    else if (f.kind === 'island') island(f);
    else if (f.kind === 'fridge') fridge(f);
  }

  // the doorways inside: teak frames, a toranam over each, marigolds down their sides
  const F = HOUSE.front - HOUSE.t;
  for (const s of [-1, 1]) {
    for (const x of [s * 6.83, s * 7.17]) {
      const out = x > s * 7 ? 1 : -1; // (which face of the wall)
      const fx = x + s * out * 0.02;
      for (const z of [-38.1, -33.9]) box(teak, [fx - 0.04, fx + 0.04, z - 0.1, z + 0.1], G, 4.5);
      box(teak, [fx - 0.04, fx + 0.04, -38.2, -33.8], 4.4, 4.62);
      toran(kit, -38, -34, 4.58, x + s * out * 0.1, true);
      if (!low) for (const z of [-37.9, -34.1]) swag(V(x + s * out * 0.12, 4.4, z), V(x + s * out * 0.12, 2.6, z), 0.02);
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
  const frame = (x, y, z, yaw, w, h, i) => {
    const [nx, nz] = [Math.sin(yaw), Math.cos(yaw)];
    kit.add('box', gilt, { p: [x + nx * 0.025, y, z + nz * 0.025], r: [0, yaw, 0], s: [w + 0.16, h + 0.16, 0.05] });
    kit.addGeo(cellOf(new THREE.PlaneGeometry(w, h), photoCell(i % 8)), photos, { p: [x + nx * 0.053, y, z + nz * 0.053], r: [0, yaw, 0] });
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
    [-18, G + 2.3, -47.7, 0, 1.3, 0.9],
    [-14, G + 2.3, -47.7, 0, 1.3, 0.9],
    [-18, G + 2.3, -34.3, Math.PI, 1.2, 0.8],
    [-14, G + 2.3, -34.3, Math.PI, 1.2, 0.8],
    [-7.15, G + 2.4, -44.5, -E, 1.0, 1.3],
    [-7.15, G + 2.4, -41.4, -E, 1.4, 1.0],
    [18.7, G + 2.3, -40.85, 0, 2.2, 1.2],
    [21.7, G + 2.3, -39.6, -E, 0.8, 1.1],
    [14, G + 2.3, -34.3, Math.PI, 1.2, 0.8],
    [18, G + 2.3, -34.3, Math.PI, 1.2, 0.8],
  ];
  frames.slice(0, low ? 9 : frames.length).forEach(([x, y, z, yaw, w, h], i) => frame(x, y, z, yaw, w, h, i));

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
    [0xffcf8a, 45, 16, 0, 7.2, -38],
    [0xffc890, 26, 11, -15, 4.4, -41],
    [0xffcf90, 26, 11, 14.5, 4.2, -38],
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
