// The archive’s own scene (Résumé’s inside, home/resume.js): what is built
// in code there and what moves. Built: the galleries’ walnut faces, their
// brass fascias with a line of light under them, the balustrades, the two
// stairs with their runners, the floors (parquet on the ground and the
// galleries, a runner down the nave, planks in the wings, the vault’s
// rings), the ceiling’s beams, the plinths of the special collections (a
// keepsake a world, the repository’s own models) and the print room’s
// drying line. Moving, stepped with who walks: the two ladders, which roll
// along their book walls to keep level with you and wander when you are
// away; the carts going up and down the stacks’ avenue, which stop for you;
// the chandeliers, swaying; the books, a flock of them turning high in the
// nave that dips to you as you pass under, the ones on the tables, which
// rise and open as you come up, and a few on the shelves of each book wall,
// which ease out and shiver as you pass; the stars round the globe; the pages
// going round the print room’s line; the vault’s light; the floating candles over the nave (Hogwarts’
// own); the case in the vault, cut where its model’s solid glass begins, under real glass that lifts once
// the four seals are in. Lit by the room’s
// own lights; what glows is unlit and past white, for the bloom.
//
// The things to do (the archivist’s way, the seals) are resumeWay.js’s, stepped and asked from here.
//
//   createScene({ tier, plan, things, inRoom, keep, load, url, shows, doing }) → { ready, update(dt, me), offers(spot), use(spot, me), flags(), dispose() }   (homeDress.js’s)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { resume as RESUME } from '../../../../data/resume';
import { ARCHIVE, RELIQUARY, archiveOf } from './resume';
import { createWay } from './resumeWay';
import { cutAt } from './cuts';

const { DECK, UP } = ARCHIVE;
const RAIL_H = 1.05;
const WARM = new THREE.Color(1.0, 0.72, 0.36);
// the special collections: a keepsake a world, each a model the repository has (its URL; a world’s code is never
// imported), stood `h` metres tall on a plinth along the galleries; `lo`: it has a lighter cut, which mid and low
// take (./cuts.js)
const KEEPSAKES = Object.freeze([
  { url: '/models/hogwarts/hall/sorting-hat.glb', h: 0.7, lo: true },
  { url: '/models/cybertron/matrix.glb', h: 0.6, lo: true },
  { url: '/models/wardrobe/portalgun.glb', h: 0.45 },
  { url: '/models/hogwarts/hall/hourglass.glb', h: 0.9, lo: true },
  { url: '/models/universe/props/doubloon.glb', h: 0.5 },
  { url: '/models/hogwarts/props/owl.glb', h: 0.7, lo: true },
]);

// a box in metres, its UVs in metres too (so a texture repeats by size, not by face)
function box(x0, x1, y0, y1, z0, z1) {
  const [w, h, d] = [x1 - x0, y1 - y0, z1 - z0];
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const by = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) uv.setXY(f * 4 + i, uv.getX(f * 4 + i) * by[f][0], uv.getY(f * 4 + i) * by[f][1]);
  return g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
}
// a flat floor piece, facing up, its UVs in metres
function slab(x0, x1, z0, z1, y, { stretch = false } = {}) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  if (!stretch) {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0), uv.getY(i) * (z1 - z0));
  }
  return g;
}

// a wall’s lining: one face, turned into the room (sign 1: toward +z along x, or toward +x along z), so the camera
// behind it, backed to the wall, sees through it as it does the station’s own wall units
function face(alongX, fixed, lo, hi, y0, y1, sign) {
  const g = new THREE.PlaneGeometry(hi - lo, y1 - y0);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (hi - lo), uv.getY(i) * (y1 - y0));
  if (alongX) return g.rotateY(sign > 0 ? 0 : Math.PI).translate((lo + hi) / 2, (y0 + y1) / 2, fixed);
  return g.rotateY(sign > 0 ? Math.PI / 2 : -Math.PI / 2).translate(fixed, (y0 + y1) / 2, (lo + hi) / 2);
}

// ── the textures, painted once: a metre a repeat ──
function paint(size, draw) {
  const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const ctx = c?.getContext?.('2d');
  if (!ctx) return null;
  c.width = c.height = size;
  draw(ctx, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
const grain = (ctx, x, y, w, h, base, n, along = 'x') => {
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `rgba(${i % 3 ? '20, 8, 2' : '150, 96, 52'}, ${0.05 + ((i * 37) % 10) / 90})`;
    const t = ((i * 61) % 97) / 97;
    if (along === 'x') ctx.fillRect(x, y + t * h, w, 1 + (i % 2));
    else ctx.fillRect(x + t * w, y, 1 + (i % 2), h);
  }
};
// walnut panelling: tall panels a metre wide with a groove between and a brass line at their heads
const panelling = () =>
  paint(256, (ctx, s) => {
    grain(ctx, 0, 0, s, s, '#3a2214', 90, 'y');
    ctx.strokeStyle = 'rgba(12, 5, 2, 0.85)';
    ctx.lineWidth = 5;
    ctx.strokeRect(14, 14, s - 28, s - 28);
    ctx.strokeStyle = 'rgba(120, 78, 44, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, s - 40, s - 40);
    ctx.fillStyle = 'rgba(8, 3, 1, 0.9)';
    ctx.fillRect(0, 0, 3, s);
    ctx.fillRect(s - 3, 0, 3, s);
  });
// parquet: herringbone blocks, three to a metre
const parquet = () =>
  paint(512, (ctx, s) => {
    ctx.fillStyle = '#4a2c17';
    ctx.fillRect(0, 0, s, s);
    const u = s / 8;
    const tones = ['#5b3a20', '#62401f', '#56351c', '#664424', '#5a391e'];
    for (let j = -2; j < 10; j++)
      for (let i = -2; i < 10; i++) {
        const flat = (i + j) % 2 === 0;
        const [x, y, w, h] = flat ? [i * u, j * u, 2 * u, u] : [i * u, j * u, u, 2 * u];
        if ((flat && (i & 1)) || (!flat && (j & 1))) continue;
        grain(ctx, x + 1, y + 1, w - 2, h - 2, tones[(i * 3 + j * 5 + 20) % tones.length], 10, flat ? 'x' : 'y');
      }
  });
// the runner: deep red, a gold border down each long side, a small figure along its middle
const runner = () =>
  paint(256, (ctx, s) => {
    ctx.fillStyle = '#5c1218';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = `rgba(${i % 2 ? '255, 200, 150' : '20, 0, 0'}, 0.05)`;
      ctx.fillRect((i * 53) % s, (i * 97) % s, 2, 2);
    }
    ctx.fillStyle = '#b08a3c';
    for (const x of [14, s - 22]) ctx.fillRect(x, 0, 8, s);
    ctx.fillStyle = '#7d2a22';
    for (const x of [28, s - 34]) ctx.fillRect(x, 0, 6, s);
    ctx.strokeStyle = '#b08a3c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(s / 2, 20);
    ctx.lineTo(s / 2 + 34, s / 2);
    ctx.lineTo(s / 2, s - 20);
    ctx.lineTo(s / 2 - 34, s / 2);
    ctx.closePath();
    ctx.stroke();
  });
// the vault’s floor: dark stone, rings of brass, four sockets round it (the sections’ seals’, when they are found)
const rings = () =>
  paint(512, (ctx, s) => {
    ctx.fillStyle = '#17181c';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.015 + ((i * 7) % 5) / 200})`;
      ctx.fillRect((i * 131) % s, (i * 71) % s, 2, 2);
    }
    ctx.strokeStyle = '#b08a3c';
    for (const [r, w] of [[0.47, 6], [0.4, 2], [0.26, 3], [0.12, 5]]) {
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(s / 2, s / 2, r * s, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(s / 2 + Math.cos(a) * 0.33 * s, s / 2 + Math.sin(a) * 0.33 * s, 0.045 * s, 0, Math.PI * 2);
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    for (let k = 0; k < 24; k++) {
      const a = (k * Math.PI) / 12;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(s / 2 + Math.cos(a) * 0.4 * s, s / 2 + Math.sin(a) * 0.4 * s);
      ctx.lineTo(s / 2 + Math.cos(a) * 0.47 * s, s / 2 + Math.sin(a) * 0.47 * s);
      ctx.stroke();
    }
  });

const ease = (v, to, k) => v + (to - v) * Math.min(1, k);
// books that stir a bookcase: fewer in the stacks, where the cases stand close in rows
const c0 = (room) => (room === 'stacks' ? 6 : 12);
const GLASS_R = 0.53; // the case’s glass, metres from its middle (the model’s own, measured: RELIQUARY says where it begins)
// the floating candles over the reading room’s void (Hogwarts’ own candle, the repository’s)
const CANDLE = Object.freeze({ url: '/models/hogwarts/hall/candle.glb', lo: '/models/hogwarts/hall/candle.lo.glb', h: 0.42, n: { low: 14, mid: 28, high: 40, ultra: 40 } });
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createScene({ tier = 'high', plan, things, inRoom, keep, load, url, shows, doing }) {
  const low = tier === 'low';
  const boxOf = (id) => {
    const r = plan.rooms.find((x) => x.id === id);
    return r && { x0: r.x - r.w / 2, x1: r.x + r.w / 2, z0: r.z - (r.round ? r.w : r.d) / 2, z1: r.z + (r.round ? r.w : r.d) / 2 };
  };
  const at = { hall: boxOf('hall'), stacks: boxOf('stacks'), vault: boxOf('vault'), print: boxOf('print') };
  const H = at.hall;
  const a = archiveOf(at);
  const cross = (H.z0 + H.z1) / 2;
  const top = DECK + UP; // the ceiling
  let gone = false;

  // ── the materials ──
  const tex = (t) => (t ? keep(t) : null);
  const wood = keep(new THREE.MeshStandardMaterial({ map: tex(panelling()), color: '#ffffff', roughness: 0.62, metalness: 0.05 }));
  const brass = keep(new THREE.MeshStandardMaterial({ color: '#b78d45', roughness: 0.34, metalness: 0.9 }));
  const floor = keep(new THREE.MeshStandardMaterial({ map: tex(parquet()), roughness: 0.42, metalness: 0.04, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const carpet = keep(new THREE.MeshStandardMaterial({ map: tex(runner()), roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  const stone = keep(new THREE.MeshStandardMaterial({ map: tex(rings()), roughness: 0.3, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const glow = keep(new THREE.MeshBasicMaterial({ color: WARM.clone().multiplyScalar(1.9), toneMapped: false }));
  if (wood.map) wood.map.repeat.set(1, 0.5);
  if (floor.map) floor.map.repeat.set(0.5, 0.5);
  const mesh = (room, list, material, name) => {
    if (!list.length) return null;
    const g = keep(mergeGeometries(list, false));
    for (const x of list) x.dispose();
    const m = new THREE.Mesh(g, material);
    m.name = name;
    return inRoom(room, m);
  };

  // ── the reading room, built: the galleries’ faces, fascias and balustrades, the stairs, the floors, the beams ──
  const woods = [];
  const brasses = [];
  const floors = [];
  const carpets = [];
  const glows = [];
  const posts = []; // [x, y, z]: a baluster’s foot
  for (const b of a.blocks) {
    woods.push(box(b.x0, b.x1, 0, DECK - 0.01, b.z0, b.z1));
    floors.push(slab(b.x0, b.x1, b.z0, b.z1, DECK + 0.02));
  }
  floors.push(slab(H.x0, H.x1, H.z0, H.z1, 0.02));
  // (which side of a rail is the drop: the side no gallery or landing is on)
  const decks = [...a.blocks, ...a.stairs.map((s) => s.landing)];
  const onDeck = (x, z) => decks.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);
  for (const r of a.rails) {
    const l = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
    const [ux, uz] = [(r.x1 - r.x0) / l, (r.z1 - r.z0) / l];
    let [nx, nz] = [uz, -ux];
    if (onDeck((r.x0 + r.x1) / 2 + nx * 0.3, (r.z0 + r.z1) / 2 + nz * 0.3)) [nx, nz] = [-nx, -nz];
    const strip = (out, t, y0, y1) => {
      const xs = [r.x0 + nx * out, r.x1 + nx * out, r.x0 + nx * (out + t), r.x1 + nx * (out + t)];
      const zs = [r.z0 + nz * out, r.z1 + nz * out, r.z0 + nz * (out + t), r.z1 + nz * (out + t)];
      return box(Math.min(...xs), Math.max(...xs), y0, y1, Math.min(...zs), Math.max(...zs));
    };
    brasses.push(strip(0, 0.08, DECK - 0.34, DECK + 0.05)); // the fascia
    glows.push(strip(0.02, 0.05, DECK - 0.4, DECK - 0.35)); // the line of light under it
    brasses.push(strip(-0.05, 0.1, r.y + RAIL_H - 0.07, r.y + RAIL_H), strip(-0.03, 0.06, r.y + 0.1, r.y + 0.15)); // the handrail and the foot rail
    const n = Math.max(1, Math.round(l / 0.42));
    for (let i = 0; i <= n; i++) posts.push([r.x0 + (ux * l * i) / n, r.y + 0.15, r.z0 + (uz * l * i) / n]);
    for (const [x, z] of [[r.x0, r.z0], [r.x1, r.z1]]) woods.push(box(x - 0.09, x + 0.09, r.y, r.y + RAIL_H + 0.12, z - 0.09, z + 0.09)); // the newels
  }
  for (const s of a.stairs) {
    for (const t of s.treads) {
      woods.push(box(t.x0, t.x1, 0, t.y + 0.02, t.z0, t.z1));
      carpets.push(slab(t.x0, t.x1, t.z0 + 0.3, t.z1 - 0.3, t.y + 0.035, { stretch: true }));
      posts.push([(t.x0 + t.x1) / 2, t.y + 0.02, t.z0 + 0.06]);
    }
    const L = s.landing;
    woods.push(box(L.x0, L.x1, 0, DECK - 0.01, L.z0, L.z1));
    floors.push(slab(L.x0, L.x1, L.z0, L.z1, DECK + 0.02));
    // (its handrail, from over the first tread to over the last, on the open side)
    const [first, last] = [s.treads[0], s.treads.at(-1)];
    const [xa, xb] = [(first.x0 + first.x1) / 2, (last.x0 + last.x1) / 2];
    const [ya, yb] = [first.y + RAIL_H, last.y + RAIL_H];
    const len = Math.hypot(xb - xa, yb - ya);
    const rail = new THREE.BoxGeometry(len + 0.5, 0.07, 0.1);
    rail.rotateZ(Math.atan2(yb - ya, xb - xa)).translate((xa + xb) / 2, (ya + yb) / 2, first.z0 + 0.06);
    brasses.push(rail);
  }
  // the nave’s runner, and one up each side gallery
  const strip = (x0, x1, z0, z1, y) => {
    const g = slab(x0, x1, z0, z1, y, { stretch: true });
    const uv = g.attributes.uv;
    const along = x1 - x0 > z1 - z0;
    for (let i = 0; i < uv.count; i++) {
      const [u, v] = [uv.getX(i), uv.getY(i)];
      if (along) uv.setXY(i, v, (u * (x1 - x0)) / (z1 - z0));
      else uv.setXY(i, u, (v * (z1 - z0)) / (x1 - x0));
    }
    return g;
  };
  carpets.push(strip(-1.5, 1.5, H.z0 + 0.6, H.z1 - 0.6, 0.035));
  for (const s of [-1, 1]) carpets.push(strip(Math.min(s * 14.15, s * 15.55), Math.max(s * 14.15, s * 15.55), H.z0 + 4.4, H.z1 - 4.4, DECK + 0.035));
  // the ceiling’s beams, across the room every four metres, and one down each side
  for (let z = H.z0 + 2; z < H.z1; z += 4) woods.push(box(H.x0 + 0.3, H.x1 - 0.3, top - 0.5, top - 0.05, z - 0.18, z + 0.18));
  for (const x of [-9, 0, 9]) woods.push(box(x - 0.14, x + 0.14, top - 0.42, top - 0.05, H.z0 + 0.3, H.z1 - 0.3));

  // the special collections’ plinths, along the side galleries’ rails
  const plinths = [];
  KEEPSAKES.forEach((k, i) => {
    const s = i % 2 ? 1 : -1;
    const z = H.z0 + 6.2 + Math.floor(i / 2) * 3.6;
    const x = s * 13.55;
    plinths.push({ ...k, x, y: DECK + 1.0, z, yaw: s < 0 ? -Math.PI / 2 : Math.PI / 2 });
    woods.push(box(x - 0.3, x + 0.3, DECK, DECK + 0.94, z - 0.3, z + 0.3));
    brasses.push(box(x - 0.34, x + 0.34, DECK + 0.94, DECK + 1.0, z - 0.34, z + 0.34));
  });

  // the walnut lining of the upper deck’s walls, in front of the station’s own wall units (clear of the wings’ doors)
  const LINE = 1.18; // out from the room’s edge: just past the wall’s ribs
  for (const s of [-1, 1]) {
    const x = s * (H.x1 - LINE);
    woods.push(face(false, x, H.z0 + LINE, cross - 2.7, DECK, top - 0.5, -s), face(false, x, cross + 2.7, H.z1 - LINE, DECK, top - 0.5, -s), face(false, x, cross - 2.7, cross + 2.7, DECK + 4.5, top - 0.5, -s));
    const [lo, hi] = [Math.min(s * 4, x), Math.max(s * 4, x)];
    woods.push(face(true, H.z0 + LINE, lo, hi, DECK, top - 0.5, 1), face(true, H.z1 - LINE, lo, hi, DECK, top - 0.5, -1));
  }
  // (and over the nave’s two doors, from above the galleries’ height up)
  woods.push(face(true, H.z0 + LINE, -4, 4, DECK + 0.6, top - 0.5, 1), face(true, H.z1 - LINE, -4, 4, DECK + 0.6, top - 0.5, -1));
  mesh('hall', woods, wood, 'archive-wood');
  mesh('hall', brasses, brass, 'archive-brass');
  mesh('hall', floors, floor, 'archive-floor');
  mesh('hall', carpets, carpet, 'archive-runner');
  mesh('hall', glows, glow, 'archive-glow');
  {
    const g = keep(new THREE.CylinderGeometry(0.022, 0.022, RAIL_H - 0.2, 6).translate(0, (RAIL_H - 0.2) / 2, 0));
    const m = new THREE.InstancedMesh(g, brass, posts.length);
    const m4 = new THREE.Matrix4();
    posts.forEach(([x, y, z], i) => m.setMatrixAt(i, m4.makeTranslation(x, y, z)));
    m.name = 'archive-balusters';
    m.computeBoundingSphere();
    inRoom('hall', m);
  }

  // ── the wings’ floors and beams ──
  const S = at.stacks;
  const mid = (S.x0 + S.x1) / 2;
  mesh('stacks', [slab(S.x0, S.x1, S.z0, S.z1, DECK + 0.02)], floor, 'archive-stacks-floor');
  mesh('stacks', [strip(mid - 1.4, mid + 1.4, S.z0 + 0.8, S.z1 - 2.6, DECK + 0.035)], carpet, 'archive-stacks-runner');
  mesh('stacks', [0, 1, 2, 3, 4].map((i) => box(S.x0 + 0.3, S.x1 - 0.3, top - 0.45, top - 0.05, S.z0 + 2 + i * 4 - 0.16, S.z0 + 2 + i * 4 + 0.16)), wood, 'archive-stacks-beams');
  // (a wing’s walls lined in walnut the same way, a gap left at each of its doors)
  const lining = (B, gaps) => {
    const out = 0.86;
    const list = [];
    const side = (fixed, a0, a1, alongX) => {
      const cuts = gaps.filter((g) => g.alongX === alongX && Math.abs(g.at - fixed) < 1.5).sort((m, n) => m.c - n.c);
      let from = a0;
      const sign = fixed < (alongX ? (B.z0 + B.z1) / 2 : (B.x0 + B.x1) / 2) ? 1 : -1;
      const run = (lo, hi, y0) => hi - lo > 0.05 && list.push(face(alongX, fixed, lo, hi, y0, top - 0.45, sign));
      for (const g of cuts) {
        run(from, g.c - g.w / 2, DECK);
        run(g.c - g.w / 2, g.c + g.w / 2, DECK + 4.5);
        from = g.c + g.w / 2;
      }
      run(from, a1, DECK);
    };
    side(B.z0 + out, B.x0 + out, B.x1 - out, true);
    side(B.z1 - out, B.x0 + out, B.x1 - out, true);
    side(B.x0 + out, B.z0 + out, B.z1 - out, false);
    side(B.x1 - out, B.z0 + out, B.z1 - out, false);
    return list;
  };
  mesh('stacks', lining(S, [{ alongX: false, at: S.x1, c: cross, w: 5.6 }, { alongX: true, at: S.z0, c: mid, w: 4.6 }]), wood, 'archive-stacks-lining');
  const P = at.print;
  mesh('print', [slab(P.x0, P.x1, P.z0, P.z1, DECK + 0.02)], floor, 'archive-print-floor');
  mesh('print', lining(P, [{ alongX: false, at: P.x0, c: cross, w: 5.6 }]), wood, 'archive-print-lining');
  const V = at.vault;
  const [vx, vz] = [(V.x0 + V.x1) / 2, (V.z0 + V.z1) / 2];
  {
    const r = (V.x1 - V.x0) / 2 - 0.25;
    const g = keep(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2).translate(vx, DECK + 0.02, vz));
    const m = new THREE.Mesh(g, stone);
    m.name = 'archive-vault-floor';
    inRoom('vault', m);
  }

  // ── what moves ──
  // (a soft round dot, for what is drawn as points: the lanterns’ glow, the dust, the stars)
  const dot = tex(
    paint(64, (ctx, s) => {
      const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    }),
  );
  const steps = []; // [(dt, me, t) => void], each asked only while its room is drawn
  const when = (room, fn) => steps.push((dt, me, t) => shows(room) && fn(dt, me, t));
  const models = [];
  const model = (piece) => {
    const p = load(url(`resume/${piece}`)).catch(() => null);
    models.push(p);
    return p;
  };
  const copyOf = (gltf) => {
    const o = gltf.scene.clone(true);
    o.traverse((x) => {
      if (x.geometry) keep(x.geometry);
      if (x.material) keep(x.material);
    });
    return o;
  };

  // the ladders: each on its book wall’s rail, level with you while you walk its wall, wandering while you don’t
  model('ladder').then((gltf) => {
    if (!gltf || gone) return;
    a.ladders.forEach((l, i) => {
      const o = copyOf(gltf);
      o.name = 'archive-ladder';
      const fx = Math.sin(l.yaw);
      o.position.set(l.x + fx * 0.75, 0, (l.z0 + l.z1) / 2);
      o.rotation.y = l.yaw + Math.PI;
      inRoom('hall', o);
      const st = { z: o.position.z, v: 0, to: o.position.z, wait: 2 + i * 3 };
      when('hall', (dt, me, t) => {
        const mine = me && me.room === 'hall' && Math.abs(me.x - l.x) < 7 && Math.abs(me.x) < Math.abs(l.x) && me.z > l.z0 - 3 && me.z < l.z1 + 3;
        if (mine) st.to = clamp(me.z, l.z0, l.z1);
        else if ((st.wait -= dt) < 0) {
          st.wait = 6 + ((i * 7 + Math.floor(t)) % 5);
          st.to = l.z0 + (l.z1 - l.z0) * (0.5 + 0.5 * Math.sin(t * 0.37 + i * 2.1));
        }
        // (a sprung glide: it gathers way, and settles without a jolt)
        const want = clamp((st.to - st.z) * 1.6, -2.2, 2.2);
        st.v = ease(st.v, want, dt * 3);
        st.z = clamp(st.z + st.v * dt, l.z0, l.z1);
        o.position.z = st.z;
        o.rotation.z = -st.v * 0.012 * (fx > 0 ? 1 : -1);
      });
    });
  });

  // the carts: up the avenue and back, turning at its ends, stopping for whoever is in the way
  model('cart').then((gltf) => {
    if (!gltf || gone) return;
    a.carts.forEach((c, i) => {
      const o = copyOf(gltf);
      o.name = 'archive-cart';
      const [[x, z0], [, z1]] = c.loop;
      const st = { z: i ? z1 - 2 : z0 + 2, dir: i ? -1 : 1, v: 0, turn: 0, yaw: i ? Math.PI / 2 : -Math.PI / 2 };
      o.position.set(x, DECK, st.z);
      inRoom('stacks', o);
      when('stacks', (dt, me) => {
        const ahead = me && me.room === 'stacks' ? (me.z - st.z) * st.dir : Infinity;
        const blocked = me && me.room === 'stacks' && Math.abs(me.x - x) < 1.3 && ahead > -0.4 && ahead < 2.4;
        if (st.turn > 0) st.turn -= dt;
        st.v = ease(st.v, blocked || st.turn > 0 ? 0 : 0.95, dt * 2.5);
        st.z += st.v * st.dir * dt;
        if ((st.dir > 0 && st.z >= z1) || (st.dir < 0 && st.z <= z0)) {
          st.z = clamp(st.z, z0, z1);
          st.dir = -st.dir;
          st.turn = 2.4;
          st.v = 0;
        }
        st.yaw = ease(st.yaw, st.dir > 0 ? -Math.PI / 2 : Math.PI / 2, dt * 2.2);
        o.position.z = st.z;
        o.rotation.y = st.yaw;
      });
    });
  });

  const lantern = keep(new THREE.PointsMaterial({ color: WARM.clone().multiplyScalar(2.2), size: 0.42, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, map: dot }));
  // the chandeliers, hung in the nave’s void on their rods, swaying a little
  model('chandelier').then((gltf) => {
    if (!gltf || gone) return;
    a.chandeliers.forEach((c, i) => {
      const o = copyOf(gltf);
      const hang = new THREE.Group();
      hang.name = 'archive-chandelier';
      hang.position.set(c.x, top - 0.05, c.z);
      o.position.y = c.y - top;
      hang.add(o);
      const rod = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.03, 0.03, top - c.y - 3.0, 6).translate(0, -(top - c.y - 3.0) / 2, 0)), brass);
      hang.add(rod);
      // (its lanterns’ light: a ring of small glows where they hang)
      const n = 12;
      const pos = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) pos.set([Math.cos((k / n) * Math.PI * 2) * 1.93, c.y - top + 0.42, Math.sin((k / n) * Math.PI * 2) * 1.93], k * 3);
      const lg = keep(new THREE.BufferGeometry());
      lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      hang.add(new THREE.Points(lg, lantern));
      inRoom('hall', hang);
      when('hall', (dt, me, t) => {
        hang.rotation.x = Math.sin(t * 0.7 + i * 1.9) * 0.012;
        hang.rotation.z = Math.sin(t * 0.53 + i) * 0.015;
      });
    });
  });

  // the special collections, each stood on its plinth at the height it is given
  for (const k of plinths)
    models.push(
      load(k.lo ? cutAt(k.url, tier) : k.url)
        .catch(() => null)
        .then((gltf) => {
          if (!gltf || gone) return;
          const o = copyOf(gltf);
          const b = new THREE.Box3().setFromObject(o);
          const size = b.getSize(new THREE.Vector3());
          const s = k.h / (size.y || 1);
          const holder = new THREE.Group();
          o.position.set(-((b.min.x + b.max.x) / 2) * s, -b.min.y * s, -((b.min.z + b.max.z) / 2) * s);
          o.scale.setScalar(s);
          holder.add(o);
          holder.position.set(k.x, k.y, k.z);
          holder.rotation.y = k.yaw;
          holder.name = 'archive-keepsake';
          inRoom('hall', holder);
        }),
    );

  // ── the books ──
  // one book is two halves about its spine (each a cover and its pages), so it opens, shuts and beats
  const half = keep(mergeGeometries([new THREE.BoxGeometry(0.2, 0.014, 0.3).translate(0.1, -0.007, 0), new THREE.BoxGeometry(0.185, 0.03, 0.27).translate(0.0975, 0.015, 0)], true));
  const leather = keep(new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.05 }));
  const paper = keep(new THREE.MeshStandardMaterial({ color: '#efe6cf', roughness: 0.9, emissive: '#5a4a2c', emissiveIntensity: 0.25 }));
  const FLOCK = low ? 10 : 18;
  const rest = a.tables.flatMap((t, i) => [{ x: t.x - 0.9, z: t.z + 0.1, yaw: 0.4 + i }, { x: t.x + 0.7, z: t.z - 0.15, yaw: -0.7 + i }]);
  const N = FLOCK + rest.length;
  const wings = [0, 1].map((k) => {
    const m = new THREE.InstancedMesh(half, [leather, paper], N);
    m.name = `archive-books-${k}`;
    m.frustumCulled = false;
    return inRoom('hall', m);
  });
  const hues = ['#6b1d1d', '#1f4a36', '#1d2f5c', '#5a3a1a', '#3d1d4f', '#7a5a1e'];
  const col = new THREE.Color();
  for (let i = 0; i < N; i++) for (const w of wings) w.setColorAt(i, col.set(hues[i % hues.length]));
  const lift = rest.map(() => 0);
  const dip = new Array(FLOCK).fill(0);
  const m4 = new THREE.Matrix4();
  const flap = new THREE.Matrix4();
  const flip = new THREE.Matrix4().makeRotationY(Math.PI);
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const setBook = (i, x, y, z, yaw, pitch, open, scale) => {
    // (open: 0 shut, the halves up together; 1 flat)
    const up = (1 - open) * (Math.PI / 2 - 0.06);
    m4.compose(p.set(x, y, z), q.setFromEuler(e.set(pitch, yaw, 0, 'YXZ')), sc.setScalar(scale));
    wings[0].setMatrixAt(i, flap.makeRotationZ(up).premultiply(m4));
    wings[1].setMatrixAt(i, flap.makeRotationZ(up).premultiply(m4.multiply(flip)));
  };
  when('hall', (dt, me, t) => {
    const here = me && me.room === 'hall' ? me : null;
    // the flock: slow rounds of the nave’s void, each at its own height; those you pass under come down to look
    for (let i = 0; i < FLOCK; i++) {
      const u = i / FLOCK;
      const ang = t * (0.1 + 0.05 * ((i * 7) % 5)) * (i % 2 ? 1 : -1) + u * Math.PI * 2;
      const [rx, rz] = [5 + ((i * 3) % 7), 3.5 + ((i * 5) % 5)];
      const x = Math.cos(ang) * rx;
      const z = cross + Math.sin(ang) * rz;
      const near = here ? Math.hypot(here.x - x, here.z - z) : Infinity;
      dip[i] = ease(dip[i], near < 5.5 ? 1 - near / 5.5 : 0, dt * 1.5);
      const y = 6.6 + ((i * 11) % 9) * 0.32 + Math.sin(t * 0.8 + i) * 0.25 - dip[i] * 2.6;
      const beat = 0.5 + 0.42 * Math.sin(t * (4.5 + dip[i] * 5) + i * 1.7);
      const dir = i % 2 ? 1 : -1;
      setBook(i, x, y, z, -ang + (dir > 0 ? 0 : Math.PI), Math.sin(t * 0.9 + i) * 0.15, beat, 1.7);
    }
    // the tables’ books: lying open till you come up, then up off the table, turning, their pages beating
    rest.forEach((r, k) => {
      const near = here ? Math.hypot(here.x - r.x, here.z - r.z) : Infinity;
      lift[k] = ease(lift[k], near < 3 ? 1 : 0, dt * (near < 3 ? 2.2 : 1.2));
      const l = lift[k];
      setBook(FLOCK + k, r.x, 0.86 + l * (0.55 + 0.08 * Math.sin(t * 1.6 + k)), r.z, r.yaw + l * t * 0.6, 0, 1 - l * (0.3 + 0.25 * Math.sin(t * 5 + k)), 1.15);
    });
    for (const w of wings) w.instanceMatrix.needsUpdate = true;
  });

  // the shelves’ own: a few books a bay of every book wall (the ground’s, the galleries’, the stacks’), each on its
  // shelf among the rest, which ease out and shiver as you pass on their deck and settle back after you
  for (const room of ['hall', 'stacks']) {
    const SHELF = { y0: 0.44, rise: 0.545, rows: 5, half: 1.9, post: 0.22, back: 0.08, out: 0.34 };
    const cases = things.props.filter((c) => c.piece === 'resume/bookcase' && c.room === room && (!low || c.y === 0 || room === 'stacks'));
    const per = low ? 6 : c0(room);
    let h = room === 'hall' ? 2166136261 : 374761393;
    const rnd = () => ((h = (Math.imul(h, 1664525) + 1013904223) >>> 0) / 4294967296);
    const list = [];
    for (const c of cases)
      for (let k = 0; k < per; k++) {
        const u = (rnd() < 0.5 ? -1 : 1) * (SHELF.post + rnd() * (SHELF.half - SHELF.post));
        const size = [0.045 + rnd() * 0.035, 0.29 + rnd() * 0.08, 0.2];
        list.push({ c, x: c.x + Math.cos(c.yaw) * u, y: (c.y ?? 0) + SHELF.y0 + SHELF.rise * Math.floor(rnd() * SHELF.rows) + size[1] / 2, z: c.z - Math.sin(c.yaw) * u, size, a: 0 });
      }
    const spines = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, 1, 1)), leather, list.length);
    spines.name = `archive-shelf-books-${room}`;
    spines.frustumCulled = false;
    list.forEach((b, i) => spines.setColorAt(i, col.set(hues[(i * 5) % hues.length]).multiplyScalar(1.25)));
    inRoom(room, spines);
    when(room, (dt, me, t) => {
      const here = me && me.room === room ? me : null;
      list.forEach((b, i) => {
        const near = here && Math.abs((here.y ?? 0) - (b.c.y ?? 0)) < 2 ? Math.hypot(here.x - b.x, here.z - b.z) : Infinity;
        b.a = ease(b.a, near < 3.6 ? 1 - near / 3.6 : 0, dt * (near < 3.6 ? 3 : 1.4));
        const out = SHELF.back - 0.1 + b.a * (SHELF.out + 0.015 * Math.sin(t * 11 + i * 1.3));
        m4.compose(p.set(b.x + Math.sin(b.c.yaw) * out, b.y, b.z + Math.cos(b.c.yaw) * out), q.setFromEuler(e.set(b.a * 0.22, b.c.yaw, b.a * 0.05 * Math.sin(t * 7 + i), 'YXZ')), sc.set(b.size[0], b.size[1], b.size[2]));
        spines.setMatrixAt(i, m4);
      });
      spines.instanceMatrix.needsUpdate = true;
    });
  }

  // the dust in the lamplight: two slow clouds of motes turning against each other in the nave’s void
  if (!low) {
    const cloud = (n, seed) => {
      const pos = new Float32Array(n * 3);
      let h = seed;
      const rnd = () => ((h = (Math.imul(h, 1664525) + 1013904223) >>> 0) / 4294967296);
      for (let i = 0; i < n; i++) pos.set([(rnd() - 0.5) * 24, 1 + rnd() * 9, (rnd() - 0.5) * 17], i * 3);
      const g = keep(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const m = new THREE.Points(g, keep(new THREE.PointsMaterial({ color: WARM.clone().multiplyScalar(1.4), size: 0.045, map: dot, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
      m.position.set(0, 0, cross);
      m.name = 'archive-dust';
      return inRoom('hall', m);
    };
    const [d0, d1] = [cloud(140, 7), cloud(140, 91)];
    when('hall', (dt, me, t) => {
      d0.rotation.y = t * 0.012;
      d1.rotation.y = -t * 0.009;
      d0.position.y = Math.sin(t * 0.11) * 0.3;
    });
  }

  // the stars round the globe: three rings of them, turning faster as you come up to it
  {
    const G = { x: -8.4, z: cross - 0.5, y: 1.95 };
    const ring = (r, n, tilt) => {
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) pos.set([Math.cos((i / n) * Math.PI * 2) * r, 0, Math.sin((i / n) * Math.PI * 2) * r], i * 3);
      const g = keep(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const m = new THREE.Points(g, keep(new THREE.PointsMaterial({ color: new THREE.Color(1.6, 1.5, 1.1), size: 0.07, map: dot, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
      const tip = new THREE.Group();
      tip.rotation.set(tilt, 0, tilt * 0.6);
      tip.position.set(G.x, G.y, G.z);
      tip.add(m);
      tip.name = 'archive-stars';
      inRoom('hall', tip);
      return m;
    };
    const stars = [ring(1.45, 16, 0.5), ring(1.7, 22, -0.8), ring(1.95, 12, 1.2)];
    let spin = 0;
    when('hall', (dt, me) => {
      const near = me && me.room === 'hall' ? Math.hypot(me.x - G.x, me.z - G.z) : Infinity;
      spin += dt * (0.25 + (near < 5 ? (1 - near / 5) * 1.6 : 0));
      stars.forEach((m, i) => (m.rotation.y = spin * (i % 2 ? -1 : 1) * (1 + i * 0.3)));
    });
  }

  // ── the print room: its drying line, a brass rail round the room under the ceiling, the pages going round on it ──
  {
    const y = DECK + 4.1;
    const [x0, x1, z0, z1] = [P.x0 + 2.2, P.x1 - 2.2, P.z0 + 2.2, P.z1 - 2.2];
    const R = 1.4;
    const path = new THREE.CurvePath();
    const v = (x, z) => new THREE.Vector3(x, y, z);
    const corner = (cx, cz, a0) => {
      const c = new THREE.EllipseCurve(0, 0, R, R, a0, a0 + Math.PI / 2, false);
      const pts = c.getPoints(8).map((pt) => v(cx + pt.x, cz + pt.y));
      return new THREE.CatmullRomCurve3(pts);
    };
    path.add(new THREE.LineCurve3(v(x0 + R, z0), v(x1 - R, z0)));
    path.add(corner(x1 - R, z0 + R, -Math.PI / 2));
    path.add(new THREE.LineCurve3(v(x1, z0 + R), v(x1, z1 - R)));
    path.add(corner(x1 - R, z1 - R, 0));
    path.add(new THREE.LineCurve3(v(x1 - R, z1), v(x0 + R, z1)));
    path.add(corner(x0 + R, z1 - R, Math.PI / 2));
    path.add(new THREE.LineCurve3(v(x0, z1 - R), v(x0, z0 + R)));
    path.add(corner(x0 + R, z0 + R, Math.PI));
    const line = new THREE.Mesh(keep(new THREE.TubeGeometry(path, 96, 0.025, 5, true)), brass);
    line.name = 'archive-line';
    inRoom('print', line);
    const hangers = [];
    for (let i = 0; i < 8; i++) {
      const at = path.getPointAt(i / 8);
      hangers.push(new THREE.CylinderGeometry(0.015, 0.015, top - y, 5).translate(at.x, (top + y) / 2, at.z));
    }
    mesh('print', hangers, brass, 'archive-line-hangers');
    const n = low ? 12 : 22;
    const sheet = keep(new THREE.PlaneGeometry(0.42, 0.6).translate(0, -0.33, 0));
    const pages = new THREE.InstancedMesh(sheet, keep(new THREE.MeshStandardMaterial({ color: '#f4efe2', roughness: 0.9, side: THREE.DoubleSide, emissive: '#6b5a3a', emissiveIntensity: 0.35 })), n);
    pages.name = 'archive-pages';
    pages.frustumCulled = false;
    inRoom('print', pages);
    const at = new THREE.Vector3();
    const tan = new THREE.Vector3();
    when('print', (dt, me, t) => {
      for (let i = 0; i < n; i++) {
        const u = (((t * 0.018 + i / n) % 1) + 1) % 1;
        path.getPointAt(u, at);
        path.getTangentAt(u, tan);
        m4.compose(at, q.setFromEuler(e.set(Math.sin(t * 1.3 + i * 2.1) * 0.16, Math.atan2(tan.x, tan.z) + Math.PI / 2, 0, 'YXZ')), sc.setScalar(1));
        pages.setMatrixAt(i, m4);
      }
      pages.instanceMatrix.needsUpdate = true;
    });
  }

  // ── the vault: a shaft of light on the case, and a ring of it turning round the plinth ──
  {
    const cone = new THREE.Mesh(
      keep(new THREE.CylinderGeometry(0.25, 1.5, UP - 0.4, 24, 1, true).translate(0, (UP - 0.4) / 2, 0)),
      keep(new THREE.MeshBasicMaterial({ color: WARM.clone().multiplyScalar(0.5), transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false })),
    );
    cone.position.set(vx, DECK + 0.1, vz);
    cone.name = 'archive-vault-light';
    cone.renderOrder = 3;
    inRoom('vault', cone);
    const halo = new THREE.Mesh(keep(new THREE.TorusGeometry(1.15, 0.02, 6, 48).rotateX(Math.PI / 2)), glow);
    halo.position.set(vx, DECK + 1.25, vz);
    halo.name = 'archive-vault-halo';
    inRoom('vault', halo);
    when('vault', (dt, me, t) => {
      cone.material.opacity = 0.14 + 0.04 * Math.sin(t * 1.1);
      halo.position.y = DECK + 1.25 + Math.sin(t * 0.6) * 0.9;
      halo.rotation.y = t * 0.4;
    });
  }

  const way = things ? createWay({ plan, things, inRoom, keep, doing }) : null;

  // ── the case: the model up to where its own glass begins (that glass is solid), and real glass over the page,
  // which lifts once the four seals are in ──
  {
    const cut = DECK + RELIQUARY.h * RELIQUARY.glass;
    model('reliquary').then((gltf) => {
      if (!gltf || gone) return;
      const o = copyOf(gltf);
      const b = new THREE.Box3().setFromObject(o);
      const k = RELIQUARY.h / (b.max.y - b.min.y || 1);
      o.scale.setScalar(k);
      o.position.set(vx - ((b.min.x + b.max.x) / 2) * k, DECK - b.min.y * k, vz - ((b.min.z + b.max.z) / 2) * k);
      o.traverse((x) => {
        if (!x.isMesh) return;
        x.material = keep(x.material.clone());
        x.material.side = THREE.DoubleSide;
        x.material.onBeforeCompile = (sh) => {
          sh.uniforms.cutY = { value: cut };
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vCutY;').replace('#include <project_vertex>', '#include <project_vertex>\nvCutY = (modelMatrix * vec4(transformed, 1.0)).y;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCutY;\nuniform float cutY;').replace('void main() {', 'void main() {\n  if (vCutY > cutY) discard;');
        };
        x.material.customProgramCacheKey = () => 'archive-reliquary-cut';
      });
      o.name = 'archive-reliquary';
      inRoom('vault', o);
    });
    // its top, the stand and the page on it
    const top = new THREE.Mesh(keep(new THREE.CylinderGeometry(GLASS_R + 0.03, GLASS_R + 0.03, 0.04, 8).rotateY(Math.PI / 8)), brass);
    top.position.set(vx, cut + 0.02, vz);
    top.name = 'archive-case-top';
    inRoom('vault', top);
    const stand = new THREE.Mesh(keep(new THREE.BoxGeometry(0.5, 0.03, 0.4).rotateX(-0.55)), wood);
    stand.position.set(vx, cut + 0.3, vz + 0.02);
    inRoom('vault', stand);
    const sheet = tex(
      paint(256, (ctx, w) => {
        ctx.fillStyle = '#f3ead2';
        ctx.fillRect(0, 0, w, w);
        ctx.fillStyle = '#3a2a16';
        ctx.font = `600 ${Math.round(w * 0.075)}px Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.fillText(RESUME.name, w / 2, w * 0.14);
        ctx.fillStyle = 'rgba(58,42,22,0.55)';
        for (let i = 0; i < 15; i++) ctx.fillRect(w * 0.1, w * (0.23 + i * 0.048), w * (i % 4 === 0 ? 0.4 : 0.8 - (i % 3) * 0.08), w * 0.012);
      }),
    );
    if (sheet) sheet.wrapS = sheet.wrapT = THREE.ClampToEdgeWrapping;
    // (the page lies on the stand, tilted with it toward whoever stands at the case’s south side)
    const page = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.4, 0.52).rotateX(-Math.PI / 2).rotateX(-0.55)), keep(new THREE.MeshStandardMaterial({ map: sheet, roughness: 0.9, emissive: '#ffffff', emissiveMap: sheet, emissiveIntensity: 0.35 })));
    page.position.set(vx, cut + 0.33, vz + 0.02);
    page.name = 'archive-case-page';
    inRoom('vault', page);
    // the glass: eight panes and a roof, brass at its corners, and the whole of it lifted when the seals are in
    const hood = new THREE.Group();
    const tall = RELIQUARY.h - RELIQUARY.h * RELIQUARY.glass - 0.08;
    const glass = keep(new THREE.MeshPhysicalMaterial({ color: '#e8f4ef', roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }));
    const panes = new THREE.Mesh(keep(mergeGeometries([new THREE.CylinderGeometry(GLASS_R, GLASS_R, tall, 8, 1, true).translate(0, tall / 2, 0), new THREE.CylinderGeometry(0.06, GLASS_R, 0.16, 8, 1, true).translate(0, tall + 0.08, 0)]).rotateY(Math.PI / 8)), glass);
    panes.renderOrder = 2;
    const posts = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8; // (at the panes’ corners)
      posts.push(new THREE.CylinderGeometry(0.011, 0.011, tall, 5).translate(Math.sin(a) * GLASS_R, tall / 2, Math.cos(a) * GLASS_R));
    }
    posts.push(new THREE.TorusGeometry(GLASS_R, 0.014, 5, 8).rotateX(Math.PI / 2).rotateY(Math.PI / 8).translate(0, tall, 0));
    hood.add(panes, new THREE.Mesh(keep(mergeGeometries(posts)), brass));
    hood.position.set(vx, cut + 0.04, vz);
    hood.name = 'archive-case-glass';
    inRoom('vault', hood);
    let lift = way?.whole() ? 1 : 0;
    when('vault', (dt) => {
      lift = ease(lift, way?.whole() ? 1 : 0, dt * 0.8);
      hood.position.y = cut + 0.04 + lift * 0.95;
    });
  }

  // ── the floating candles over the reading room’s void, each bobbing on its own, its flame flickering ──
  {
    const n = CANDLE.n[tier] ?? CANDLE.n.high;
    let h = 2654435761;
    const rnd = () => ((h = (Math.imul(h, 1664525) + 1013904223) >>> 0) / 4294967296);
    const list = Array.from({ length: n }, () => ({ x: (rnd() - 0.5) * 22, y: 6.4 + rnd() * 1.8, z: cross + (rnd() - 0.5) * 11, ph: rnd() * 6.28 }));
    models.push(
      load(low ? CANDLE.lo : CANDLE.url)
        .catch(() => null)
        .then((gltf) => {
          if (!gltf || gone) return;
          let src = null;
          gltf.scene.updateMatrixWorld(true);
          gltf.scene.traverse((x) => (src ??= x.isMesh ? x : null));
          if (!src) return;
          const g = keep(src.geometry.clone().applyMatrix4(src.matrixWorld));
          g.computeBoundingBox();
          const b = g.boundingBox;
          const k = CANDLE.h / (b.max.y - b.min.y || 1);
          g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2).scale(k, k, k);
          const wax = new THREE.InstancedMesh(g, src.material, n);
          const flames = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.045, 8, 6).scale(1, 1.9, 1)), glow, n);
          // (and a soft halo round each flame, all of them one draw: what reads as a candle from across the room)
          const halo = keep(new THREE.BufferGeometry());
          halo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
          const halos = new THREE.Points(halo, keep(new THREE.PointsMaterial({ color: WARM.clone().multiplyScalar(1.25), size: 0.3, map: dot, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
          halos.name = 'archive-candle-halos';
          halos.frustumCulled = false;
          inRoom('hall', halos);
          for (const m of [wax, flames]) {
            m.frustumCulled = false;
            inRoom('hall', m);
          }
          wax.name = 'archive-candles';
          flames.name = 'archive-candle-flames';
          const at = new THREE.Matrix4();
          when('hall', (dt, me, t) => {
            list.forEach((c, i) => {
              const y = c.y + Math.sin(t * 0.7 + c.ph) * 0.08;
              wax.setMatrixAt(i, at.makeTranslation(c.x, y, c.z));
              const f = 1 + 0.18 * Math.sin(t * 13 + c.ph * 3) * Math.sin(t * 7.3 + c.ph);
              flames.setMatrixAt(i, at.makeScale(f, f, f).setPosition(c.x, y + CANDLE.h + 0.06, c.z));
              halo.attributes.position.setXYZ(i, c.x, y + CANDLE.h + 0.07, c.z);
            });
            halo.attributes.position.needsUpdate = true;
            wax.instanceMatrix.needsUpdate = true;
            flames.instanceMatrix.needsUpdate = true;
          });
        }),
    );
  }

  let clock = 0;
  return {
    ready: Promise.all(models).then(() => undefined),
    update(dt, me) {
      clock += dt;
      for (const step of steps) step(dt, me, clock);
      way?.update(dt, me, clock);
    },
    offers: (spot) => way?.offers(spot) ?? true,
    flags: () => way?.flags() ?? null,
    use: (spot, me) => way?.use(spot, me),
    dispose() {
      gone = true;
    },
  };
}
