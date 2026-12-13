// The Herpson, inside (../scene.js's AREA_BUILDERS; through its glass door on
// the town's shop row, ../town/herpson.js): screen two, a tall dark hall in
// the cinema's purple, its walls hung with pleated cloth between brass
// sconces, a ceiling of small lights; the screen across the north wall in
// its black mask between red curtains; four rows of red seats either side of
// the aisle; the projector's window high in the back wall. Its action
// `reel()` (the seat on the aisle, pressed: ../goals.js's ACTS) dims the
// sconces, throws the projector's beam and runs the reel on the screen (a
// live canvas, as the Smiths' TV is: ./tv.js): the leader, the house's
// titles and the site's own short, ../town/herpson.js's REEL; then the
// lights come back up. Pressed again while it runs, it starts again.
//
// The two moviegoers are the cast's own figures, loaded the first time Morty
// walks in (onEntry), sat in their own clip, or left out if they can't sit.
// Everything stands where ../rules.js's FURNITURE says.

import * as THREE from 'three';
import { AREAS, FURNITURE, LINKS, PEOPLE } from '../rules';
import { at } from '../kit';
import { BOX, PLANE, TAU, ceilings, doorAt, fitText, makeRoom, tiledPaint, wallLine, windowView } from './shell';
import { onEntry, seatOwn } from './people';
import { MOVIEGOERS, REEL_LENGTH, SCREEN, SEAT, SEAT_W, SEAT_X, reelAt } from '../town/herpson';

const A = AREAS.herpson;
const H = 5.6;
const PURPLE = 0x3a2050;
const PURPLE_DARK = 0x24123a;
const RED = 0xa3283a;
const RED_DARK = 0x6a1626;
const BRASS = 0xd8b25a;
const SIT = { hips: 0.48 };
const DIM = 0.18; // (the sconces while the reel runs, of their whole light)

export async function buildHerpson(kit) {
  const R = makeRoom(kit, 'herpson');
  const m = kit.mats;
  // (the town, seen through the way out's glass)
  R.cell('doorglass', 64, 128, windowView(29, { house: true }));

  // ── the floor, the ceiling, the walls ──
  const floor = tiledPaint(m, 'c137-herpson-carpet', 128, 1.4, (g, w, h) => {
    g.fillStyle = '#4a1430';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#7a2a48';
    g.lineWidth = 3;
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        g.beginPath();
        g.arc(i * 32 + 16, j * 32 + 16, 9, 0, TAU);
        g.stroke();
      }
    g.fillStyle = '#d8b25a';
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.fillRect(i * 32 + 15, j * 32 + 15, 2, 2);
  });
  R.tiled.add(BOX, floor, at((A.x0 + A.x1) / 2, -0.05, (A.z0 + A.z1) / 2, 0, A.x1 - A.x0 + 0.4, 0.1, A.z1 - A.z0 + 0.4));
  ceilings(R, [[A.x0 - 0.2, A.x1 + 0.2, A.z0 - 0.2, A.z1 + 0.2]], H, 0x1a0e26);
  const F = R.fixed;
  const wall = { color: PURPLE, dado: [1.1, PURPLE_DARK], skirt: 0x140a1e, crown: BRASS, h: H };
  const exit = LINKS.find((l) => l.id === 'herpson-exit');
  // the back wall, south: the way out, and the projector's window high over it
  wallLine(R, F, [A.x0 - 0.2, A.z1], [A.x1 + 0.2, A.z1], { ...wall, into: [0, -1] }, [doorAt(exit.x, { w: 1.4, color: 0x9cc6d8, trim: BRASS, glass: 'doorglass', panels: false })]);
  wallLine(R, F, [A.x0 - 0.2, A.z0], [A.x1 + 0.2, A.z0], { ...wall, into: [0, 1] });
  wallLine(R, F, [A.x0, A.z0 - 0.2], [A.x0, A.z1 + 0.2], { ...wall, into: [1, 0] });
  wallLine(R, F, [A.x1, A.z0 - 0.2], [A.x1, A.z1 + 0.2], { ...wall, into: [-1, 0] });
  const booth = { x: exit.x + 3.2, y: 4.3, z: A.z1 - 0.1 };
  R.fixed(booth.x, booth.z, Math.PI).box(0x0e0a14, 0, booth.y - 0.4, 0.02, 1.1, 0.8, 0.04).box(BRASS, 0, booth.y - 0.45, 0.03, 1.2, 0.05, 0.05);

  // pleated cloth down the side walls, a sconce between each panel
  const sconces = [];
  for (const [x, turn] of [
    [A.x0, Math.PI / 2],
    [A.x1, -Math.PI / 2],
  ]) {
    const f = R.fixed(x, 0, turn);
    for (let z = A.z0 + 1.5; z < A.z1 - 1; z += 3) {
      const u = turn > 0 ? -z : z;
      for (let k = 0; k < 6; k++) f.box(k % 2 ? 0x4a2a64 : 0x40225a, u - 1 + k * 0.4, 1.1, 0.05 + (k % 2) * 0.03, 0.4, H - 1.6, 0.04);
      f.box(BRASS, u + 1.5, 2.6, 0.06, 0.12, 0.5, 0.1);
      sconces.push(f.mat(u + 1.5, 3.0, 0.16, 0, 0.32, 0.42, 0.18));
    }
  }
  // the ceiling's small lights
  const top = R.frame(0, 0, 0, { list: 'fixed' });
  for (let x = A.x0 + 1.5; x < A.x1; x += 2.4) for (let z = A.z0 + 1.6; z < A.z1; z += 2.2) top.glow(BOX, 0xfff0c8, 1.1, x, H - 0.02, z, 0, 0.07, 0.02, 0.07);

  // ── the screen in its mask, between the curtains ──
  const sw = R.fixed(SCREEN.x, A.z0, 0);
  sw.box(0x050407, 0, SCREEN.y - 0.25, 0.04, SCREEN.w + 0.8, SCREEN.h + 0.5, 0.05);
  for (const s of [-1, 1]) {
    const u = s * (SCREEN.w / 2 + 1.25);
    for (let k = 0; k < 7; k++) sw.box(k % 2 ? RED : RED_DARK, u - 0.9 + k * 0.3, 0, 0.12 + (k % 2) * 0.06, 0.3, H - 0.3, 0.1);
    sw.box(BRASS, u, H - 0.45, 0.2, 2.2, 0.14, 0.14);
  }
  sw.box(RED_DARK, 0, H - 0.7, 0.18, SCREEN.w + 4.6, 0.7, 0.14);
  const screen = reelScreen(R);

  // ── the seats: each row's blocks, and Morty's on the aisle ──
  for (const it of FURNITURE.filter((f) => f.area === 'herpson' && f.kind === 'hp-seats')) {
    const n = Math.round(it.w / SEAT_W);
    for (let i = 0; i < n; i++) seatAt(R, it.x - it.w / 2 + SEAT_W * (i + 0.5), it.z);
  }
  seatAt(R, SEAT.x, SEAT.z);
  // (and the aisle's lights, low along the rows' ends)
  for (const z of new Set(FURNITURE.filter((f) => f.kind === 'hp-seats').map((f) => f.z))) for (const x of [SEAT_X.west[0], SEAT_X.east[0]]) top.glow(BOX, 0xffd88a, 1.3, x + Math.sign(SCREEN.x - x) * 0.45, 0.12, z + 0.3, 0, 0.06, 0.05, 0.06);

  // ── the sconces (their own mesh, to be dimmed) and the projector's beam ──
  const lamp = R.own(new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe0a0).multiplyScalar(1.6) }));
  const lamps = new THREE.InstancedMesh(BOX, lamp, sconces.length);
  sconces.forEach((mx, i) => lamps.setMatrixAt(i, mx));
  R.add(lamps, { ink: false });
  const beam = projectorBeam(R, booth);

  // ── the moviegoers, once he's first in ──
  onEntry(R, () => {
    const p = Promise.all(PEOPLE.filter((p) => p.area === 'herpson' && p.sits).map((p) => seatOwn(R, p.who, { x: p.x, z: p.z, face: p.face, id: p.id }, { h: MOVIEGOERS[p.who] ?? 1.8, seatY: SIT.hips }))).catch(() => {});
    kit.track?.(p);
  });

  // ── the reel ──
  let asked = false;
  let from = null; // (the time it started, while it runs)
  let lit = 1;
  const full = lamp.color.clone();
  const update = (t, dt) => {
    if (asked) from = t;
    asked = false;
    if (from != null && t - from > REEL_LENGTH) from = null;
    const on = from != null;
    screen.draw(on ? reelAt(t - from) : null, t);
    lit += ((on ? DIM : 1) - lit) * Math.min(1, dt * 2.5);
    lamp.color.copy(full).multiplyScalar(lit);
    beam.set(on ? 1 - (lit - DIM) / (1 - DIM) : 0, t);
  };
  const built = R.build({ light: { sun: [0xffe8d0, 0.35], hemi: [0xe8d8ff, 0x3a1a40, 1.5], fog: null, background: 0x0a0610 }, update });
  return {
    ...built,
    actions: {
      // the seat on the aisle, sat in: the reel runs (from the start, if it was running)
      reel: () => (asked = true),
      playing: () => from != null,
    },
  };
}

// a seat: its frame, the red cushion and back, an arm either side
function seatAt(R, x, z) {
  const f = R.frame(x, z, 0);
  f.box(0x1a1218, 0, 0, 0, SEAT_W - 0.1, 0.36, 0.5);
  f.box(RED, 0, 0.36, -0.02, SEAT_W - 0.14, 0.12, 0.5);
  f.box(RED, 0, 0.42, 0.26, SEAT_W - 0.14, 0.6, 0.12, 0, -0.12);
  f.box(RED_DARK, 0, 0.98, 0.31, SEAT_W - 0.16, 0.06, 0.13);
  for (const s of [-1, 1]) f.box(0x1a1218, s * (SEAT_W / 2 - 0.03), 0, 0, 0.06, 0.62, 0.52);
}

// the projector's beam: a long pale cone from its window to the screen, drawn
// only while the reel runs, flickering a little as a film's light does
function projectorBeam(R, booth) {
  const to = new THREE.Vector3(SCREEN.x, SCREEN.y + SCREEN.h / 2, SCREEN.z);
  const from = new THREE.Vector3(booth.x, booth.y - 0.1, booth.z - 0.1);
  const len = from.distanceTo(to);
  // (stopped short of the screen, and faded along its length, brightest at
  // the projector: added light, so it never greys the picture it throws)
  const geo = R.own(new THREE.CylinderGeometry(SCREEN.h * 0.36, 0.12, len * 0.94, 20, 6, true));
  geo.translate(0, (len * 0.94) / 2, 0);
  const ys = geo.getAttribute('position');
  const fade = new Float32Array(ys.count * 3);
  for (let i = 0; i < ys.count; i++) fade.fill(Math.max(0, 1 - ys.getY(i) / (len * 0.94)) ** 1.5, i * 3, i * 3 + 3);
  geo.setAttribute('color', new THREE.BufferAttribute(fade, 3));
  geo.rotateX(Math.PI / 2);
  const mat = R.own(new THREE.MeshBasicMaterial({ color: 0xcfe0ff, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const cone = new THREE.Mesh(geo, mat);
  cone.position.copy(from);
  cone.lookAt(to);
  cone.visible = false;
  R.add(cone, { ink: false });
  return {
    set(k, t) {
      cone.visible = k > 0.01;
      mat.opacity = k * (0.16 + 0.03 * Math.sin(t * 37) * Math.sin(t * 13));
    },
  };
}

// the screen: a live canvas, redrawn a dozen times a second while the reel
// runs; between showings, the house's card
function reelScreen(R) {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 160;
  const g = c.getContext('2d');
  const tex = R.own(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  const mat = R.own(new THREE.MeshBasicMaterial({ map: tex }));
  const mesh = new THREE.Mesh(PLANE, mat);
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(at(SCREEN.x, SCREEN.y + SCREEN.h / 2, SCREEN.z + 0.03, 0, SCREEN.w, SCREEN.h, 1));
  R.add(mesh, { ink: false });
  let next = 0;
  let idle = false;
  return {
    draw(shot, t) {
      if (!shot) {
        if (idle) return;
        idle = true;
        card(g, c.width, c.height);
        mat.color.setScalar(0.55);
        tex.needsUpdate = true;
        return;
      }
      idle = false;
      if (t < next) return;
      next = t + 1 / 12;
      mat.color.setScalar(1);
      frame(g, c.width, c.height, shot, t);
      tex.needsUpdate = true;
    },
  };
}

// between showings: the house's card, lit low
function card(g, w, h) {
  g.fillStyle = '#d8d4e4';
  g.fillRect(0, 0, w, h);
  fitText(g, 'THE HERPSON · SCREEN TWO', w / 2, h * 0.38, w - 40, 26, { color: '#3a2050' });
  fitText(g, 'Take a seat. The reel runs when you do.', w / 2, h * 0.62, w - 60, 15, { color: '#5a4a6a' });
}

// one frame of the reel: every shot the site's own
function frame(g, w, h, { id, k }, t) {
  const cx = w / 2;
  const cy = h / 2;
  if (id.startsWith('leader')) {
    // the leader: a sweep round a ring, its number in the middle
    g.fillStyle = '#c8c4b8';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#9a968a';
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, h, -Math.PI / 2, -Math.PI / 2 + k * TAU);
    g.closePath();
    g.fill();
    g.strokeStyle = '#2a2824';
    g.lineWidth = 3;
    for (const r of [h * 0.36, h * 0.42]) {
      g.beginPath();
      g.arc(cx, cy, r, 0, TAU);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(0, cy);
    g.lineTo(w, cy);
    g.moveTo(cx, 0);
    g.lineTo(cx, h);
    g.stroke();
    fitText(g, id.slice(6), cx, cy + 4, 80, 70, { color: '#1a1814' });
  } else if (id === 'presents' || id === 'title' || id === 'end') {
    g.fillStyle = '#120a18';
    g.fillRect(0, 0, w, h);
    const fade = Math.min(1, k * 4, (1 - k) * 4);
    g.globalAlpha = fade;
    if (id === 'presents') {
      fitText(g, 'THE HERPSON', cx, cy - 14, w - 80, 34, { color: '#ffd84a' });
      fitText(g, 'proudly presents', cx, cy + 22, w - 120, 16, { color: '#e8dcc8' });
    } else if (id === 'title') {
      fitText(g, 'THE PLUMBUS', cx, cy - 18, w - 60, 40, { color: '#f2a8c0' });
      fitText(g, 'THAT GOT AWAY', cx, cy + 24, w - 60, 30, { color: '#f2a8c0' });
    } else fitText(g, 'THE END', cx, cy, w - 80, 44, { color: '#e8dcc8' });
    g.globalAlpha = 1;
  } else {
    // the short: a field under a big sky; a plumbus hops off, a farmer after it
    g.fillStyle = '#8fd0e8';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#6ab04a';
    g.fillRect(0, h * 0.68, w, h * 0.32);
    g.fillStyle = '#f6f2ea';
    for (let i = 0; i < 3; i++) {
      const x = ((i * 150 + t * 8) % (w + 80)) - 40;
      g.beginPath();
      g.ellipse(x, 26 + i * 12, 30, 10, 0, 0, TAU);
      g.fill();
    }
    const ground = h * 0.7;
    const hop = Math.abs(Math.sin(t * 7)) * 22;
    const run = id === 'field' ? 0.15 + k * 0.1 : id === 'chase' ? 0.25 + k * 0.5 : 0.75 + k * 0.4;
    const px = run * w;
    plumbus(g, px, ground - hop);
    if (id !== 'field') farmer(g, px - (id === 'chase' ? 90 - k * 20 : 70 + k * 120), ground, t);
    if (id === 'away') fitText(g, 'and it was never seen again', cx, h * 0.86, w - 80, 14, { color: '#1a3a14' });
  }
  // the film's grain: a scratch now and then, and the frame's flicker
  g.fillStyle = 'rgba(0,0,0,0.06)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  if (Math.sin(t * 23) > 0.7) {
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect((Math.sin(t * 91) * 0.5 + 0.5) * w, 0, 1, h);
  }
}

function plumbus(g, x, y) {
  g.save();
  g.translate(x, y);
  g.lineWidth = 2;
  g.strokeStyle = '#3a1a24';
  g.fillStyle = '#f2a8c0';
  g.beginPath();
  g.ellipse(0, -14, 10, 16, 0, 0, TAU);
  g.fill();
  g.stroke();
  g.fillStyle = '#c8708a';
  g.beginPath();
  g.ellipse(8, -26, 6, 5, 0.4, 0, TAU);
  g.fill();
  g.stroke();
  g.fillStyle = '#e8c8a0';
  g.fillRect(-3, -2, 6, 6);
  g.restore();
}

function farmer(g, x, y, t) {
  g.save();
  g.translate(x, y);
  g.lineWidth = 2;
  g.strokeStyle = '#1a1210';
  const step = Math.sin(t * 12) * 6;
  g.beginPath();
  g.moveTo(0, -18);
  g.lineTo(-5 + step, 0);
  g.moveTo(0, -18);
  g.lineTo(5 - step, 0);
  g.stroke();
  g.fillStyle = '#3a6ab8';
  g.fillRect(-7, -36, 14, 19);
  g.fillStyle = '#f0c8a0';
  g.beginPath();
  g.arc(0, -42, 6, 0, TAU);
  g.fill();
  g.fillStyle = '#c8a040';
  g.fillRect(-9, -49, 18, 4);
  g.restore();
}
