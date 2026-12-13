// The lift the ship rides down into a station and back up (insideScene.js
// makes it with the inside, dockScene.js shows it while the inside is made):
// a square shaft round the pad, its walls a steel frame (ribs to the full
// height, a flange on each, pipes between) with bands of the station's light
// and girders that run up past the ship going down (and down going up), a
// row of lamps counting down on a board before the wall the camera looks at
// (dockStates.js's lamps), and the deck the ship stands on, its markings
// painted (deckMaps).
//
// What stands still in the shaft runs the whole height, so it reads the
// same at any depth: only the girders and the bands, which move, say how
// fast it goes. The deck's markings are one picture, not shapes laid on it,
// so nothing on it is coplanar to flicker, and it is mipmapped and sharp at
// a slant (anisotropy), where the brushed grain it wore read as ripples on
// water. Five draws, whatever it shows: the frame (one geometry, its colours
// in its vertices), the deck, the girders, the bands and the lamps.
//
// SHAFT = { half, tall, band, girder, speed }: metres, metres a second
// deckMaps(look, { tier }) → { map, emissiveMap } | null (no canvas: none): the deck's paint, and its lights
// createDeck(look, { radius, thick, tier }) → a Mesh: the deck, its top at y = 0 (thick 0: the disc alone)
// createLift(look, { pad, tier }) → { lift, liftAt(dt, lamps, dir), dispose() }
//   look: insideScene.js's LOOKS entry; pad: { x, z }; liftAt: the girders and bands moved on by dt, `dir` 1
//   going down, −1 up, the lamps as given ({ of, lit, round })

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { grain } from '../../../lib/three/grain';
import { hasCanvas } from '../../../lib/canvas';
import { detailCanvas } from '../../../lib/three/textures';
import { seeded } from '../../../lib/seeded';

export const SHAFT = Object.freeze({ half: 13, tall: 48, band: 4, girder: 8, speed: 6 });
const UV = 2; // metres a grain tile
const RIBS = 7; // a wall's ribs, the corners' among them
const RIB = { web: 0.35, flange: 1, deep: 0.8, plate: 0.12 }; // metres
const LAMPS = 8;
const BOARD = { y: 6, deep: 1, w: 12.6, h: 1.3 }; // the lamps' board: its height and how far out from the wall
const ANISO = { low: 2, mid: 4, high: 8, ultra: 16 };

const tint = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

// a box from its corners, its UVs in metres over UV, and its colour in its vertices
function piece(x0, x1, y0, y1, z0, z1, colour) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  const uv = g.attributes.uv;
  const span = [[z1 - z0, y1 - y0], [z1 - z0, y1 - y0], [x1 - x0, z1 - z0], [x1 - x0, z1 - z0], [x1 - x0, y1 - y0], [x1 - x0, y1 - y0]];
  for (let f = 0; f < 6; f++)
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, (uv.getX(k) * span[f][0]) / UV, (uv.getY(k) * span[f][1]) / UV);
    }
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return coloured(g, colour);
}
function coloured(g, colour) {
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set([colour.r, colour.g, colour.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

// ── the deck's paint ──

// painted once a look (a home station's glow its own), on a canvas the device's size for it
const painted = new Map(); // key → { map, emissiveMap }
export function deckMaps(look, { tier = 'high' } = {}) {
  if (!hasCanvas()) return null;
  const key = `${look.floor}|${look.glow}|${tier}`;
  if (painted.has(key)) return painted.get(key);
  const D = 1024; // (the design's units; drawn at the device's size, 1,024 at most)
  const { canvas, ctx } = detailCanvas(D, D, { max: D });
  const glowCanvas = detailCanvas(D, D, { max: 512 });
  const g = glowCanvas.ctx;
  const R = D / 2;
  const at = (r, a) => [R + Math.cos(a) * r, R + Math.sin(a) * r];
  const ring = (c, r0, r1, style) => {
    c.beginPath();
    c.arc(R, R, r1, 0, Math.PI * 2);
    c.arc(R, R, r0, 0, Math.PI * 2, true);
    c.fillStyle = style;
    c.fill();
  };
  // the steel, a shade under the floor's, plates and their seams
  const base = tint(look.floor, 0.62);
  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, D, D);
  g.fillStyle = '#000';
  g.fillRect(0, 0, D, D);
  // (wear: scuffs and a ship's skid arcs, faint)
  const rand = seeded(7);
  for (let i = 0; i < 160; i++) {
    const [x, y] = at(rand() * R * 0.84, rand() * Math.PI * 2);
    ctx.fillStyle = `rgba(${rand() < 0.5 ? '0,0,0' : '255,255,255'},${0.02 + rand() * 0.035})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 8 + rand() * 40, 4 + rand() * 14, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const r = R * (0.2 + rand() * 0.55);
    const a = rand() * Math.PI * 2;
    ctx.strokeStyle = `rgba(0,0,0,${0.05 + rand() * 0.05})`;
    ctx.lineWidth = 6 + rand() * 10;
    ctx.beginPath();
    ctx.arc(R, R, r, a, a + 0.4 + rand() * 0.8);
    ctx.stroke();
  }
  // seams: rings and spokes, each a dark line with a light one beside it (a plate's edge)
  const seam = (draw) => {
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 3;
    draw(0);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1.5;
    draw(2);
  };
  const RINGS = [0.3, 0.58, 0.84];
  for (const k of RINGS)
    seam((o) => {
      ctx.beginPath();
      ctx.arc(R, R, R * k + o, 0, Math.PI * 2);
      ctx.stroke();
    });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    seam((o) => {
      const [x0, y0] = at(R * RINGS[0], a);
      const [x1, y1] = at(R * RINGS[2], a);
      ctx.beginPath();
      ctx.moveTo(x0 + o, y0 + o);
      ctx.lineTo(x1 + o, y1 + o);
      ctx.stroke();
    });
  }
  // bolts where they meet
  for (const k of RINGS)
    for (let i = 0; i < 16; i++) {
      const [x, y] = at(R * k, (i / 16) * Math.PI * 2);
      ctx.fillStyle = 'rgba(200,205,212,0.55)';
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  // the hazard band: slanted stripes, yellow and black
  const H0 = R * 0.86;
  const H1 = R * 0.935;
  const N = 56;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2;
    const a1 = ((i + 1) / N) * Math.PI * 2;
    const skew = (0.5 / N) * Math.PI * 2;
    ctx.fillStyle = i % 2 ? '#1a1a1c' : '#d9a51e';
    ctx.beginPath();
    ctx.moveTo(...at(H0, a0));
    ctx.lineTo(...at(H0, a1));
    ctx.lineTo(...at(H1, a1 + skew));
    ctx.lineTo(...at(H1, a0 + skew));
    ctx.closePath();
    ctx.fill();
  }
  // the edge's light, in the station's colour: painted, and lit in the glow's picture
  const glow = `#${new THREE.Color(look.glow).getHexString()}`;
  ring(ctx, R * 0.935, R * 0.955, '#101113');
  ring(ctx, R * 0.955, R * 0.985, glow);
  ring(g, R * 0.955, R * 0.985, '#fff');
  ring(ctx, R * 0.985, R, '#16181b');
  // the landing ring, dashed, and the middle's mark, in worn white paint
  ctx.strokeStyle = 'rgba(236,238,240,0.8)';
  ctx.lineWidth = 14;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.12;
    ctx.beginPath();
    ctx.arc(R, R, R * 0.5, a, a + Math.PI / 2 - 0.24);
    ctx.stroke();
  }
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(R, R, R * 0.07, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(...at(R * 0.1, a));
    ctx.lineTo(...at(R * 0.2, a));
    ctx.stroke();
  }
  // chevrons, the way the ship goes out (the top of the picture: the shaft's −z)
  ctx.fillStyle = 'rgba(236,238,240,0.75)';
  for (let i = 0; i < 3; i++) {
    const y = R * (0.42 - i * 0.075);
    ctx.beginPath();
    ctx.moveTo(R, y - 26);
    ctx.lineTo(R + 70, y + 26);
    ctx.lineTo(R + 52, y + 40);
    ctx.lineTo(R, y + 2);
    ctx.lineTo(R - 52, y + 40);
    ctx.lineTo(R - 70, y + 26);
    ctx.closePath();
    ctx.fill();
  }
  // its name, stencilled, and lamps sunk round the landing ring
  ctx.font = `bold ${Math.round(R * 0.11)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BAY 01', R, R * 1.68);
  for (let i = 0; i < 12; i++) {
    const [x, y] = at(R * 0.62, (i / 12) * Math.PI * 2 + Math.PI / 12);
    for (const [c, style] of [[ctx, glow], [g, '#fff']]) {
      c.fillStyle = style;
      c.beginPath();
      c.arc(x, y, 9, 0, Math.PI * 2);
      c.fill();
    }
  }
  const made = (c) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = ANISO[tier] ?? 4;
    t.needsUpdate = true;
    return t;
  };
  const maps = { map: made(canvas), emissiveMap: made(glowCanvas.canvas) };
  painted.set(key, maps);
  return maps;
}

export function createDeck(look, { radius = 9.5, thick = 0.6, tier = 'high' } = {}) {
  const top = new THREE.CircleGeometry(radius, 64).rotateX(-Math.PI / 2);
  const parts = [top];
  if (thick > 0) {
    // (its rim, the edge's steel: its UVs all on the picture's corner, outside the disc)
    const side = new THREE.CylinderGeometry(radius, radius, thick, 64, 1, true).translate(0, -thick / 2, 0);
    const uv = side.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.01, 0.01);
    parts.push(side);
  }
  const geometry = parts.length > 1 ? mergeGeometries(parts, false) : top;
  if (parts.length > 1) for (const p of parts) p.dispose();
  const maps = deckMaps(look, { tier });
  const material = new THREE.MeshStandardMaterial({
    color: maps ? '#ffffff' : tint(look.floor, 0.62),
    map: maps?.map ?? null,
    emissive: maps ? new THREE.Color(look.glow) : new THREE.Color(0, 0, 0),
    emissiveMap: maps?.emissiveMap ?? null,
    emissiveIntensity: 1.6,
    roughness: 0.55,
    metalness: 0.4,
  });
  const deck = new THREE.Mesh(geometry, material);
  deck.name = 'lift-deck';
  return deck;
}

export function createLift(look, { pad = { x: 0, z: 0 }, tier = 'high' } = {}) {
  const own = [];
  const keep = (x) => (own.push(x), x);
  const lift = new THREE.Group();
  lift.name = 'station-lift';
  lift.visible = false;
  lift.position.set(pad.x, 0, pad.z);
  const H = SHAFT.half;
  const y0 = -SHAFT.tall / 2;
  const y1 = SHAFT.tall / 2;

  // ── the frame: what stands still, the whole height, one geometry ──
  const slab = tint(look.wall, 0.3);
  const rib = tint(look.wall, 0.58);
  const pipe = tint(look.door, 0.55);
  const parts = [];
  // each wall in its own frame: u along it, out from it inward; placed by `wall` (its side, its axis)
  const walls = [
    { n: [0, 0, 1], at: (u, d) => [u, -H + d] }, // −z
    { n: [0, 0, -1], at: (u, d) => [u, H - d] }, // +z
    { n: [1, 0, 0], at: (u, d) => [-H + d, u] }, // −x
    { n: [-1, 0, 0], at: (u, d) => [H - d, u] }, // +x
  ];
  const along = (w, u0, u1, d0, d1, ya, yb, colour) => {
    const [ax, az] = w.at(u0, d0);
    const [bx, bz] = w.at(u1, d1);
    return piece(Math.min(ax, bx), Math.max(ax, bx), ya, yb, Math.min(az, bz), Math.max(az, bz), colour);
  };
  for (const w of walls) {
    parts.push(along(w, -H - 0.3, H + 0.3, -0.3, 0, y0, y1, slab));
    for (let i = 0; i < RIBS; i++) {
      const u = -H + 0.5 + (i * (2 * H - 1)) / (RIBS - 1);
      parts.push(along(w, u - RIB.web / 2, u + RIB.web / 2, 0, RIB.deep, y0, y1, rib));
      parts.push(along(w, u - RIB.flange / 2, u + RIB.flange / 2, RIB.deep, RIB.deep + RIB.plate, y0, y1, rib));
    }
    // two pipes up each wall, between the second and third ribs from either end
    for (const k of [1.5, RIBS - 2.5]) {
      const u = -H + 0.5 + (k * (2 * H - 1)) / (RIBS - 1);
      const [x, z] = w.at(u, 0.35);
      parts.push(coloured(new THREE.CylinderGeometry(0.18, 0.18, SHAFT.tall, 12, 1, true).translate(x, 0, z), pipe));
    }
  }
  // the lamps' board, before the −z wall at eye height over the deck
  parts.push(piece(-BOARD.w / 2, BOARD.w / 2, BOARD.y - BOARD.h / 2, BOARD.y + BOARD.h / 2, -H + BOARD.deep, -H + BOARD.deep + 0.12, new THREE.Color('#0d0f13')));
  const frameGeo = keep(mergeGeometries(parts, false));
  for (const p of parts) p.dispose();
  const frameMat = keep(grain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.45 }), 'plaster', { strength: 0.5, tier }));
  const frame = new THREE.Mesh(frameGeo, frameMat);
  frame.name = 'lift-shaft';
  frame.matrixAutoUpdate = false;
  frame.updateMatrix();

  // ── the deck ──
  const deck = createDeck(look, { tier });
  keep(deck.geometry);
  keep(deck.material);
  lift.add(frame, deck);

  // ── what runs past: a girder across each wall every GIRDER, a band of light every BAND ──
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const rowsG = Math.ceil(SHAFT.tall / SHAFT.girder) + 1;
  const rowsB = Math.ceil(SHAFT.tall / SHAFT.band) + 1;
  const girders = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, 1, 1)), keep(grain(new THREE.MeshStandardMaterial({ color: tint(look.wall, 0.42), roughness: 0.5, metalness: 0.55 }), 'plaster', { strength: 0.4, tier })), rowsG * 4);
  girders.name = 'lift-girders';
  girders.frustumCulled = false;
  const bands = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, 1, 1)), keep(new THREE.MeshBasicMaterial({ color: look.glow, toneMapped: false })), rowsB * 4);
  bands.name = 'lift-bands';
  bands.frustumCulled = false;
  lift.add(girders, bands);
  // (each wall's strip: its middle and its size, at a depth out from the wall)
  const across = (d, thick) => [
    [0, -H + d, 2 * H, thick],
    [0, H - d, 2 * H, thick],
    [-H + d, 0, thick, 2 * H],
    [H - d, 0, thick, 2 * H],
  ];
  const G = across(0.5, 0.5);
  const B = across(0.06, 0.1);
  let ride = 0;
  const place = (mesh, rows, gap, shift, list, tall) => {
    let i = 0;
    for (let r = 0; r < rows; r++) {
      const y = y0 + ((r * gap + shift + ride) % (rows * gap));
      for (const [x, z, sx, sz] of list) mesh.setMatrixAt(i++, m4.compose(p.set(x, y, z), q, s.set(sx, tall, sz)));
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  const placeAll = () => {
    place(bands, rowsB, SHAFT.band, SHAFT.band / 2, B, 0.22);
    place(girders, rowsG, SHAFT.girder, 0, G, 0.5);
  };
  placeAll();

  // ── the lamps counting down, on their board ──
  const lamps = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.9, 0.5, 0.12)), keep(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })), LAMPS);
  lamps.name = 'lift-lamps';
  lamps.frustumCulled = false;
  for (let i = 0; i < LAMPS; i++) lamps.setMatrixAt(i, m4.compose(p.set((i - (LAMPS - 1) / 2) * 1.4, BOARD.y, -H + BOARD.deep + 0.16), q, s.set(1, 1, 1)));
  lift.add(lamps);
  const on = new THREE.Color(look.glow);
  const off = new THREE.Color(look.glow).multiplyScalar(0.12);
  const liftAt = (dt, l, dir = 1) => {
    // (one period for both, so neither jumps: the bands' and the girders' rows wrap at the same height)
    const period = Math.max(rowsB * SHAFT.band, rowsG * SHAFT.girder);
    ride = (((ride + dir * SHAFT.speed * dt) % period) + period) % period;
    placeAll();
    for (let i = 0; i < LAMPS; i++) {
      const k = Math.floor((i * (l?.of ?? LAMPS)) / LAMPS);
      const shine = l ? (l.round !== null ? k === l.round : k < l.lit) : false;
      lamps.setColorAt(i, shine ? on : off);
    }
    if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
  };
  liftAt(0, null);

  return {
    lift,
    liftAt,
    dispose() {
      lift.removeFromParent();
      girders.dispose();
      bands.dispose();
      lamps.dispose();
      for (const x of own) x.dispose?.();
    },
  };
}
