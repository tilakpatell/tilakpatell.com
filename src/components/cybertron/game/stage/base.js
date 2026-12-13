// Team Prime's base, drawn: Transformers: Prime's Omega One, an old missile
// silo dug out under a mesa. The silo is over your head: a round shaft
// rising from the roof's middle, ribbed and lit, daylight in a slit at its
// doors and falling down it onto the launch hatch in the floor. Round the
// room, poured concrete in formwork panels with a plinth, pilasters and
// stencilled paint, steel ribs and girts, pipes and vents along the walls,
// a crane on its rails under the roof, and the catwalk with a yellow rail
// and what the humans keep up there (a sofa, a television), small against
// everything else. Teletraan-1's wall of green screens over its console,
// scrolling Cybertronian; Ratchet's berth and bench in the corner; the
// ground bridge's rings before the east wall with the green vortex turning
// in them, and the space bridge's frame on the west side, its own blue one
// in it. Concrete, steel, paint and light are a draw each.
//
// buildStage(area, { renderer }) → Promise<{ group, lamps, update(t), dispose }>
//   (lamps: its point lights as numbers, out of the scene; ../scene.js's
//   fixed set takes them up each frame)

import * as THREE from 'three';
import { createLibrary } from '../../../../lib/cc0';
import { makeThing } from '../bots';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { drum, makeStrips, merged, platedMaterial, seedGeometry, slab, tube, wedge } from './common';
import { hoop, makePools } from './dress';
import { sharpen } from '../../../../lib/three/textures';

// a vortex: the ground bridge's green, or the space bridge's blue
const VORTEX = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    vec2 q = vUv * 2.0 - 1.0;
    float r = length(q);
    float a = atan(q.y, q.x);
    float spiral = sin(a * 3.0 + log(r + 0.02) * 9.0 - uTime * 5.0);
    float s2 = sin(a * 5.0 - log(r + 0.02) * 6.0 + uTime * 3.0);
    float glow = (0.55 + 0.45 * spiral) * (0.7 + 0.3 * s2);
    vec3 col = uColor * glow * (1.2 + 2.5 * smoothstep(0.9, 0.0, r)) + vec3(1.0) * pow(smoothstep(0.5, 0.0, r), 3.0) * 2.0;
    float alpha = smoothstep(1.0, 0.92, r);
    gl_FragColor = vec4(col * alpha, alpha);
  }`;
const VORTEX_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

// Teletraan-1's screens: rows of Cybertronian glyphs scrolling up, a map of
// the desert with a dot blinking where the energon is, a scope's sweep
function screens(w, h) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 384;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  sharpen(tex);
  tex.colorSpace = THREE.SRGBColorSpace;
  const glyph = (x, y, s, seed) => {
    g.beginPath();
    const r = (k) => (Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1;
    for (let k = 0; k < 4; k++) {
      const a = Math.abs(r(k));
      const b = Math.abs(r(k + 9));
      if (a > 0.5) g.rect(x + b * s * 0.6, y, s * 0.18, s * (0.4 + a * 0.6));
      else g.rect(x, y + b * s * 0.8, s * (0.5 + a), s * 0.16);
    }
    g.fill();
  };
  const panels = [
    [8, 8, 330, 368],
    [346, 8, 330, 176],
    [346, 192, 330, 184],
    [684, 8, 332, 368],
  ];
  return {
    tex,
    draw(t) {
      g.fillStyle = '#020a06';
      g.fillRect(0, 0, 1024, 384);
      for (const [x, y, pw, ph] of panels) {
        g.fillStyle = '#04160c';
        g.fillRect(x, y, pw, ph);
        g.strokeStyle = '#1d6b3c';
        g.lineWidth = 2;
        g.strokeRect(x + 1, y + 1, pw - 2, ph - 2);
      }
      // glyphs scrolling in the outer panels
      g.fillStyle = '#5dff9a';
      const scroll = (t * 20) % 22;
      for (const x0 of [16, 692]) for (let row = 0; row < 17; row++) for (let col = 0; col < 13; col++) glyph(x0 + col * 24, 16 + row * 22 - scroll, 16, row * 31 + col + Math.floor((t * 20) / 22) * 7 + x0);
      // the desert map with the signal blinking
      g.strokeStyle = '#2fbf6a';
      g.lineWidth = 1;
      for (let k = 0; k < 9; k++) {
        g.beginPath();
        g.ellipse(430 + k * 30, 80 + (k % 3) * 30, 20 + k * 3, 12 + k * 2, 0, 0, Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = Math.sin(t * 6) > 0 ? '#ff5a3a' : '#5dff9a';
      g.beginPath();
      g.arc(600, 70, 7, 0, Math.PI * 2);
      g.fill();
      // the scope
      g.save();
      g.translate(511, 284);
      g.strokeStyle = '#2fbf6a';
      for (const r of [30, 60, 85]) {
        g.beginPath();
        g.arc(0, 0, r, 0, Math.PI * 2);
        g.stroke();
      }
      g.rotate(t * 1.4);
      const grad = g.createLinearGradient(0, 0, 85, 0);
      grad.addColorStop(0, 'rgba(93,255,154,0.9)');
      grad.addColorStop(1, 'rgba(93,255,154,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, 85, -0.35, 0);
      g.fill();
      g.restore();
      tex.needsUpdate = true;
    },
    w,
    h,
  };
}

// The base's paint, on one canvas: the stencilled names in rows, and a tile
// of hazard stripes. → the texture, and the rectangle (in uv) each is in
function paint() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  const ROW = 96;
  const rows = {};
  const words = ['OMEGA ONE', 'GROUND BRIDGE', 'SPACE BRIDGE', 'SILO 01', 'KEEP CLEAR'];
  g.textBaseline = 'middle';
  g.fillStyle = '#e4e0d2';
  words.forEach((text, r) => {
    g.font = '900 78px "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
    let x = 8;
    const y = r * ROW + ROW / 2;
    for (const ch of text) {
      const w = g.measureText(ch).width;
      g.fillText(ch, x, y);
      // (a stencil's bridge through each letter)
      if (ch !== ' ') g.clearRect(x + w / 2 - 2.5, r * ROW, 5, ROW);
      x += w + 8;
    }
    rows[text] = [0, r * ROW, Math.min(1024, x), ROW];
  });
  // the hazard tile: yellow and black, at a slant
  const hx = 896;
  const hy = 384;
  g.fillStyle = '#d6a91e';
  g.fillRect(hx, hy, 128, 128);
  g.fillStyle = '#16140f';
  for (let k = -2; k < 4; k++) {
    g.beginPath();
    g.moveTo(hx + k * 64, hy + 128);
    g.lineTo(hx + k * 64 + 32, hy + 128);
    g.lineTo(hx + k * 64 + 160, hy);
    g.lineTo(hx + k * 64 + 128, hy);
    g.fill();
  }
  g.clearRect(0, hy, hx, 128);
  g.clearRect(hx - 2, hy - 2, 2, 132);
  rows.hazard = [hx + 1, hy + 1, 126, 126];
  const tex = new THREE.CanvasTexture(c);
  sharpen(tex);
  tex.colorSpace = THREE.SRGBColorSpace;
  const rect = (name) => {
    const [x, y, w, h] = rows[name];
    return { u0: x / 1024, u1: (x + w) / 1024, v0: 1 - (y + h) / 512, v1: 1 - y / 512, aspect: w / h };
  };
  return { tex, rect };
}

// A painted rectangle on a wall: w wide (its height from the paint's own
// shape unless given), at (x, y, z), turned ry, a hair off the wall
function painted(rect, x, y, z, ry, w, h = w / rect.aspect) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, rect.u0 + uv.getX(i) * (rect.u1 - rect.u0), rect.v0 + uv.getY(i) * (rect.v1 - rect.v0));
  g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}

// (a shell seen from inside: its faces turned round, its normals with them;
// `normals` false for a shape mirrored, whose normals already face out)
function inward(g, normals = true) {
  const flat = g.index ? g.toNonIndexed() : g;
  const p = flat.attributes.position;
  const n = flat.attributes.normal;
  const uv = flat.attributes.uv;
  for (let i = 0; i < p.count; i += 3) {
    for (const a of [p, n, uv]) {
      const item = a.itemSize;
      for (let k = 0; k < item; k++) {
        const t = a.array[(i + 1) * item + k];
        a.array[(i + 1) * item + k] = a.array[(i + 2) * item + k];
        a.array[(i + 2) * item + k] = t;
      }
    }
  }
  if (normals) for (let i = 0; i < n.array.length; i++) n.array[i] = -n.array[i];
  return flat;
}

export async function buildStage(area, { renderer, tier = 'high' } = {}) {
  const S = area.stage;
  const B = area.bounds;
  const H = area.ceiling;
  const group = new THREE.Group();
  const own = [];
  const keep = (x) => (own.push(x), x);
  const small = tier === 'low';
  const LX = B.maxX - B.minX;
  const LZ = B.maxZ - B.minZ;
  const SHAFT = { x: 0, z: 0, r: 14, top: H + 64 };

  // the light: strips overhead, the screens' green, a warm lamp in the bay.
  // The point lights fall off as light does (decay 2), each as bright as it
  // was at 1.6 or 1.8 where it does its work: the strips on a robot 36 m
  // under them (1700 × 36^0.4), the screens and the bridge's glow 12 m off
  // (× 12^0.2), the bay's lamp on the cars 14 m off (× 14^0.4).
  const LAMP = 7100;
  group.add(new THREE.HemisphereLight('#a8c8bc', '#2a2a26', 0.5));
  const key = new THREE.DirectionalLight('#e8fff4', 0.6);
  key.position.set(20, 60, 30);
  group.add(key);
  const lamps = [-40, 0, 40].map((x) => {
    const l = new THREE.PointLight('#dff8ee', LAMP, 90, 2);
    l.position.set(x, H - 6, 0);
    return l;
  });
  const screenGlow = new THREE.PointLight('#5dff9a', 820, 45, 2);
  screenGlow.position.set(0, 12, B.minZ + 10);
  const bay = new THREE.PointLight('#ffd9a0', 2600, 50, 2);
  bay.position.set(54, 14, -26);

  // the floor: steel deck from the CC0 library where it loads
  const lib = createLibrary(renderer);
  const plate = await lib.load('plate-deck');
  const floorMat = keep(plate ? lib.material(plate, { repeat: [28, 18], metal: true, envMapIntensity: 0.5, color: new THREE.Color('#9aa39f') }) : platedMaterial({ base: '#3c4442', alt: '#46504d', windows: 0, panel: [6, 6], metalness: 0.5, roughness: 0.6 }));
  const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(LX + 4, LZ + 4)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  const concrete = []; // poured: the walls, the roof, the shaft
  const parts = []; // steel
  const yellow = []; // what is painted yellow: the rails
  const lit = []; // strips of white light
  const amber = []; // warning lights, and the floor's lines
  const decals = [];
  const P = paint();

  // ── the concrete ──
  const tw = S.tunnel.w;
  const th = S.tunnel.h;
  // the four walls (the east one round the tunnel's mouth), a metre thick
  concrete.push(slab(0, B.minZ - 0.5, LX / 2 + 1, 0.5, 0, H, 0, 0.11));
  concrete.push(slab(0, B.maxZ + 0.5, LX / 2 + 1, 0.5, 0, H, 0, 0.21));
  concrete.push(slab(B.minX - 0.5, 0, 0.5, LZ / 2, 0, H, 0, 0.31));
  const side = (LZ - tw) / 2;
  for (const sz of [-1, 1]) concrete.push(slab(B.maxX + 0.5, sz * (tw / 2 + side / 2), 0.5, side / 2, 0, H, 0, 0.41));
  concrete.push(slab(B.maxX + 0.5, 0, 0.5, tw / 2, th, H, 0, 0.41));
  concrete.push(slab(B.maxX + 6, 0, 0.5, tw / 2 + 2, 0, th + 2, 0, 0.45)); // (the tunnel's end, behind the vortex)
  // a plinth along their feet, and pilasters up them
  const PL = 7;
  concrete.push(slab(-32 - (LX / 2 - 32) / 2, B.minZ + 0.35, (LX / 2 - 32) / 2, 0.35, 0, PL, 0, 0.13));
  concrete.push(slab(32 + (LX / 2 - 32) / 2, B.minZ + 0.35, (LX / 2 - 32) / 2, 0.35, 0, PL, 0, 0.13));
  concrete.push(slab(0, B.maxZ - 0.35, LX / 2, 0.35, 0, PL, 0, 0.23));
  concrete.push(slab(B.minX + 0.35, 0, 0.35, LZ / 2, 0, PL, 0, 0.33));
  for (const sz of [-1, 1]) concrete.push(slab(B.maxX - 0.35, sz * (tw / 2 + 3 + (side - 3) / 2), 0.35, (side - 3) / 2, 0, PL, 0, 0.43));
  // (under each steel rib; none across the screens, or the wall's names)
  for (let x = B.minX + 10; x < B.maxX - 5; x += 20) {
    if (Math.abs(x) > 34) concrete.push(slab(x, B.minZ + 0.6, 2.2, 0.6, PL, H - 2.5, 0, 0.15));
    if (x !== 0) concrete.push(slab(x, B.maxZ - 0.6, 2.2, 0.6, PL, H - 2.5, 0, 0.25));
  }
  for (const z of [-30, -10, 30]) concrete.push(slab(B.minX + 0.6, z, 0.6, 2.2, PL, H - 2.5, 0, 0.35));
  for (const z of [-34, -20, 20, 34]) concrete.push(slab(B.maxX - 0.6, z, 0.6, 2.2, PL, H - 2.5, 0, 0.44));
  // the roof, with the shaft's mouth in it
  const roofShape = new THREE.Shape([new THREE.Vector2(-LX / 2 - 1, -LZ / 2 - 1), new THREE.Vector2(LX / 2 + 1, -LZ / 2 - 1), new THREE.Vector2(LX / 2 + 1, LZ / 2 + 1), new THREE.Vector2(-LX / 2 - 1, LZ / 2 + 1)]);
  roofShape.holes.push(new THREE.Path().absarc(SHAFT.x, SHAFT.z, SHAFT.r, 0, Math.PI * 2, true));
  const roof = new THREE.ShapeGeometry(roofShape, small ? 16 : 28);
  roof.rotateX(Math.PI / 2);
  roof.translate(0, H, 0);
  concrete.push(seedGeometry(roof, 0.52));
  // the shaft: a round wall going up, and the doors across its top
  const shaftWall = new THREE.CylinderGeometry(SHAFT.r, SHAFT.r, SHAFT.top - H, small ? 24 : 40, 1, true);
  shaftWall.translate(SHAFT.x, (SHAFT.top + H) / 2, SHAFT.z);
  concrete.push(seedGeometry(inward(shaftWall), 0.61));
  const doorsUp = new THREE.CircleGeometry(SHAFT.r + 0.5, small ? 24 : 40);
  doorsUp.rotateX(Math.PI / 2);
  doorsUp.translate(SHAFT.x, SHAFT.top, SHAFT.z);
  parts.push(seedGeometry(doorsUp, 0.71));
  const concreteMat = keep(platedMaterial({ base: '#666c68', alt: '#70766f', trim: '#595f5a', windows: 0, panel: [5, 2.5], metalness: 0, roughness: 0.93 }));
  group.add(new THREE.Mesh(keep(merged(concrete)), concreteMat));

  // ── the steel ──
  // ribs up the walls and across the roof, girts along the walls
  for (let x = B.minX + 10; x < B.maxX - 5; x += 20) {
    // (a roof rib stops either side of the shaft's mouth)
    const gap = Math.abs(x - SHAFT.x) < SHAFT.r + 2 ? SHAFT.r + 1 : 0;
    if (gap) for (const sz of [-1, 1]) parts.push(slab(x, (sz * (gap + LZ / 2)) / 2, 1.2, (LZ / 2 - gap) / 2, H - 2.5, H - 0.5, 0, 0.3));
    else parts.push(slab(x, 0, 1.2, LZ / 2, H - 2.5, H - 0.5, 0, 0.3));
    if (Math.abs(x) > 34) parts.push(slab(x, B.minZ + 1.6, 1.2, 0.5, 0, H, 0, 0.32));
    if (x !== 0) parts.push(slab(x, B.maxZ - 1.6, 1.2, 0.5, 0, H, 0, 0.32));
  }
  for (const y of [26, 38]) {
    parts.push(slab(0, B.maxZ - 1.3, LX / 2, 0.25, y, y + 0.9, 0, 0.34));
    parts.push(slab(B.minX + 1.3, 0, 0.25, LZ / 2, y, y + 0.9, 0, 0.34));
    for (const sx of [-1, 1]) parts.push(slab(sx * (34 + (LX / 2 - 34) / 2), B.minZ + 1.3, (LX / 2 - 34) / 2, 0.25, y, y + 0.9, 0, 0.34));
  }
  // the catwalk round the top, on brackets, with its rail
  const cw = S.catwalk;
  parts.push(slab(0, B.minZ + cw.depth / 2, LX / 2, cw.depth / 2, cw.y, cw.y + 0.6, 0, 0.4));
  parts.push(slab(B.minX + cw.depth / 2, 0, cw.depth / 2, LZ / 2, cw.y, cw.y + 0.6, 0, 0.4));
  for (let x = B.minX + 20; x < B.maxX; x += 20) {
    const g = wedge(x, B.minZ + cw.depth, x, B.minZ + 0.7, 5, 0.7, 0.36);
    g.scale(1, -1, 1); // (a bracket hangs: the buttress upside down)
    g.translate(0, cw.y, 0);
    parts.push(inward(g, false));
  }
  for (let z = B.minZ + 20; z < B.maxZ; z += 20) {
    const g = wedge(B.minX + cw.depth, z, B.minX + 0.7, z, 5, 0.7, 0.36);
    g.scale(1, -1, 1);
    g.translate(0, cw.y, 0);
    parts.push(inward(g, false));
  }
  const RY = cw.y + 0.6;
  const rail = (x0, z0, x1, z1) => {
    for (const h of [0.6, 1.25]) yellow.push(tube([x0, RY + h, z0], [x1, RY + h, z1], 0.09, 5));
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / (small ? 10 : 5)));
    for (let k = 0; k <= n; k++) yellow.push(tube([x0 + ((x1 - x0) * k) / n, RY, z0 + ((z1 - z0) * k) / n], [x0 + ((x1 - x0) * k) / n, RY + 1.25, z0 + ((z1 - z0) * k) / n], 0.09, 5));
  };
  rail(B.minX + cw.depth, B.minZ + cw.depth, B.maxX, B.minZ + cw.depth);
  rail(B.minX + cw.depth, B.minZ + cw.depth, B.minX + cw.depth, B.maxZ);
  // what the humans keep up there, in the corner: a sofa, a table, the television
  const hx = B.minX + 4;
  const hz = B.minZ + 4;
  parts.push(slab(hx + 3.2, hz - 1, 1.1, 0.45, RY, RY + 0.45, 0, 0.83), slab(hx + 3.2, hz - 1.5, 1.1, 0.14, RY + 0.45, RY + 0.95, 0, 0.83));
  parts.push(slab(hx + 3.2, hz + 0.7, 0.6, 0.35, RY, RY + 0.4, 0, 0.52));
  parts.push(slab(hx + 3.2, hz + 2.4, 0.5, 0.25, RY, RY + 0.6, 0, 0.44), slab(hx + 3.2, hz + 2.4, 0.8, 0.06, RY + 0.6, RY + 1.5, 0, 0.05));
  // the things in the area's data: the pillars with a foot and a head,
  // Teletraan-1's console, the berth and the bench, the crates
  for (const s of area.solids) {
    if (s.tag === 'pillar') {
      parts.push(drum(s.x, s.z, s.r, s.r, 0, H, 16, 0.5));
      parts.push(drum(s.x, s.z, s.r + 0.6, s.r + 0.3, 0, 1.6, 16, 0.55), drum(s.x, s.z, s.r + 0.3, s.r + 1.1, H - 3.2, H - 0.5, 16, 0.55));
      for (const y of [10, 20, 30]) parts.push(drum(s.x, s.z, s.r + 0.18, s.r + 0.18, y, y + 0.5, 16, 0.57));
    } else if (s.kind === 'box') parts.push(slab(s.x, s.z, s.hw, s.hd, s.base ?? 0, s.top, s.yaw ?? 0, s.tag === 'crate' ? 0.8 : 0.45));
    if (s.tag === 'crate') {
      // (banded: a lid, and a strap round it)
      parts.push(slab(s.x, s.z, s.hw + 0.12, s.hd + 0.12, s.top - 0.5, s.top + 0.08, s.yaw ?? 0, 0.74));
      parts.push(slab(s.x, s.z, s.hw + 0.08, 0.3, 0, s.top + 0.12, s.yaw ?? 0, 0.36));
    }
  }
  // the screens' frame, on the wall
  const sc = S.screens;
  const sy = sc.y + sc.h / 2;
  for (const sx of [-1, 1]) parts.push(slab(sc.x + sx * (sc.w / 2 + 0.7), B.minZ + 0.45, 0.7, 0.45, sc.y - 1.2, sc.y + sc.h + 1.2, 0, 0.42));
  for (const yy of [sc.y - 0.6, sc.y + sc.h + 0.6]) parts.push(slab(sc.x, B.minZ + 0.45, sc.w / 2, 0.45, yy - 0.6, yy + 0.6, 0, 0.42));
  // the launch hatch in the floor under the shaft: two leaves, a rim, its bolts
  parts.push(drum(SHAFT.x, SHAFT.z, 11, 11, 0, 0.07, small ? 24 : 48, 0.62));
  parts.push(hoop(SHAFT.x, SHAFT.z, 11.2, 0.3, { y: 0.06, arc: Math.PI * 2, tilt: Math.PI / 2, sides: 4, segs: small ? 24 : 48, seed: 0.36 }));
  parts.push(slab(SHAFT.x, SHAFT.z, 11, 0.18, 0.05, 0.14, 0, 0.3));
  for (let k = 0; k < 16; k++) {
    const a = ((k + 0.5) / 16) * Math.PI * 2;
    parts.push(drum(SHAFT.x + Math.cos(a) * 9.9, SHAFT.z + Math.sin(a) * 9.9, 0.42, 0.42, 0.05, 0.3, 6, 0.4));
  }
  // rings up the shaft, and a ladder's rails
  for (let y = H + 5; y < SHAFT.top; y += 10) parts.push(hoop(SHAFT.x, SHAFT.z, SHAFT.r - 0.5, 0.6, { y, arc: Math.PI * 2, tilt: Math.PI / 2, sides: 4, segs: small ? 24 : 40, seed: 0.33 }));
  for (const dx of [-0.6, 0.6]) parts.push(tube([SHAFT.x + dx, H, SHAFT.z - SHAFT.r + 0.4], [SHAFT.x + dx, SHAFT.top, SHAFT.z - SHAFT.r + 0.4], 0.12, 5, 0.3));
  // the crane: two rails under the roof, the bridge across them, its hook hanging
  for (const sz of [-1, 1]) parts.push(slab(0, sz * 22, LX / 2, 0.6, H - 6.4, H - 5.4, 0, 0.37));
  parts.push(slab(36, 0, 1.4, 22.6, H - 8, H - 6.4, 0, 0.39), slab(36, 6, 2.2, 2.2, H - 9.6, H - 8, 0, 0.47));
  parts.push(tube([36, H - 9.6, 6], [36, 31, 6], 0.14, 5, 0.3), slab(36, 6, 0.7, 0.5, 29.4, 31, 0, 0.44));
  parts.push(hoop(36, 6, 0.8, 0.2, { y: 28.8, arc: Math.PI * 1.4, tilt: 0, yaw: 0, sides: 5, segs: 10, seed: 0.3 }));
  // pipes along the walls over the plinth, a riser up every other pilaster, vents
  const pipes = (ax, az, bx, bz, nx, nz) => {
    for (const [y, r, off] of small ? [[8.4, 0.5, 0.9]] : [[8.4, 0.5, 0.9], [9.7, 0.3, 0.7], [10.6, 0.3, 0.7]]) parts.push(tube([ax + nx * off, y, az + nz * off], [bx + nx * off, y, bz + nz * off], r, 6, 0.38));
  };
  pipes(B.minX, B.maxZ, B.maxX, B.maxZ, 0, -1);
  pipes(B.minX, B.minZ + cw.depth, B.minX, B.maxZ, 1, 0);
  for (const sx of [-1, 1]) pipes(sx * 34, B.minZ, sx * LX * 0.5, B.minZ, 0, 1);
  if (!small) {
    for (let x = B.minX + 30; x < B.maxX - 5; x += 40) parts.push(tube([x + 3.2, 9.7, B.maxZ - 0.7], [x + 3.2, H - 2.5, B.maxZ - 0.7], 0.3, 6, 0.38), slab(x + 3.2, B.maxZ - 0.75, 0.55, 0.55, 14, 15.1, 0, 0.47));
    for (const x of [-50, 10, 50]) {
      parts.push(slab(x, B.maxZ - 0.5, 3.4, 0.5, 30, 35, 0, 0.28));
      for (let k = 0; k < 5; k++) parts.push(slab(x, B.maxZ - 1.05, 3.1, 0.12, 30.5 + k * 0.9, 30.9 + k * 0.9, 0, 0.5));
    }
    // human-sized things along the south wall, for scale: a door, drums, boxes
    parts.push(slab(-8, B.maxZ - 0.75, 0.75, 0.1, 0, 2.3, 0, 0.42), slab(-8, B.maxZ - 0.72, 0.6, 0.1, 0, 2.1, 0, 0.9));
    lit.push([-8.5, B.maxZ - 0.9, -7.5, B.maxZ - 0.9, 2.45, 0.12, 0.12]);
    for (const [x, z] of [[4, 43.6], [4.8, 43.7], [4.4, 43], [-58, 43.4], [-58.9, 43.5], [-44, 43.5]]) parts.push(drum(x, z, 0.3, 0.3, 0, 0.9, 10, 0.2 + ((x * 7) % 1) * 0.2));
    for (const [x, z, sz] of [[8, 43.4, 0.5], [9.3, 43.5, 0.6], [8.6, 43.5, 0.4], [60, 43.2, 0.6]]) parts.push(slab(x, z, sz, sz, x === 8.6 ? 1 : 0, (x === 8.6 ? 1 : 0) + sz * 2, 0.2, 0.78));
  }
  // the ground bridge: rings stepping back to the wall, each on its feet;
  // the space bridge's frame on its foot
  const R = Math.min(tw, th) / 2 + 0.2;
  for (let k = 0; k < 4; k++) {
    const x = B.maxX - 2 - k * 5;
    parts.push(hoop(x, 0, R, 0.75, { y: th / 2, arc: Math.PI * 2, yaw: Math.PI / 2, sides: 8, segs: small ? 24 : 40, seed: 0.36 + k * 0.02 }));
    for (const sz of [-1, 1]) parts.push(slab(x, sz * (R - 2.2), 0.9, 2.6, 0, 3.2 - k * 0.4, 0, 0.48));
    amber.push([x - 0.5, -R - 0.9, x + 0.5, -R - 0.9, th / 2 - 0.3, 0.3, 0.6], [x - 0.5, R + 0.9, x + 0.5, R + 0.9, th / 2 - 0.3, 0.3, 0.6]);
  }
  const bc = S.bridgeConsole;
  parts.push(hoop(bc.x, bc.z, 9, 0.9, { y: 10, arc: Math.PI * 2, yaw: Math.PI / 2, sides: 10, segs: small ? 24 : 40, seed: 0.37 }));
  parts.push(slab(bc.x, bc.z, 1.4, 5, 0, 1.3, 0, 0.48));
  const steelMat = keep(platedMaterial({ base: '#30383a', alt: '#3c4648', trim: '#5c6668', windows: 0, panel: [3, 3], metalness: 0.8, roughness: 0.4 }));
  group.add(new THREE.Mesh(keep(merged(parts)), steelMat));
  const railGeo = yellow.map((g) => (g.index ? g.toNonIndexed() : g));
  const rails = new THREE.Mesh(keep(mergeGeometries(railGeo)), keep(new THREE.MeshStandardMaterial({ color: '#d2a31c', roughness: 0.55, metalness: 0.3 })));
  railGeo.forEach((g) => g.dispose());
  group.add(rails);

  // ── the paint ──
  decals.push(painted(P.rect('OMEGA ONE'), 0, 20, B.maxZ - 0.05, Math.PI, 32));
  decals.push(painted(P.rect('SILO 01'), -50, 40, B.minZ + 0.05, 0, 13), painted(P.rect('SILO 01'), 50, 40, B.minZ + 0.05, 0, 13));
  decals.push(painted(P.rect('GROUND BRIDGE'), B.maxX - 0.05, th + 7, 0, -Math.PI / 2, 20));
  decals.push(painted(P.rect('SPACE BRIDGE'), B.minX + 0.05, 31, 10, Math.PI / 2, 18));
  decals.push(painted(P.rect('KEEP CLEAR'), B.maxX - 0.75, 4.4, -24, -Math.PI / 2, 9), painted(P.rect('KEEP CLEAR'), B.maxX - 0.75, 4.4, 24, -Math.PI / 2, 9));
  // hazard stripes along the plinth's top, a tile at a time
  const hz0 = P.rect('hazard');
  const band = (ax, az, bx, bz, ry) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 1.2));
    for (let k = 0; k < n; k++) decals.push(painted(hz0, ax + ((bx - ax) * (k + 0.5)) / n, PL - 0.6, az + ((bz - az) * (k + 0.5)) / n, ry, Math.hypot(bx - ax, bz - az) / n, 1.2));
  };
  band(B.minX, B.maxZ - 0.75, B.maxX, B.maxZ - 0.75, Math.PI);
  band(B.minX + 0.75, B.minZ + cw.depth, B.minX + 0.75, B.maxZ, Math.PI / 2);
  for (const sz of [-1, 1]) band(B.maxX - 0.75, sz * (tw / 2 + 3), B.maxX - 0.75, sz * LZ * 0.5, -Math.PI / 2);
  const paintMat = keep(new THREE.MeshStandardMaterial({ map: keep(P.tex), transparent: true, alphaTest: 0.35, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  group.add(new THREE.Mesh(keep(mergeGeometries(decals)), paintMat));
  decals.forEach((g) => g.dispose());

  // ── the lines and the lights ──
  // the lane to the bridge and the hatch's ring, in yellow; amber on the rings
  const ringOf = (cx, cz, r, n, y, w, h) => Array.from({ length: n }, (_, k) => {
    const a0 = (k / n) * Math.PI * 2;
    const a1 = ((k + 0.8) / n) * Math.PI * 2;
    return [cx + Math.cos(a0) * r, cz + Math.sin(a0) * r, cx + Math.cos(a1) * r, cz + Math.sin(a1) * r, y, w, h];
  });
  const markings = makeStrips(
    [
      [B.minX + 6, 12, B.maxX - 30, 12, 0.02, 0.4, 0.02],
      [B.minX + 6, -12, B.maxX - 30, -12, 0.02, 0.4, 0.02],
      [B.maxX - 30, -12, B.maxX - 30, 12, 0.02, 0.4, 0.02],
      ...ringOf(SHAFT.x, SHAFT.z, 12.4, 24, 0.02, 0.5, 0.02),
      ...amber,
    ],
    '#e8c43a',
    0.8,
  );
  group.add(markings);
  keep(markings.geometry);
  keep(markings.material);
  // the strip lights overhead (clear of the shaft), a ring of light round
  // the shaft's mouth, lights up it, daylight between its doors
  for (let k = 0; k < 6; k++) {
    const x = B.minX + 14 + k * 22;
    if (Math.abs(x - SHAFT.x) < SHAFT.r + 2) lit.push([x, -30, x, -SHAFT.r - 2, H - 3, 1.2, 0.3], [x, SHAFT.r + 2, x, 30, H - 3, 1.2, 0.3]);
    else lit.push([x, -30, x, 30, H - 3, 1.2, 0.3]);
  }
  lit.push(...Array.from({ length: 32 }, (_, k) => {
    const a0 = (k / 32) * Math.PI * 2;
    const a1 = ((k + 1) / 32) * Math.PI * 2;
    const r = SHAFT.r - 0.25;
    return [SHAFT.x + Math.cos(a0) * r, SHAFT.z + Math.sin(a0) * r, SHAFT.x + Math.cos(a1) * r, SHAFT.z + Math.sin(a1) * r, H + 0.3, 0.3, 0.5];
  }));
  for (let q = 0; q < 4; q++) {
    const a = (q / 4) * Math.PI * 2 + Math.PI / 4;
    const x = SHAFT.x + Math.cos(a) * (SHAFT.r - 0.3);
    const z = SHAFT.z + Math.sin(a) * (SHAFT.r - 0.3);
    lit.push([x, z, x + Math.cos(a) * 0.05, z + Math.sin(a) * 0.05, H + 2, 0.5, SHAFT.top - H - 4]);
  }
  lit.push([SHAFT.x - SHAFT.r + 1, SHAFT.z, SHAFT.x + SHAFT.r - 1, SHAFT.z, SHAFT.top - 0.4, 1.6, 0.3]);
  const strips = makeStrips(lit, '#e8fff4', 2.2);
  group.add(strips);
  keep(strips.geometry);
  keep(strips.material);
  // the daylight falling down the shaft onto the hatch
  // (dust in a beam: thick seen through its middle, nothing at its edge)
  const ray = new THREE.Mesh(
    keep(new THREE.CylinderGeometry(6, 11, SHAFT.top, 32, 1, true)),
    keep(
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color('#dff4ff').multiplyScalar(0.13) } },
        vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vUp; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; vUp = uv.y; gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying float vUp; void main() { float through = pow(abs(dot(normalize(vN), normalize(vV))), 2.2); gl_FragColor = vec4(uColor * through * (0.45 + 0.55 * vUp), 1.0); }',
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    ),
  );
  ray.position.set(SHAFT.x, SHAFT.top / 2, SHAFT.z);
  ray.renderOrder = 2;
  group.add(ray);
  // light lying on the floor: under the lamps, the shaft, the screens, each bridge, the bay
  const pools = makePools([
    ...lamps.map((l) => [l.position.x, 0, 30, '#dff8ee', 0.1]),
    [SHAFT.x, SHAFT.z, 15, '#dff4ff', 0.14],
    [0, B.minZ + 12, 24, '#5dff9a', 0.16],
    [B.maxX - 14, 0, 20, '#5dff9a', 0.2],
    [bc.x + 6, bc.z, 16, '#3fd2ff', 0.2],
    [54, -26, 18, '#ffd9a0', 0.14],
  ]);
  group.add(pools.mesh);

  // Teletraan-1's screens over the console
  const tele = screens(S.screens.w, S.screens.h);
  const screen = new THREE.Mesh(keep(new THREE.PlaneGeometry(S.screens.w, S.screens.h)), keep(new THREE.MeshBasicMaterial({ map: tele.tex, toneMapped: false, color: new THREE.Color(1.6, 1.6, 1.6) })));
  screen.position.set(S.screens.x, sy, B.minZ + 0.3);
  group.add(screen);
  own.push(tele.tex);

  // the ground bridge's vortex in its rings, the space bridge's in its frame
  const green = { uTime: { value: 0 }, uColor: { value: new THREE.Color('#5dff9a') } };
  const blue = { uTime: { value: 0 }, uColor: { value: new THREE.Color('#3fd2ff') } };
  const vortexMat = (u) => keep(new THREE.ShaderMaterial({ uniforms: u, vertexShader: VORTEX_VERT, fragmentShader: VORTEX, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  const tunnel = new THREE.Mesh(keep(new THREE.CircleGeometry(Math.min(tw, th) / 2 - 1, 64)), vortexMat(green));
  tunnel.position.set(B.maxX - 0.5, th / 2, 0);
  tunnel.rotation.y = -Math.PI / 2;
  group.add(tunnel);
  const portal = new THREE.Mesh(keep(new THREE.CircleGeometry(8.4, 48)), vortexMat(blue));
  portal.position.set(bc.x, 10, bc.z);
  portal.rotation.y = Math.PI / 2;
  group.add(portal);
  const glowG = new THREE.PointLight('#5dff9a', 1480, 50, 2);
  glowG.position.set(B.maxX - 8, th / 2, 0);

  // Bumblebee's car and Bulkhead's truck, in the bay where they're parked
  for (const p of area.stage.parked ?? [])
    makeThing(p.kind).then((m) => {
      m.position.set(p.x, 0, p.z);
      m.rotation.y = p.yaw;
      group.add(m);
    });

  let last = -1;
  return {
    group,
    lamps: [...lamps, screenGlow, bay, glowG],
    update(t) {
      green.uTime.value = t;
      blue.uTime.value = t;
      // the screens redrawn a few times a second
      if (t - last > 0.15) {
        last = t;
        tele.draw(t);
      }
      lamps[1].intensity = LAMP * (0.97 + 0.03 * Math.sin(t * 40));
    },
    dispose() {
      for (const x of own) x.dispose?.();
      pools.dispose();
      lib.dispose();
    },
  };
}
