// The Projects station’s exhibits: what stands in each bay and on the deck,
// their live screens and each room’s lamps. The owner’s reference station’s
// exhibits.js, converted one for one onto the site’s kit.

import * as THREE from 'three';
import { makeCanvas } from '../../../../../lib/canvas';
import { createBuilder, mesh, glow, screenMat, boxGeo, hot, TAU, clamp, smooth, canvasTex, wrapText, FONT_D, FONT_M, seeded } from '../../../../../lib/three/built/kit';
import { BAYS } from './world';
import { STOPS, ROLES, DECK_C, rolePos } from './data';

const stop = (id) => STOPS.find((s) => s.id === id);

// ── shared pieces ──
function exGroup(ctx, key) {
  const B = BAYS[key],
    Z = ctx.zones[key],
    g = new THREE.Group(),
    zc = B.front ? 0.7 : 23.3;
  g.position.set(B.cx, 0, zc);
  g.rotation.y = B.front ? 0 : Math.PI;
  Z.group.add(g);
  g.userData.W = (x, y, z) => (B.front ? [B.cx + x, y, zc + z] : [B.cx - x, y, zc - z]);
  ctx.noProbe.push(g);
  return g;
}
// Canvas that redraws at a fixed rate while its zone is live.
function live(Z, w, h, fps, draw, nearest = false) {
  const c = makeCanvas(w, h);
  const x = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (nearest) {
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
  } else tex.anisotropy = 4;
  let last = -9;
  draw(x, w, h, 0);
  Z.tick.push((t) => {
    if (t - last < (Z.slow || 1) / fps) return;
    last = t;
    draw(x, w, h, t);
    tex.needsUpdate = true;
  });
  return tex;
}
function drawPlaque(c, w, h, info) {
  c.fillStyle = '#060a0f';
  c.fillRect(0, 0, w, h);
  c.fillStyle = info.accent;
  c.fillRect(0, 0, w, 12);
  c.fillRect(56, 150, 8, 118);
  c.fillStyle = info.accent;
  c.font = `500 30px ${FONT_M}`;
  c.fillText(info.kicker.toUpperCase(), 56, 96);
  c.fillStyle = '#f2f6fa';
  c.font = `700 92px ${FONT_D}`;
  let size = 92;
  while (c.measureText(info.title).width > w - 150 && size > 50) {
    size -= 4;
    c.font = `700 ${size}px ${FONT_D}`;
  }
  c.fillText(info.title, 86, 240);
  c.font = `500 30px ${FONT_M}`;
  let x = 56;
  const y0 = 318;
  for (const s of info.stack) {
    const tw = c.measureText(s).width + 28;
    if (x + tw > w - 40) break;
    c.strokeStyle = info.accent;
    c.globalAlpha = 0.7;
    c.lineWidth = 2;
    c.strokeRect(x, y0, tw, 48);
    c.globalAlpha = 1;
    c.fillStyle = '#dfe8f0';
    c.fillText(s, x + 14, y0 + 34);
    x += tw + 12;
  }
  c.fillStyle = '#c6d2de';
  c.font = `500 35px ${FONT_D}`;
  let y = 440;
  for (const l of info.lines) {
    c.fillStyle = info.accent;
    c.fillRect(56, y - 22, 12, 12);
    c.fillStyle = '#c6d2de';
    y = wrapText(c, l, 88, y, w - 150, 46) + 20;
  }
}
function totem(ctx, parent, info, x, z, ry, w = 2.5) {
  const L = ctx.L,
    lines = info.lines.reduce((n, l) => n + Math.ceil(l.length / 46), 0),
    ch = Math.max(640, 470 + lines * 46 + info.lines.length * 20),
    h = (w * ch) / 1024;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  parent.add(g);
  mesh(g, boxGeo(w + 0.12, h + 0.12, 0.07), L.blackMetal, 0, 0.95 + h / 2, 0);
  for (const s of [-1, 1]) mesh(g, boxGeo(0.07, 0.95, 0.07), L.steel, s * (w / 2 - 0.25), 0.475, 0);
  mesh(g, boxGeo(w * 0.85, 0.04, 0.5), L.brushedDark, 0, 0.02, 0);
  mesh(g, new THREE.BoxGeometry(w + 0.12, 0.03, 0.03), glow(info.accent, 3), 0, 0.93, 0.03);
  const s = mesh(
    g,
    new THREE.PlaneGeometry(w, h),
    screenMat(
      canvasTex(1024, ch, (c) => drawPlaque(c, 1024, ch, info)),
      1.25,
      { transparent: false, side: THREE.FrontSide },
    ),
    0,
    0.95 + h / 2,
    0.04,
  );
  s.material.depthWrite = true;
  return g;
}
function plinth(b, L, accent, r, h, x, z) {
  b.cyl(L.brushedDark, r, h, x, h / 2, z, { seg: 64, tile: 1 });
  b.cyl(L.blackGloss, r - 0.12, 0.02, x, h + 0.005, z, { seg: 64 });
  b.cyl(glow(accent, 3), r + 0.012, 0.035, x, h * 0.55, z, { seg: 64, open: true });
}
function standScreen(ctx, parent, tex, w, h, x, y, z, ry, accent) {
  const L = ctx.L,
    g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  parent.add(g);
  mesh(g, boxGeo(w + 0.14, h + 0.14, 0.08), L.blackMetal, 0, y, 0);
  mesh(g, boxGeo(0.12, y - h / 2, 0.12), L.brushedDark, 0, (y - h / 2) / 2, -0.05);
  mesh(g, new THREE.CylinderGeometry(0.5, 0.56, 0.06, 32), L.brushedDark, 0, 0.03, -0.05);
  mesh(g, new THREE.BoxGeometry(w + 0.14, 0.03, 0.03), glow(accent, 3), 0, y - h / 2 - 0.09, 0.03);
  const s = mesh(g, new THREE.PlaneGeometry(w, h), screenMat(tex, 1.3, { transparent: false, side: THREE.FrontSide }), 0, y, 0.045);
  s.material.depthWrite = true;
  return g;
}
const holo = (ctx, parent, tex, w, h, x, y, z, ry = 0, boost = 1.5) => {
  const m = mesh(parent, new THREE.PlaneGeometry(w, h), screenMat(tex, boost), x, y, z, { ry });
  ctx.noAO.push(m);
  return m;
};
const rig = (g, spots, points = []) => ({
  spots: spots.map((s) => ({ ...s, p: g.userData.W(...s.p), t: g.userData.W(...s.t) })),
  points: points.map((p) => ({ ...p, p: g.userData.W(...p.p) })),
});

// ── Bay A: Game Boy emulator ──
const F35 = {
  A: [2, 5, 7, 5, 5],
  B: [6, 5, 6, 5, 6],
  C: [3, 4, 4, 4, 3],
  D: [6, 5, 5, 5, 6],
  E: [7, 4, 6, 4, 7],
  F: [7, 4, 6, 4, 4],
  G: [3, 4, 5, 5, 3],
  H: [5, 5, 7, 5, 5],
  I: [7, 2, 2, 2, 7],
  J: [1, 1, 1, 5, 2],
  K: [5, 5, 6, 5, 5],
  L: [4, 4, 4, 4, 7],
  M: [5, 7, 7, 5, 5],
  N: [6, 5, 5, 5, 5],
  O: [2, 5, 5, 5, 2],
  P: [6, 5, 6, 4, 4],
  Q: [2, 5, 5, 6, 3],
  R: [6, 5, 6, 5, 5],
  S: [3, 4, 2, 1, 6],
  T: [7, 2, 2, 2, 2],
  U: [5, 5, 5, 5, 7],
  V: [5, 5, 5, 5, 2],
  W: [5, 5, 7, 7, 5],
  X: [5, 5, 2, 5, 5],
  Y: [5, 5, 2, 2, 2],
  Z: [7, 1, 2, 4, 7],
  0: [7, 5, 5, 5, 7],
  1: [2, 6, 2, 2, 7],
  2: [6, 1, 2, 4, 7],
  3: [6, 1, 2, 1, 6],
  4: [5, 5, 7, 1, 1],
  5: [7, 4, 6, 1, 6],
  6: [3, 4, 6, 5, 2],
  7: [7, 1, 2, 2, 2],
  8: [2, 5, 2, 5, 2],
  9: [2, 5, 3, 1, 6],
  ':': [0, 2, 0, 2, 0],
  '.': [0, 0, 0, 0, 2],
  _: [0, 0, 0, 0, 7],
  '-': [0, 0, 7, 0, 0],
  '/': [1, 1, 2, 4, 4],
};
function px(c, s, x, y, sc = 1) {
  for (const ch of s.toUpperCase()) {
    const g = F35[ch];
    if (g) for (let r = 0; r < 5; r++) for (let k = 0; k < 3; k++) if (g[r] & (4 >> k)) c.fillRect(x + k * sc, y + r * sc, sc, sc);
    x += 4 * sc;
  }
}
const GBP = ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'];
const GB = { play: false, last: -99, t0: 0, jumpT: -9, hitT: -9, score: 0, best: 0, prevX: 200 };
function gbPress(t) {
  if (!GB.play) {
    GB.play = true;
    GB.t0 = t;
    GB.score = 0;
    GB.prevX = 200;
    GB.hitT = -9;
    GB.last = t;
    return 'You have the controls. Press A again to jump the blocks.';
  }
  GB.last = t;
  if (t - GB.jumpT > 0.6) GB.jumpT = t;
}
function drawGB(c, w, h, t) {
  if (GB.play && t - GB.last > 16) GB.play = false;
  const T = GB.play ? 12 + (t - GB.t0) : t % 26;
  c.fillStyle = GBP[3];
  c.fillRect(0, 0, 160, 144);
  c.fillStyle = GBP[0];
  if (T < 3.2) {
    const y = Math.min(62, T * 34 - 10);
    px(c, 'DMG-EMU', 52, y, 2);
    if (T > 2.2) px(c, 'C++ / SDL3', 60, 84);
  } else if (T < 12) {
    px(c, 'CPU_INSTRS', 4, 6);
    const n = Math.min(11, Math.floor((T - 3.6) / 0.55));
    for (let i = 0; i < n; i++) px(c, String(i + 1).padStart(2, '0') + ':OK', 4 + (i % 3) * 50, 24 + Math.floor(i / 3) * 12);
    if (n < 11 && Math.floor(T * 4) % 2) c.fillRect(4 + (n % 3) * 50, 24 + Math.floor(n / 3) * 12, 3, 5);
    if (T > 10) {
      px(c, 'PASSED ALL TESTS', 4, 86);
      px(c, '500+ OPCODES', 4, 100);
    }
  } else {
    const s = (T - 12) * 44;
    c.fillStyle = GBP[2];
    for (let i = 0; i < 5; i++) {
      const x = ((((i * 56 - s * 0.25) % 280) + 280) % 280) - 60;
      c.beginPath();
      c.moveTo(x, 112);
      c.lineTo(x + 34, 66 + (i % 2) * 12);
      c.lineTo(x + 68, 112);
      c.fill();
    }
    c.fillStyle = GBP[1];
    for (let i = 0; i < 6; i++) {
      const x = ((((i * 43 - s * 0.5) % 258) + 258) % 258) - 40;
      c.fillRect(x, 96 - (i % 3) * 6, 22, 16 + (i % 3) * 6);
    }
    c.fillStyle = GBP[0];
    c.fillRect(0, 112, 160, 32);
    c.fillStyle = GBP[2];
    for (let x = -(s % 16); x < 160; x += 16) {
      c.fillRect(x, 116, 8, 2);
      c.fillRect(x + 8, 126, 8, 2);
    }
    const ph = (s % 96) / 96,
      obX = 160 - ph * 190;
    let jump = Math.max(0, Math.sin(clamp((ph - 0.5) / 0.34, 0, 1) * Math.PI)) * 30;
    if (GB.play) {
      const j = (t - GB.jumpT) / 0.6;
      jump = j >= 0 && j < 1 ? Math.sin(j * Math.PI) * 32 : 0;
      if (obX < 47 && obX + 10 > 37 && jump < 12 && t - GB.hitT > 1.2) {
        GB.hitT = t;
        GB.score = 0;
      }
      if (GB.prevX >= 26 && obX < 26 && t - GB.hitT > 1.2) {
        GB.score++;
        GB.best = Math.max(GB.best, GB.score);
      }
      GB.prevX = obX;
    }
    const py = 96 - jump;
    c.fillStyle = GBP[0];
    c.fillRect(obX, 100, 10, 12);
    c.fillRect(obX + 2, 94, 6, 6);
    c.fillRect(36, py, 12, 12);
    c.fillRect(38, py - 6, 8, 6);
    c.fillStyle = GBP[3];
    c.fillRect(43, py - 4, 2, 2);
    c.fillStyle = GBP[0];
    const leg = Math.floor(s / 6) % 2;
    c.fillRect(36 + leg * 6, py + 12, 4, 4);
    c.fillStyle = GBP[2];
    c.fillRect((((300 - s * 0.7) % 200) + 200) % 200, 60, 6, 6);
    c.fillStyle = GBP[0];
    px(c, '60 FPS', 132, 4);
    if (GB.play) {
      px(c, 'JUMPS ' + String(GB.score).padStart(2, '0') + '  BEST ' + String(GB.best).padStart(2, '0'), 4, 4);
      px(c, t - GB.hitT < 1.2 ? 'OUCH' : 'A = JUMP', 4, 14);
      if (t - GB.hitT < 0.5 && Math.floor(t * 14) % 2) {
        c.globalCompositeOperation = 'difference';
        c.fillStyle = '#9bbc0f';
        c.fillRect(0, 0, 160, 144);
        c.globalCompositeOperation = 'source-over';
      }
    } else px(c, 'SCORE ' + String(Math.floor(s / 4)).padStart(4, '0'), 4, 4);
  }
}
const ILLEGAL = new Set([0xd3, 0xdb, 0xdd, 0xe3, 0xe4, 0xeb, 0xec, 0xed, 0xf4, 0xfc, 0xfd]);
function drawOpcodes(c, w, h, t) {
  c.fillStyle = '#060a0f';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#9bbc0f';
  c.fillRect(0, 0, w, 10);
  c.font = `500 30px ${FONT_M}`;
  c.fillText('LR35902 OPCODE MATRIX', 40, 70);
  const cur = Math.floor((t * 46) % 600),
    cs = 27;
  for (let tb = 0; tb < 2; tb++) {
    const ox = 40 + tb * 492,
      oy = 150;
    c.fillStyle = '#c6d2de';
    c.font = `500 24px ${FONT_M}`;
    c.fillText(tb ? 'CB PREFIX  00..FF' : 'BASE  00..FF', ox, oy - 22);
    for (let i = 0; i < 256; i++) {
      const x = ox + (i % 16) * (cs + 2),
        y = oy + Math.floor(i / 16) * (cs + 2),
        idx = tb * 256 + i,
        ill = !tb && ILLEGAL.has(i);
      c.fillStyle = ill ? '#1a1f26' : idx === cur ? '#f4ffd0' : idx < cur ? '#8bac0f' : '#22331c';
      c.fillRect(x, y, cs, cs);
      if (ill) {
        c.strokeStyle = '#3a4350';
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(x, y + cs);
        c.lineTo(x + cs, y);
        c.stroke();
      }
    }
  }
  const done = Math.min(501, Math.max(0, cur - [...ILLEGAL].filter((i) => i < cur).length));
  c.fillStyle = '#f2f6fa';
  c.font = `700 64px ${FONT_D}`;
  c.fillText(`${done} / 501`, 40, 700);
  c.fillStyle = '#9fb3c6';
  c.font = `500 28px ${FONT_M}`;
  c.fillText('245 base + 256 CB  ·  Blargg cpu_instrs: passed', 330, 694);
}
function drawPPU(c, w, h, t, gb) {
  c.fillStyle = '#060a0f';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#9bbc0f';
  c.fillRect(0, 0, w, 10);
  c.font = `500 30px ${FONT_M}`;
  c.fillText('SCANLINE PPU', 40, 70);
  const ly = Math.floor((t * 60) % 154),
    sx = 40,
    sy = 110,
    sc = 3.4;
  c.imageSmoothingEnabled = false;
  c.drawImage(gb, sx, sy, 160 * sc, 144 * sc);
  if (ly < 144) {
    c.fillStyle = 'rgba(6,10,15,.72)';
    c.fillRect(sx, sy + (ly + 1) * sc, 160 * sc, (143 - ly) * sc);
    c.fillStyle = '#f4ffd0';
    c.fillRect(sx - 8, sy + ly * sc, 160 * sc + 16, sc);
  }
  c.strokeStyle = '#3a4350';
  c.lineWidth = 2;
  c.strokeRect(sx - 1, sy - 1, 160 * sc + 2, 144 * sc + 2);
  const x0 = 640,
    bw = 340;
  c.fillStyle = '#c6d2de';
  c.font = `500 24px ${FONT_M}`;
  c.fillText('ONE LINE = 456 DOTS', x0, 140);
  const modes = [
    ['MODE 2  OAM SCAN', 80, '#306230'],
    ['MODE 3  DRAW', 172, '#8bac0f'],
    ['MODE 0  HBLANK', 204, '#22331c'],
  ];
  let y = 170;
  const dot = (t * 60 * 456) % 456;
  let acc = 0;
  for (const [n, d, col] of modes) {
    c.fillStyle = col;
    c.fillRect(x0, y, (bw * d) / 204, 44);
    c.fillStyle = '#f2f6fa';
    c.font = `500 22px ${FONT_M}`;
    c.fillText(n, x0, y + 74);
    if (ly < 144 && dot >= acc && dot < acc + d) {
      c.strokeStyle = '#f4ffd0';
      c.lineWidth = 4;
      c.strokeRect(x0 - 4, y - 4, (bw * d) / 204 + 8, 52);
    }
    acc += d;
    y += 110;
  }
  c.fillStyle = ly >= 144 ? '#ffb454' : '#3a4350';
  c.fillRect(x0, y, bw, 44);
  c.fillStyle = '#f2f6fa';
  c.fillText('MODE 1  VBLANK  LY 144..153', x0, y + 74);
  c.fillStyle = '#f2f6fa';
  c.font = `700 64px ${FONT_D}`;
  c.fillText('LY ' + String(ly).padStart(3, '0'), x0, 690);
  c.fillStyle = '#9fb3c6';
  c.font = `500 28px ${FONT_M}`;
  c.fillText('60 FPS', x0 + 240, 686);
}
export function exGameBoy(ctx) {
  const L = ctx.L,
    Z = ctx.zones.bayA,
    g = exGroup(ctx, 'bayA'),
    b = createBuilder(g),
    A = BAYS.bayA.accent;
  plinth(b, L, A, 2.6, 0.28, 0, -1.2);
  const gb = new THREE.Group();
  gb.position.set(0, 0.28, -1.2);
  gb.rotation.x = -0.1;
  g.add(gb);
  const gbb = createBuilder(gb);
  const body = new THREE.MeshStandardMaterial({
    color: 0xa19d93,
    roughness: 0.58,
    metalness: 0,
    normalMap: ctx.T.micro.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: ctx.T.micro.orm,
  });
  const btn = new THREE.MeshStandardMaterial({ color: 0x7a1f45, roughness: 0.42, metalness: 0 });
  const dk = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.5, metalness: 0 });
  const mid = new THREE.MeshStandardMaterial({ color: 0x6f7278, roughness: 0.55, metalness: 0 });
  gbb.box(L.brushedDark, 1.5, 0.34, 0.9, 0, 0.17, 0);
  gbb.box(body, 2.1, 3.4, 0.62, 0, 2.04, 0, { round: 0.13 });
  gbb.box(dk, 1.74, 1.42, 0.05, 0, 2.86, 0.3, { round: 0.05 });
  gbb.box(glow(0xffb454, 1.6), 1.2, 0.016, 0.01, -0.14, 3.47, 0.327, { cast: false }).box(glow(0x6fd6ff, 1.6), 1.2, 0.016, 0.01, -0.14, 3.43, 0.327, { cast: false });
  gbb.box(dk, 0.64, 0.2, 0.1, -0.52, 1.3, 0.31, { round: 0.03 }).box(dk, 0.2, 0.64, 0.1, -0.52, 1.3, 0.31, { round: 0.03 });
  gbb.cyl(btn, 0.165, 0.1, 0.74, 1.46, 0.32, { rx: Math.PI / 2, seg: 28 }).cyl(btn, 0.165, 0.1, 0.36, 1.24, 0.32, { rx: Math.PI / 2, seg: 28 });
  for (const x of [-0.2, 0.2]) gbb.box(mid, 0.32, 0.085, 0.07, x, 0.76, 0.31, { rz: 0.45, round: 0.03 });
  for (let k = 0; k < 6; k++) gbb.box(dk, 0.05, 0.52, 0.02, 0.42 + k * 0.105, 0.66, 0.312, { rz: 0.5 });
  gbb.box(mid, 1.36, 0.46, 0.2, 0, 3.86, -0.12, { round: 0.03 });
  gbb.geo(glow(0xff3020, 5), new THREE.SphereGeometry(0.028, 12, 8), -0.78, 3.0, 0.33, { cast: false });
  gbb.finish();
  const scr = live(Z, 160, 144, 24, drawGB, true);
  hot(ctx, 'bayA', g, [2.5, 3.9, 1.3], [0, 2.3, -1.15], () => (GB.play ? 'Press A: jump' : 'Play the Game Boy'), gbPress, 11);
  const sm = mesh(gb, new THREE.PlaneGeometry(1.06, 0.954), screenMat(scr, 0.78, { transparent: false, side: THREE.FrontSide }), 0, 2.88, 0.331);
  sm.material.depthWrite = true;
  const lbl = canvasTex(1024, 96, (c, w) => {
    c.fillStyle = '#44474c';
    c.font = `600 54px ${FONT_D}`;
    c.textAlign = 'center';
    c.fillText('DMG EMULATOR  ·  LR35902  ·  SDL3', w / 2, 66);
  });
  mesh(gb, new THREE.PlaneGeometry(1.5, 0.14), new THREE.MeshStandardMaterial({ map: lbl, transparent: true, roughness: 0.6, depthWrite: false }), 0, 2.02, 0.312, { cast: false });
  const cart = canvasTex(512, 160, (c, w, h) => {
    c.fillStyle = '#d9d2c0';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#22331c';
    c.fillRect(0, 0, w, 44);
    c.fillStyle = '#9bbc0f';
    c.font = `600 30px ${FONT_M}`;
    c.fillText('BLARGG TEST ROM', 16, 32);
    c.fillStyle = '#1b1c1f';
    c.font = `700 62px ${FONT_D}`;
    c.fillText('cpu_instrs.gb', 16, 120);
  });
  mesh(gb, new THREE.PlaneGeometry(1.2, 0.34), new THREE.MeshStandardMaterial({ map: cart, roughness: 0.5 }), 0, 3.88, -0.018, { cast: false });
  // side panels
  standScreen(ctx, g, live(Z, 1024, 748, 12, drawOpcodes), 2.7, 1.97, -4.4, 2.25, -1.3, 0.55, A);
  standScreen(
    ctx,
    g,
    live(Z, 1024, 748, 15, (c, w, h, t) => drawPPU(c, w, h, t, scr.image)),
    2.7,
    1.97,
    4.4,
    2.25,
    -1.3,
    -0.55,
    A,
  );
  totem(ctx, g, stop('gameboy'), -5.3, 4.4, 0.75);
  b.finish();
  ctx.blocks.push([...g.userData.W(0, 0, -1.2), 3.0], [...g.userData.W(-4.4, 0, -1.3), 1.3], [...g.userData.W(4.4, 0, -1.3), 1.3], [...g.userData.W(-5.3, 0, 4.4), 1.1]);
  Z.rig = rig(
    g,
    [
      { p: [3, 6, 4.6], t: [0, 2.4, -1.2], c: 0xfff1de, i: 360, a: 0.5, pen: 0.7, d: 16 },
      { p: [-3.4, 6, 2.4], t: [-4.4, 2, -1.3], c: 0xfff1de, i: 240, a: 0.55, pen: 0.8, d: 12 },
      { p: [3.4, 6, 2.4], t: [4.4, 2, -1.3], c: 0xfff1de, i: 240, a: 0.55, pen: 0.8, d: 12 },
      { p: [-3, 6, 5.5], t: [-5.3, 1.6, 4.4], c: 0xfff1de, i: 160, a: 0.6, pen: 0.8, d: 12 },
    ],
    [
      { p: [0, 2.8, 0.6], c: 0xc8e87a, i: 9, d: 7 },
      { p: [0, 5.6, -4], c: 0xdfe9ff, i: 30, d: 12 },
    ],
  );
}

// ── Bay B: open source ──
export function exOpenSource(ctx) {
  const L = ctx.L,
    Z = ctx.zones.bayB,
    g = exGroup(ctx, 'bayB'),
    b = createBuilder(g),
    A = BAYS.bayB.accent;
  plinth(b, L, A, 2.3, 0.28, 0, -1);
  b.cyl(L.brushedDark, 0.46, 1.1, 0, 0.83, -1, { seg: 40, r2: 0.34, tile: 1 }).cyl(glow(A, 4), 0.36, 0.03, 0, 1.4, -1, { seg: 40 });
  const starShape = (ro, ri) => {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 + Math.PI / 2,
        r = i % 2 ? ri : ro;
      s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    s.closePath();
    return s;
  };
  const sg = new THREE.ExtrudeGeometry(starShape(1.25, 0.52), { depth: 0.26, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 4, curveSegments: 1 });
  sg.translate(0, 0, -0.13);
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc35a, metalness: 1, roughness: 0.14, roughnessMap: ctx.T.micro.orm });
  gold.userData.envI = 1.3;
  const star = mesh(g, sg, gold, 0, 3.15, -1);
  const mini = new THREE.ExtrudeGeometry(starShape(0.13, 0.055), { depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, curveSegments: 1 });
  const N = 29,
    inst = new THREE.InstancedMesh(mini, gold, N),
    R = seeded(77),
    orb = [];
  inst.castShadow = true;
  g.add(inst);
  for (let i = 0; i < N; i++) orb.push([1.9 + R() * 0.9, R() * TAU, 2.1 + R() * 2.2, 0.12 + R() * 0.2, R() * TAU]);
  const d = new THREE.Object3D();
  let burst = -9,
    spin = 0,
    swirl = 0,
    starred = false;
  hot(
    ctx,
    'bayB',
    g,
    [2.9, 2.9, 1.6],
    [0, 3.15, -1],
    () => (starred ? 'Spin the star again' : 'Star the repo'),
    (t) => {
      burst = t;
      const first = !starred;
      starred = true;
      return first ? 'Starred. That makes 29K+ and one.' : null;
    },
    11,
  );
  Z.tick.push((t, dt) => {
    const bk = Math.max(0, 1 - (t - burst) / 2.6),
      be = bk * bk;
    spin += dt * (0.35 + be * 11);
    swirl += dt * be * 2.6;
    star.rotation.y = spin;
    star.position.y = 3.15 + Math.sin(t * 0.8) * 0.06;
    star.scale.setScalar(1 + Math.sin(bk * Math.PI) * 0.16);
    for (let i = 0; i < N; i++) {
      const o = orb[i],
        a = o[1] + t * o[3] + swirl;
      d.position.set(Math.cos(a) * o[0], o[2] + Math.sin(t * 0.7 + o[4]) * 0.12, -1 + Math.sin(a) * o[0]);
      d.rotation.set(0, -a + t * 0.9 + o[4], o[4]);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });
  holo(
    ctx,
    g,
    canvasTex(1024, 300, (c, w, h) => {
      c.fillStyle = 'rgba(6,10,15,.78)';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#ffc35a';
      c.fillRect(0, 0, w, 6);
      c.font = `700 150px ${FONT_D}`;
      c.fillText('29K+', 40, 170);
      c.font = `500 46px ${FONT_M}`;
      c.fillStyle = '#f2f6fa';
      c.fillText('stars', 430, 120);
      c.fillStyle = '#c6d2de';
      c.fillText('github/awesome-copilot', 430, 176);
      c.fillStyle = '#9fb3c6';
      c.font = `500 34px ${FONT_M}`;
      c.fillText('contribution merged into the official repo', 40, 256);
    }),
    2.5,
    0.73,
    0,
    1.3,
    1.5,
    0,
    1.4,
  );
  // commit graph sculpture
  const gg = new THREE.Group();
  gg.position.set(-4.3, 0, -1.0);
  gg.rotation.y = 0.5;
  g.add(gg);
  const gb = createBuilder(gg);
  gb.cyl(L.brushedDark, 0.7, 0.1, 0, 0.05, 0, { seg: 40 }).cyl(L.chrome, 0.055, 4.5, 0, 2.3, 0, { seg: 16 });
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.0, 0),
    new THREE.Vector3(0.75, 1.5, 0),
    new THREE.Vector3(1.15, 2.3, 0),
    new THREE.Vector3(1.0, 3.1, 0),
    new THREE.Vector3(0, 3.75, 0),
  ]);
  gb.geo(L.gold, new THREE.TubeGeometry(curve, 60, 0.045, 12), 0, 0, 0);
  for (const y of [0.5, 1.0, 1.7, 2.5, 3.2, 4.3]) gb.geo(glow(0xdfe9f5, 1.3), new THREE.SphereGeometry(0.11, 20, 12), 0, y, 0, { cast: false });
  for (const u of [0.3, 0.55, 0.8]) {
    const p = curve.getPoint(u);
    gb.geo(glow(A, 1.8), new THREE.SphereGeometry(0.1, 20, 12), p.x, p.y, p.z, { cast: false });
  }
  gb.finish();
  const mergeM = new THREE.MeshBasicMaterial({ color: 0x8957e5 }),
    merge = mesh(gg, new THREE.SphereGeometry(0.2, 24, 16), mergeM, 0, 3.75, 0);
  const pulse = mesh(gg, new THREE.SphereGeometry(0.07, 12, 8), glow(0xffffff, 8), 0, 1, 0);
  Z.tick.push((t) => {
    const u = (t * 0.22) % 1.25,
      k = clamp(u, 0, 1);
    curve.getPoint(k, pulse.position);
    pulse.visible = u < 1;
    const f = u > 1 ? 1 - (u - 1) * 4 : 0;
    mergeM.color.setRGB(0.54 * (2.2 + f * 9), 0.34 * (2.2 + f * 9), 0.9 * (2.2 + f * 9));
    merge.scale.setScalar(1 + f * 0.35);
  });
  holo(
    ctx,
    gg,
    canvasTex(512, 200, (c) => {
      c.fillStyle = '#c6d2de';
      c.font = `500 40px ${FONT_M}`;
      c.fillText('main', 20, 50);
      c.fillStyle = '#ffc35a';
      c.fillText('feature branch', 20, 110);
      c.fillStyle = '#b392f0';
      c.fillText('merge', 20, 170);
    }),
    1.3,
    0.5,
    1.25,
    4.3,
    0,
    0,
    1.5,
  );
  // pull request panel
  standScreen(
    ctx,
    g,
    canvasTex(1024, 748, (c, w, h) => {
      c.fillStyle = '#060a0f';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#8957e5';
      c.fillRect(0, 0, w, 10);
      c.font = `500 30px ${FONT_M}`;
      c.fillStyle = '#9fb3c6';
      c.fillText('github/awesome-copilot  ·  pull request', 40, 76);
      c.fillStyle = '#8957e5';
      c.beginPath();
      c.roundRect(40, 110, 200, 62, 31);
      c.fill();
      c.fillStyle = '#fff';
      c.font = `600 36px ${FONT_D}`;
      c.fillText('Merged', 88, 153);
      c.fillStyle = '#f2f6fa';
      c.font = `700 58px ${FONT_D}`;
      wrapText(c, 'Error-recovery hooks and PyInstaller frozen-build recipes for the Copilot SDK', 40, 250, w - 80, 68);
      const files = [
        ['error-recovery hooks', 42, 3],
        ['PyInstaller frozen-build recipe', 61, 0],
        ['docs', 18, 2],
      ];
      let y = 500;
      for (const [n, a, r] of files) {
        c.fillStyle = '#c6d2de';
        c.font = `500 30px ${FONT_M}`;
        c.fillText(n, 40, y);
        for (let k = 0; k < 10; k++) {
          c.fillStyle = k < Math.round((a / (a + r + 6)) * 10) ? '#3fb950' : k < 9 ? '#f85149' : '#3a4350';
          if (r === 0 && k >= Math.round((a / (a + 6)) * 10)) c.fillStyle = '#3a4350';
          c.fillRect(720 + k * 26, y - 24, 20, 26);
        }
        y += 62;
      }
      c.fillStyle = '#9fb3c6';
      c.font = `500 28px ${FONT_M}`;
      c.fillText('Python  ·  Copilot SDK', 40, 706);
    }),
    2.7,
    1.97,
    4.4,
    2.25,
    -1.3,
    -0.55,
    0x8957e5,
  );
  totem(ctx, g, stop('oss'), 5.2, 4.5, -0.75);
  b.finish();
  ctx.blocks.push([...g.userData.W(0, 0, -1), 2.7], [...g.userData.W(-4.3, 0, -1), 1.3], [...g.userData.W(4.4, 0, -1.3), 1.3], [...g.userData.W(5.2, 0, 4.5), 1.1]);
  Z.rig = rig(
    g,
    [
      { p: [2.6, 6, 4.4], t: [0, 3, -1], c: 0xfff1de, i: 420, a: 0.5, pen: 0.7, d: 16 },
      { p: [-3.2, 6, 2.6], t: [-4.3, 2.2, -1], c: 0xfff1de, i: 260, a: 0.55, pen: 0.8, d: 12 },
      { p: [3.4, 6, 2.4], t: [4.4, 2, -1.3], c: 0xfff1de, i: 240, a: 0.55, pen: 0.8, d: 12 },
      { p: [3, 6, 5.6], t: [5.2, 1.6, 4.5], c: 0xfff1de, i: 160, a: 0.6, pen: 0.8, d: 12 },
    ],
    [
      { p: [-3.8, 3.7, -0.6], c: 0x8957e5, i: 8, d: 6 },
      { p: [0, 5.6, -4], c: 0xdfe9ff, i: 30, d: 12 },
      { p: [-6.0, 3.4, -2.2], c: 0xffc890, i: 46, d: 10 },
      { p: [6.0, 3.4, 1.5], c: 0xffc890, i: 46, d: 10 },
    ],
  );
}

// ── Bay C: GPU checkpoint-restart ──
function drawFlame(c, w, h, t) {
  c.fillStyle = '#060a0f';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#3ee6b0';
  c.fillRect(0, 0, w, 8);
  c.font = `500 30px ${FONT_M}`;
  c.fillText('MANA CHECKPOINT OVERHEAD  ·  FLAMEGRAPH', 36, 62);
  const rows = [
    [['main', 0, 1]],
    [
      ['train_step', 0, 0.62],
      ['mana_checkpoint', 0.62, 0.38],
    ],
    [
      ['forward', 0, 0.2],
      ['ncclAllReduce', 0.2, 0.3],
      ['optimizer', 0.5, 0.12],
      ['drain_mpi_messages', 0.62, 0.24],
      ['write_image', 0.86, 0.14],
    ],
    [
      ['cuda_kernel', 0, 0.18],
      ['MPI_Waitall', 0.2, 0.17],
      ['ring_reduce', 0.37, 0.13],
      ['MPI_Iprobe', 0.62, 0.13],
      ['MPI_Recv wrapper', 0.75, 0.11],
      ['memcpy', 0.86, 0.1],
    ],
    [
      ['p2p_progress', 0.2, 0.12],
      ['ucx_poll', 0.32, 0.05],
      ['lower-half switch', 0.62, 0.1],
      ['lower-half switch', 0.75, 0.09],
    ],
    [
      ['shm_copy', 0.2, 0.07],
      ['fs-register swap', 0.62, 0.08],
      ['fs-register swap', 0.75, 0.07],
    ],
  ];
  const hot = Math.floor(t / 2.2) % 3,
    x0 = 36,
    bw = w - 72,
    y0 = h - 66,
    rh = 62,
    R = seeded(5);
  rows.forEach((row, d) =>
    row.forEach(([n, a, f]) => {
      const isHot = /drain|Iprobe|Recv|lower|fs-reg|checkpoint/.test(n),
        hue = 12 + R() * 36,
        lit = isHot && hot !== 2;
      c.fillStyle = lit ? `hsl(${hue * 0.4},95%,${56 + (hot ? 6 : 0)}%)` : `hsl(${hue},${isHot ? 85 : 62}%,${isHot ? 50 : 40}%)`;
      const x = x0 + a * bw,
        y = y0 - d * rh,
        ww = f * bw - 3;
      c.fillRect(x, y - rh + 4, ww, rh - 4);
      c.fillStyle = '#120a04';
      c.font = `500 22px ${FONT_M}`;
      c.save();
      c.beginPath();
      c.rect(x, y - rh, ww - 6, rh);
      c.clip();
      c.fillText(n, x + 8, y - 22);
      c.restore();
    }),
  );
  c.fillStyle = '#c6d2de';
  c.font = `500 24px ${FONT_M}`;
  c.fillText('hot path: draining in-flight MPI messages before the image is written', 36, 112);
}
function rackFront(i) {
  const draw = (emis) =>
    canvasTex(512, 768, (c, w, h) => {
      c.fillStyle = emis ? '#000' : '#17191d';
      c.fillRect(0, 0, w, h);
      for (let k = 0; k < 4; k++) {
        const y = 20 + k * 186;
        if (!emis) {
          c.fillStyle = '#23262b';
          c.fillRect(18, y, w - 36, 168);
          c.strokeStyle = '#0a0b0d';
          c.lineWidth = 4;
          c.strokeRect(18, y, w - 36, 168);
          c.fillStyle = '#0c0d0f';
          for (let yy = y + 16; yy < y + 152; yy += 12)
            for (let xx = 150 + ((yy / 12) % 2) * 7; xx < w - 110; xx += 14) {
              c.beginPath();
              c.arc(xx, yy, 4, 0, 7);
              c.fill();
            }
          c.fillStyle = '#3c4047';
          c.fillRect(30, y + 26, 16, 116);
          c.fillRect(w - 46, y + 26, 16, 116);
          c.fillStyle = '#9aa1a9';
          c.font = `600 26px ${FONT_M}`;
          c.fillText(`GPU ${i * 4 + k}`, 58, y + 46);
          c.fillStyle = '#5d646c';
          c.font = `500 18px ${FONT_M}`;
          c.fillText(`rank ${i * 4 + k}`, 58, y + 72);
        } else {
          c.fillStyle = '#3ee6b0';
          for (let n = 0; n < 4; n++) c.fillRect(60 + n * 20, y + 124, 12, 12);
          c.fillStyle = '#6fd6ff';
          c.fillRect(w - 100, y + 30, 40, 8);
        }
      }
    });
  return [draw(false), draw(true)];
}
export function exGPU(ctx) {
  const L = ctx.L,
    Z = ctx.zones.bayC,
    g = exGroup(ctx, 'bayC'),
    b = createBuilder(g),
    A = BAYS.bayC.accent;
  Z.dynShadow = false;
  const racks = [],
    RP = [];
  for (const s of [-1, 1]) for (const z of [-4.0, -0.9, 2.2]) RP.push([s * 5.4, z, s]);
  RP.forEach(([x, z, s], i) => {
    b.box(L.blackMetal, 1.15, 2.5, 1.7, x, 1.25, z).box(L.brushedDark, 1.25, 0.08, 1.8, x, 2.54, z).box(L.brushedDark, 1.25, 0.1, 1.8, x, 0.05, z);
    const [col, em] = rackFront(i),
      fm = new THREE.MeshStandardMaterial({ map: col, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 3, roughness: 0.45, metalness: 0.6 });
    mesh(g, new THREE.PlaneGeometry(1.6, 2.36), fm, x - s * 0.581, 1.26, z, { ry: (-s * Math.PI) / 2, cast: false });
    const lm = new THREE.MeshBasicMaterial({ color: 0x3ee6b0 });
    mesh(g, new THREE.BoxGeometry(0.04, 2.3, 0.05), lm, x - s * 0.59, 1.26, z - 0.83);
    mesh(g, new THREE.BoxGeometry(0.04, 2.3, 0.05), lm, x - s * 0.59, 1.26, z + 0.83);
    mesh(g, new THREE.BoxGeometry(0.06, 0.05, 1.7), lm, x - s * 0.59, 2.47, z);
    racks.push({ lm, fm, x, z, s });
    // cable tray up
    b.box(L.hull, 0.3, 3.3, 0.3, x + s * 0.2, 4.15, z);
  });
  for (const s of [-1, 1]) b.box(L.hull, 0.5, 0.12, 9.6, s * 5.6, 5.75, -0.9);
  // vault
  b.cyl(L.brushedDark, 1.15, 0.5, 0, 0.25, -0.9, { seg: 48, tile: 1 }).cyl(glow(A, 3), 1.16, 0.04, 0, 0.4, -0.9, { seg: 48, open: true });
  b.cyl(L.brushedDark, 1.0, 0.34, 0, 3.72, -0.9, { seg: 48, tile: 1 }).cyl(L.chrome, 0.06, 3.1, 0, 2.05, -0.9, { seg: 12 });
  for (let k = 0; k < 3; k++) b.cyl(L.steel, 0.035, 3.1, Math.cos(k * 2.094) * 0.88, 2.05, -0.9 + Math.sin(k * 2.094) * 0.88, { seg: 8 });
  const tube = mesh(g, new THREE.CylinderGeometry(0.82, 0.82, 3.1, 48, 1, true), L.glass, 0, 2.05, -0.9, { cast: false, recv: false });
  ctx.noAO.push(tube);
  const discs = [];
  for (let k = 0; k < 10; k++) {
    const m = new THREE.MeshBasicMaterial({ color: 0x0a2a22 });
    discs.push(m);
    mesh(g, new THREE.CylinderGeometry(0.56, 0.56, 0.15, 40), m, 0, 0.72 + k * 0.29, -0.9, { cast: false });
  }
  // floor conduits + pulses
  const pulses = [];
  RP.forEach(([x, z, s]) => {
    const x1 = x - s * 0.7,
      dx = -x1,
      dz = -0.9 - z,
      len = Math.hypot(dx, dz),
      ang = Math.atan2(dx, dz);
    b.box(glow(A, 0.7), 0.07, 0.016, len - 1.2, x1 + dx * 0.5 - Math.sin(ang) * 0.0, 0.012, z + dz * 0.5, { ry: ang, cast: false });
    const p = mesh(g, new THREE.BoxGeometry(0.1, 0.03, 0.5), glow(0xeafff8, 7), 0, 0.03, 0, { ry: ang });
    pulses.push({ p, x1, z, dx, dz, len });
  });
  // NCCL ring overhead
  b.geo(L.blackMetal, new THREE.TorusGeometry(4.6, 0.06, 8, 96), 0, 5.2, -0.9, { rx: Math.PI / 2 });
  b.geo(glow(A, 1.2), new THREE.TorusGeometry(4.6, 0.02, 6, 96), 0, 5.12, -0.9, { rx: Math.PI / 2, cast: false });
  const ringP = [];
  for (let k = 0; k < 6; k++) {
    const a = (k * TAU) / 6 + 0.52;
    b.geo(L.chrome, new THREE.SphereGeometry(0.16, 20, 12), Math.cos(a) * 4.6, 5.2, -0.9 + Math.sin(a) * 4.6);
    b.cyl(L.steel, 0.02, 1.3, Math.cos(a) * 4.6, 5.85, -0.9 + Math.sin(a) * 4.6, { seg: 6 });
  }
  for (let k = 0; k < 3; k++) ringP.push(mesh(g, new THREE.SphereGeometry(0.09, 12, 8), glow(0xeafff8, 8), 0, 5.12, 0));
  // wall flamegraph + status
  const fl = live(Z, 1536, 640, 3, drawFlame);
  const fs = mesh(g, new THREE.PlaneGeometry(7.2, 3), screenMat(fl, 1.2, { transparent: false, side: THREE.FrontSide }), 0, 3.3, -6.58);
  fs.material.depthWrite = true;
  b.box(L.blackMetal, 7.4, 3.2, 0.08, 0, 3.3, -6.66);
  let phaseTxt = '';
  const st = live(Z, 1024, 200, 4, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(6,10,15,.8)';
    c.fillRect(0, 0, w, h);
    const col = /FAULT/.test(phaseTxt) ? '#ff5a4a' : /RESTART/.test(phaseTxt) ? '#ffb454' : '#3ee6b0';
    c.fillStyle = col;
    c.fillRect(0, 0, 14, h);
    c.font = `700 84px ${FONT_D}`;
    c.fillText(phaseTxt.split('|')[0] || '', 44, 96);
    c.fillStyle = '#c6d2de';
    c.font = `500 36px ${FONT_M}`;
    c.fillText(phaseTxt.split('|')[1] || '', 46, 158);
  });
  holo(ctx, g, st, 3.2, 0.625, 0, 4.55, -0.9, 0, 1.5);
  totem(ctx, g, stop('gpu'), -3.3, 4.9, 0.5);
  b.finish();
  // state machine: train -> checkpoint -> train -> fault -> restart
  const C = new THREE.Color(),
    teal = new THREE.Color(0x3ee6b0),
    white = new THREE.Color(0xdffcff),
    red = new THREE.Color(0xff3524),
    amber = new THREE.Color(0xffa530);
  const CYC = 20;
  let saved = 0,
    tOff = 0,
    forceBad = -1,
    forceCyc = -1;
  const jump = (t, to) => {
    const T = (t + tOff) % CYC;
    tOff += (to - T + CYC) % CYC;
    return Math.floor((t + tOff) / CYC);
  };
  RP.forEach(([x, z], i) =>
    hot(
      ctx,
      'bayC',
      g,
      [1.5, 2.7, 1.9],
      [x, 1.3, z],
      `Pull the plug on GPU node ${i + 1}`,
      (t) => {
        forceCyc = jump(t, 12.5);
        forceBad = i;
        return `Node ${i + 1} is gone mid-collective. Watch the vault restore it.`;
      },
      10,
    ),
  );
  hot(
    ctx,
    'bayC',
    g,
    [2.3, 3.9, 2.3],
    [0, 2.0, -0.9],
    'Checkpoint now',
    (t) => {
      jump(t, 6);
      return 'Draining collectives and saving GPU state.';
    },
    10,
  );
  Z.tick.push((t0) => {
    const t = t0 + tOff,
      T = t % CYC,
      cyc = Math.floor(t / CYC),
      bad = forceBad >= 0 && cyc === forceCyc ? forceBad : (cyc * 5 + 2) % 6;
    let ph, k;
    if (T < 6) {
      ph = 'TRAINING|NCCL allreduce across 6 ranks';
      k = 0;
    } else if (T < 9) {
      ph = 'CHECKPOINT|draining collectives, saving GPU state';
      k = 1;
    } else if (T < 12.5) {
      ph = 'TRAINING|NCCL allreduce across 6 ranks';
      k = 0;
    } else if (T < 15) {
      ph = `NODE FAULT|rank ${bad * 4} lost mid-collective`;
      k = 2;
    } else if (T < 18.5) {
      ph = 'RESTART|restoring from the last checkpoint';
      k = 3;
    } else {
      ph = 'TRAINING|job resumed, no work lost';
      k = 0;
    }
    phaseTxt = ph;
    if (T < 6) saved = 0;
    if (k === 1) saved = Math.max(saved, (T - 6) / 3);
    if (T >= 9) saved = 1;
    racks.forEach((r, i) => {
      const fl2 = 0.75 + 0.25 * Math.sin(t * 9 + i * 2.1) * Math.sin(t * 3.3 + i);
      if (k === 1) C.copy(white).multiplyScalar(2.6);
      else if (i === bad && k === 2) C.copy(red).multiplyScalar(T < 13.6 ? (Math.sin(t * 22) > 0 ? 5 : 0.4) : 0.12);
      else if (i === bad && k === 3) C.copy(amber).multiplyScalar(1 + 2 * smooth(15, 18.5, T));
      else C.copy(teal).multiplyScalar(2.3 * fl2);
      r.lm.color.copy(C);
      r.fm.emissiveIntensity = i === bad && k === 2 && T > 13.6 ? 0.05 : 3;
    });
    discs.forEach((m, i) => {
      const on = saved * 10 > i;
      const glowK = on ? (k === 3 ? 2.2 + Math.sin(t * 8 - i) * 1.2 : 2.0) : 0.12;
      m.color.setRGB(0.24 * glowK, 0.9 * glowK, 0.7 * glowK);
    });
    pulses.forEach((o, i) => {
      const act = k === 1 || (k === 3 && i === bad);
      o.p.visible = act;
      if (!act) return;
      let u = (t * 1.3 + i * 0.17) % 1;
      if (k === 3) u = 1 - u;
      const f = (0.6 + u * (o.len - 1.8)) / o.len;
      o.p.position.set(o.x1 + o.dx * f, 0.03, o.z + o.dz * f);
    });
    ringP.forEach((p, i) => {
      p.visible = k === 0;
      const a = t * 2.2 + (i * TAU) / 3;
      p.position.set(Math.cos(a) * 4.6, 5.12, -0.9 + Math.sin(a) * 4.6);
    });
  });
  ctx.blocks.push([...g.userData.W(0, 0, -0.9), 1.6], [...g.userData.W(-3.3, 0, 4.9), 1.1]);
  for (const [x, z] of RP) ctx.blocks.push([...g.userData.W(x, 0, z), 1.15]);
  Z.rig = rig(
    g,
    [
      { p: [0, 6, 4.2], t: [0, 1.6, -0.9], c: 0xdff3ff, i: 380, a: 0.62, pen: 0.8, d: 14 },
      { p: [-2.2, 6, -0.9], t: [-5.4, 1.2, -0.9], c: 0xcfeaff, i: 260, a: 0.85, pen: 0.8, d: 12 },
      { p: [2.2, 6, -0.9], t: [5.4, 1.2, -0.9], c: 0xcfeaff, i: 260, a: 0.85, pen: 0.8, d: 12 },
      { p: [-1.5, 6, 5.6], t: [-3.3, 1.6, 4.9], c: 0xfff1de, i: 150, a: 0.6, pen: 0.8, d: 12 },
    ],
    [
      { p: [0, 2.2, -0.9], c: 0x3ee6b0, i: 22, d: 9 },
      { p: [-6.3, 4.4, -0.4], c: 0xc4e4ff, i: 44, d: 11 },
      { p: [6.3, 4.4, -0.4], c: 0xc4e4ff, i: 44, d: 11 },
      { p: [0, 3.6, -5.2], c: 0xd8ecff, i: 26, d: 9 },
    ],
  );
}

// ── Bay D: Devspace ──
const CODE = [
  '#include <cuda_runtime.h>',
  '',
  '__global__ void saxpy(int n, float a,',
  '                      float* x, float* y) {',
  '  int i = blockIdx.x * blockDim.x',
  '        + threadIdx.x;',
  '  if (i < n) y[i] = a * x[i] + y[i];',
  '}',
  '',
  'int main() {',
  '  const int N = 1 << 20;',
  '  float *x, *y;',
  '  cudaMallocManaged(&x, N * sizeof(float));',
  '  cudaMallocManaged(&y, N * sizeof(float));',
  '  saxpy<<<(N + 255) / 256, 256>>>(N, 2.0f, x, y);',
  '  cudaDeviceSynchronize();',
  '}',
];
const USERS = [
  ['guest1', '#6fd6ff'],
  ['guest2', '#ff7ad9'],
  ['tilak', '#ffb454'],
];
function drawEditor(c, w, h, t) {
  c.fillStyle = 'rgba(6,10,16,.86)';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#6aa8ff';
  c.fillRect(0, 0, w, 8);
  c.fillStyle = '#101824';
  c.fillRect(0, 8, w, 62);
  c.fillStyle = '#c6d2de';
  c.font = `500 28px ${FONT_M}`;
  c.fillText('saxpy.cu  ·  devspace/session-42', 28, 50);
  USERS.forEach(([n, col], i) => {
    c.fillStyle = col;
    c.beginPath();
    c.arc(w - 48 - i * 52, 40, 20, 0, 7);
    c.fill();
    c.fillStyle = '#060a0f';
    c.font = `700 24px ${FONT_D}`;
    c.fillText(n[0].toUpperCase(), w - 56 - i * 52, 49);
  });
  c.font = `500 29px ${FONT_M}`;
  const lh = 38,
    y0 = 116,
    cw = c.measureText('M').width;
  CODE.forEach((l, i) => {
    c.fillStyle = '#4a586a';
    c.fillText(String(i + 1).padStart(2, ' '), 20, y0 + i * lh);
    c.fillStyle = /^#|__global__/.test(l) ? '#ff9aa8' : /cuda|saxpy/.test(l) ? '#8fd0ff' : /int|float|const|if/.test(l) ? '#c7a6ff' : '#dfe8f0';
    c.fillText(l, 84, y0 + i * lh);
  });
  USERS.forEach(([n, col], i) => {
    const ph = t * (0.5 + i * 0.13) + i * 2.4,
      line = Math.floor((Math.sin(ph * 0.37) * 0.5 + 0.5) * (CODE.length - 1)),
      colN = Math.floor((Math.sin(ph) * 0.5 + 0.5) * Math.max(4, CODE[line].length));
    const x = 84 + colN * cw,
      y = y0 + line * lh;
    if (i === 1) {
      c.fillStyle = col;
      c.globalAlpha = 0.22;
      c.fillRect(x, y - 28, cw * 7, 36);
      c.globalAlpha = 1;
    }
    c.fillStyle = col;
    c.fillRect(x, y - 28, 4, 36);
    c.fillRect(x, y - 52, c.measureText(n).width * 0.78 + 14, 24);
    c.fillStyle = '#060a0f';
    c.font = `600 22px ${FONT_M}`;
    c.fillText(n, x + 7, y - 33);
    c.font = `500 29px ${FONT_M}`;
  });
}
const TERM = [
  '$ devspace run --gpus all saxpy.cu',
  'pulling nvcr.io/l4t-cuda:runtime ... cached',
  'container 7f3a91 started on jetson-nano',
  'nvcc -O2 saxpy.cu -o saxpy',
  './saxpy',
  'device: NVIDIA Tegra X1 (128 CUDA cores)',
  'saxpy n=1048576  0.84 ms',
  'max error: 0.000000',
  'exit 0  ·  stream closed',
  '$ python train.py --device cuda',
  'epoch 1/3  loss 0.412',
  'epoch 2/3  loss 0.287',
  'epoch 3/3  loss 0.231',
  'exit 0',
];
let TERM_T0 = -1e3;
function drawTerm(c, w, h, t0) {
  const t = Math.max(0, t0 - TERM_T0);
  c.fillStyle = 'rgba(6,10,16,.86)';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#3ee6b0';
  c.fillRect(0, 0, w, 8);
  c.fillStyle = '#101824';
  c.fillRect(0, 8, w, 62);
  c.fillStyle = '#c6d2de';
  c.font = `500 28px ${FONT_M}`;
  c.fillText('GPU container  ·  Docker + CUDA', 28, 50);
  const n = t0 - TERM_T0 < 60 ? Math.min(TERM.length, Math.floor(t * 2.2)) : Math.floor((t * 1.6) % (TERM.length + 5));
  c.font = `500 30px ${FONT_M}`;
  for (let i = 0; i < Math.min(n, TERM.length); i++) {
    const l = TERM[i];
    c.fillStyle = l[0] === '$' ? '#f2f6fa' : /exit 0|cached|started/.test(l) ? '#3ee6b0' : '#9fb3c6';
    c.fillText(l, 28, 120 + i * 42);
  }
  if (Math.floor(t * 3) % 2) {
    c.fillStyle = '#f2f6fa';
    c.fillRect(28, 96 + Math.min(n, TERM.length) * 42, 16, 30);
  }
}
function drawSync(c, w, h, t) {
  c.fillStyle = 'rgba(6,10,16,.86)';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#ff7ad9';
  c.fillRect(0, 0, w, 8);
  c.fillStyle = '#101824';
  c.fillRect(0, 8, w, 62);
  c.fillStyle = '#c6d2de';
  c.font = `500 28px ${FONT_M}`;
  c.fillText('WebSocket sync  ·  3 collaborators', 28, 50);
  USERS.forEach(([n, col], i) => {
    const y = 130 + i * 72;
    c.fillStyle = col;
    c.beginPath();
    c.arc(56, y, 24, 0, 7);
    c.fill();
    c.fillStyle = '#f2f6fa';
    c.font = `600 38px ${FONT_D}`;
    c.fillText(n, 100, y + 13);
    c.fillStyle = '#3ee6b0';
    c.font = `500 26px ${FONT_M}`;
    c.fillText('● editing', 300, y + 10);
  });
  const ops = ['cursor', 'insert', 'cursor', 'delete', 'insert', 'resolve', 'cursor', 'insert'],
    k0 = Math.floor(t * 2.5);
  c.font = `500 26px ${FONT_M}`;
  for (let i = 0; i < 7; i++) {
    const k = k0 - i,
      u = USERS[((k % 3) + 3) % 3],
      op = ops[((k % 8) + 8) % 8],
      y = 372 + i * 46;
    c.globalAlpha = 1 - i * 0.12;
    c.fillStyle = u[1];
    c.fillText(u[0].padEnd(6, ' '), 28, y);
    c.fillStyle = op === 'resolve' ? '#ffb454' : '#9fb3c6';
    c.fillText(op === 'resolve' ? 'conflict resolved, rebased onto v' + (k + 400) : `${op.padEnd(7, ' ')} L${((((k * 7) % 17) + 17) % 17) + 1}:${(((k * 13) % 30) + 30) % 30}  v${k + 400}`, 150, y);
  }
  c.globalAlpha = 1;
}
export function exDevspace(ctx) {
  const L = ctx.L,
    Z = ctx.zones.bayD,
    g = exGroup(ctx, 'bayD'),
    b = createBuilder(g),
    A = BAYS.bayD.accent;
  // holo table
  b.cyl(L.brushedDark, 1.55, 0.85, 0, 0.425, -0.6, { seg: 56, r2: 1.35, tile: 1 })
    .cyl(L.blackGloss, 1.36, 0.03, 0, 0.865, -0.6, { seg: 56 })
    .cyl(glow(A, 3.5), 1.37, 0.03, 0, 0.84, -0.6, { seg: 56, open: true });
  // Jetson-style board
  const jb = new THREE.Group();
  jb.position.set(0, 1.5, -0.6);
  jb.rotation.set(0.5, 0.3, 0);
  jb.scale.setScalar(1.35);
  g.add(jb);
  const j = createBuilder(jb);
  j.box(L.pcb, 1.4, 0.04, 1.05, 0, 0, 0).box(L.steel, 0.62, 0.05, 0.62, -0.05, 0.05, -0.08);
  for (let k = 0; k < 13; k++) j.box(L.steel, 0.62, 0.24, 0.022, -0.05, 0.19, -0.38 + k * 0.05);
  j.cyl(L.plasticDark, 0.22, 0.06, -0.05, 0.34, -0.08, { seg: 28 }).cyl(L.steel, 0.07, 0.07, -0.05, 0.345, -0.08, { seg: 16 });
  j.box(L.chrome, 0.2, 0.22, 0.26, 0.58, 0.13, -0.34).box(L.chrome, 0.2, 0.22, 0.26, 0.58, 0.13, -0.04).box(L.steel, 0.24, 0.2, 0.3, 0.56, 0.12, 0.3).box(L.chrome, 0.22, 0.1, 0.2, -0.58, 0.07, 0.36);
  j.box(L.plasticDark, 0.95, 0.09, 0.07, -0.08, 0.065, 0.46);
  for (let k = 0; k < 20; k++) for (const dz of [-0.017, 0.017]) j.box(L.gold, 0.012, 0.09, 0.012, -0.52 + k * 0.046, 0.14, 0.46 + dz, { cast: false });
  for (const [x, z, w, d] of [
    [-0.5, -0.3, 0.16, 0.16],
    [0.25, 0.3, 0.2, 0.12],
    [-0.45, 0.1, 0.1, 0.22],
    [0.3, -0.42, 0.12, 0.1],
  ])
    j.box(L.plasticDark, w, 0.04, d, x, 0.04, z);
  for (const [x, z] of [
    [0.34, 0.08],
    [0.4, 0.08],
    [-0.6, -0.05],
    [0.1, 0.38],
  ])
    j.cyl(L.steel, 0.028, 0.08, x, 0.06, z, { seg: 10 });
  j.geo(glow(0x3ee6b0, 6), new THREE.SphereGeometry(0.016, 8, 6), 0.2, 0.03, -0.46, { cast: false });
  j.finish();
  for (const [x, z] of [
    [-0.55, 0.35],
    [0.55, 0.35],
    [0, -0.45],
  ])
    b.cyl(L.steel, 0.018, 0.5, x * 0.9, 1.12, -0.6 + z * 0.8, { seg: 6 });
  holo(
    ctx,
    g,
    canvasTex(512, 96, (c, w, h) => {
      c.fillStyle = 'rgba(6,10,15,.7)';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#6aa8ff';
      c.font = `600 44px ${FONT_M}`;
      c.textAlign = 'center';
      c.fillText('JETSON NANO · CUDA', w / 2, 62);
    }),
    1.3,
    0.24,
    0,
    1.02,
    0.82,
    0,
    1.4,
  );
  hot(
    ctx,
    'bayD',
    g,
    [2.6, 1.6, 2.4],
    [0, 1.55, -0.6],
    'Run saxpy on the Jetson',
    (t) => {
      TERM_T0 = t;
      return 'Container started. The run is on the left panel.';
    },
    10,
  );
  // three live panels on an arc
  const pan = [
    [drawEditor, 0, 10],
    [drawTerm, -0.62, 8],
    [drawSync, 0.62, 8],
  ];
  for (const [fn, a, fps] of pan) holo(ctx, g, live(Z, 1024, 660, fps, fn), 3.1, 2.0, Math.sin(a) * 5.1, 3.2, -0.6 - Math.cos(a) * 4.3 + 0, a * -1 + 0, 1.35).rotation.y = -a;
  // collaborators
  const av = [];
  USERS.forEach(([, col], i) => {
    const x = (i - 1) * 1.7,
      z = 2.3;
    b.cyl(L.brushedDark, 0.34, 0.05, x, 0.025, z, { seg: 32 });
    b.cyl(glow(col, 3), 0.28, 0.012, x, 0.056, z, { seg: 32, cast: false });
    av.push(mesh(g, new THREE.OctahedronGeometry(0.13), glow(col, 3.5), x, 1.25, z, { cast: false }));
  });
  // container stack
  [
    [0, 0],
    [1.2, 0],
    [0.6, 0.58],
    [0, 1.16 - 0.58],
    [2.4 - 1.2, 0.58],
  ]
    .slice(0, 3)
    .forEach(([x, y]) => b.box(L.crateBlue, 1.1, 0.55, 0.6, -4.9 + x, 0.29 + y, -1.2));
  b.box(L.crateBlue, 1.1, 0.55, 0.6, -4.3, 0.29 + 1.16, -1.2, { ry: 0.08 });
  const run = mesh(g, new THREE.BoxGeometry(1.16, 0.6, 0.66), new THREE.MeshBasicMaterial({ color: 0x6aa8ff, wireframe: true }), -4.3, 1.45, -1.2, { ry: 0.08 });
  ctx.noAO.push(run);
  holo(
    ctx,
    g,
    canvasTex(640, 150, (c, w, h) => {
      c.fillStyle = 'rgba(6,10,15,.74)';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#6aa8ff';
      c.font = `500 34px ${FONT_M}`;
      c.fillText('docker run --gpus all', 20, 60);
      c.fillStyle = '#9fb3c6';
      c.fillText('CUDA · C++ · Python', 20, 112);
    }),
    1.9,
    0.45,
    -4.3,
    2.3,
    -1.2,
    0.5,
    1.4,
  );
  // trophy
  b.box(L.blackGloss, 0.8, 1.0, 0.8, 4.2, 0.5, -1).box(L.gold, 0.86, 0.05, 0.86, 4.2, 1.02, -1);
  const prof = [
    [0, 0],
    [0.2, 0],
    [0.21, 0.03],
    [0.08, 0.07],
    [0.045, 0.16],
    [0.045, 0.3],
    [0.09, 0.36],
    [0.2, 0.5],
    [0.26, 0.7],
    [0.27, 0.86],
    [0.25, 0.88],
    [0.24, 0.7],
    [0.18, 0.52],
    [0, 0.4],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  b.geo(L.gold, new THREE.LatheGeometry(prof, 48), 4.2, 1.05, -1);
  for (const s of [-1, 1]) b.geo(L.gold, new THREE.TorusGeometry(0.13, 0.02, 10, 24, Math.PI), 4.2 + s * 0.3, 1.75, -1, { rz: (-s * Math.PI) / 2 });
  const tp = canvasTex(512, 256, (c, w, h) => {
    c.fillStyle = '#c79a3c';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1a1204';
    c.textAlign = 'center';
    c.font = `700 62px ${FONT_D}`;
    c.fillText('HackBeanpot', w / 2, 96);
    c.font = `700 84px ${FONT_D}`;
    c.fillText('1st Place', w / 2, 186);
    c.font = `500 30px ${FONT_M}`;
    c.fillText('DEVSPACE', w / 2, 232);
  });
  mesh(g, new THREE.PlaneGeometry(0.6, 0.3), new THREE.MeshStandardMaterial({ map: tp, metalness: 0.9, roughness: 0.3 }), 4.2, 0.62, -0.595, { cast: false });
  totem(ctx, g, stop('devspace'), -4.6, 4.7, 0.65);
  b.finish();
  Z.tick.push((t) => {
    av.forEach((m, i) => {
      m.position.y = 1.25 + Math.sin(t * 1.4 + i * 2) * 0.08;
      m.rotation.y = t * 0.8 + i;
    });
    run.material.color
      .setScalar(1)
      .multiply(new THREE.Color(0x6aa8ff))
      .multiplyScalar(1.6 + Math.sin(t * 3) * 0.8);
  });
  ctx.blocks.push([...g.userData.W(0, 0, -0.6), 1.95], [...g.userData.W(-4.5, 0, -1.2), 1.5], [...g.userData.W(4.2, 0, -1), 1.0], [...g.userData.W(-4.6, 0, 4.7), 1.1]);
  Z.rig = rig(
    g,
    [
      { p: [1.5, 6, 3.6], t: [0, 1.2, -0.6], c: 0xe9f2ff, i: 420, a: 0.5, pen: 0.8, d: 14 },
      { p: [3.2, 6, 2.2], t: [4.2, 1.4, -1], c: 0xfff1de, i: 360, a: 0.42, pen: 0.7, d: 12 },
      { p: [-3.2, 6, 2.2], t: [-4.5, 1, -1.2], c: 0xe9f2ff, i: 240, a: 0.5, pen: 0.8, d: 12 },
      { p: [-2.6, 6, 5.6], t: [-4.6, 1.6, 4.7], c: 0xfff1de, i: 150, a: 0.6, pen: 0.8, d: 12 },
    ],
    [
      { p: [0, 3.2, -2.6], c: 0x6aa8ff, i: 26, d: 10 },
      { p: [-3.2, 3, -2], c: 0x3ee6b0, i: 8, d: 7 },
      { p: [3.2, 3, -2], c: 0xff7ad9, i: 8, d: 7 },
      { p: [5.9, 1.2, 4.05], c: 0xffc98a, i: 9, d: 6 },
    ],
  );
}

// ── observation deck: mission log ──
function rolePanel(info) {
  const n = info.lines.reduce((s, l) => s + Math.ceil(l.length / 50), 0),
    h = 390 + n * 42 + info.lines.length * 16;
  return [
    canvasTex(1024, h, (c) => {
      const w = 1024;
      c.fillStyle = 'rgba(6,10,15,.9)';
      c.fillRect(0, 0, w, h);
      c.fillStyle = info.accent;
      c.fillRect(0, 0, w, 10);
      c.font = `500 28px ${FONT_M}`;
      c.fillText(`${info.when.toUpperCase()}  ·  ${info.where.toUpperCase()}`, 44, 76);
      c.fillStyle = '#f2f6fa';
      c.font = `700 84px ${FONT_D}`;
      c.fillText(info.org, 44, 172);
      c.fillStyle = '#c6d2de';
      c.font = `500 38px ${FONT_D}`;
      c.fillText(info.role, 44, 232);
      c.font = `500 26px ${FONT_M}`;
      let x = 44;
      for (const s of info.stack) {
        const tw = c.measureText(s).width + 24;
        c.strokeStyle = info.accent;
        c.lineWidth = 2;
        c.strokeRect(x, 262, tw, 42);
        c.fillStyle = '#dfe8f0';
        c.fillText(s, x + 12, 292);
        x += tw + 10;
      }
      c.font = `500 32px ${FONT_D}`;
      let y = 372;
      for (const l of info.lines) {
        c.fillStyle = info.accent;
        c.fillRect(44, y - 20, 10, 10);
        c.fillStyle = '#c6d2de';
        y = wrapText(c, l, 72, y, w - 120, 42) + 16;
      }
    }),
    h,
  ];
}
export function exDeck(ctx) {
  const L = ctx.L,
    Z = ctx.zones.deck,
    G = Z.group,
    [cx, cz] = DECK_C,
    b = createBuilder(G);
  // centre holo table
  b.cyl(L.brushedDark, 1.7, 0.8, cx, 0.4, cz, { seg: 64, r2: 1.5, tile: 1 })
    .cyl(L.blackGloss, 1.5, 0.03, cx, 0.815, cz, { seg: 64 })
    .cyl(glow(0x6fd6ff, 3.5), 1.52, 0.03, cx, 0.78, cz, { seg: 64, open: true });
  const hg = new THREE.Group();
  hg.position.set(cx, 2.15, cz);
  G.add(hg);
  ctx.noAO.push(hg);
  ctx.noProbe.push(hg);
  const wire = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6fd6ff).multiplyScalar(1.3), wireframe: true, transparent: true, opacity: 0.5, depthWrite: false });
  const globe = mesh(hg, new THREE.IcosahedronGeometry(0.8, 3), wire, 0, 0, 0, { cast: false });
  const orbit = new THREE.Group();
  orbit.rotation.set(0.5, 0, 0.25);
  hg.add(orbit);
  mesh(orbit, new THREE.TorusGeometry(1.25, 0.008, 6, 96), glow(0x6fd6ff, 2.5), 0, 0, 0, { rx: Math.PI / 2 });
  const dots = ROLES.map((r) => mesh(orbit, new THREE.SphereGeometry(0.055, 12, 8), glow(r.accent, 4), 0, 0, 0));
  holo(
    ctx,
    G,
    canvasTex(1024, 150, (c, w, h) => {
      c.fillStyle = 'rgba(6,10,15,.74)';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#6fd6ff';
      c.font = `700 80px ${FONT_D}`;
      c.textAlign = 'center';
      c.fillText('MISSION LOG  2025 → 2026', w / 2, 102);
    }),
    3.2,
    0.47,
    cx - 1.72,
    1.35,
    cz,
    -Math.PI / 2,
    1.4,
  );
  Z.tick.push((t) => {
    globe.rotation.y = t * 0.2;
    dots.forEach((d, i) => {
      const a = t * 0.35 + (i * TAU) / 5;
      d.position.set(Math.cos(a) * 1.25, 0, Math.sin(a) * 1.25);
    });
  });
  ctx.blocks.push([cx, 0, cz, 2.1]);

  const anim = {};
  ROLES.forEach((info) => {
    const [x, z] = rolePos(info),
      g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = Math.atan2(cx - x, cz - z);
    G.add(g);
    ctx.noProbe.push(g);
    const s = createBuilder(g);
    s.cyl(L.brushedDark, 0.82, 0.95, 0, 0.475, 0, { seg: 48, r2: 0.72, tile: 1 })
      .cyl(L.blackGloss, 0.73, 0.02, 0, 0.96, 0, { seg: 48 })
      .cyl(glow(info.accent, 3.5), 0.735, 0.03, 0, 0.92, 0, { seg: 48, open: true });
    const [tex, th] = rolePanel(info),
      pw = 2.3,
      ph = (pw * th) / 1024;
    s.box(L.steel, 0.06, 2.0, 0.06, -0.9, 1.0, -1.15)
      .box(L.steel, 0.06, 2.0, 0.06, 0.9, 1.0, -1.15)
      .box(L.blackMetal, pw + 0.1, ph + 0.1, 0.06, 0, 2.0 + ph / 2, -1.15);
    const pm = mesh(g, new THREE.PlaneGeometry(pw, ph), screenMat(tex, 1.25, { transparent: false, side: THREE.FrontSide }), 0, 2.0 + ph / 2, -1.115);
    pm.material.depthWrite = true;
    const Y = 0.97;
    if (info.id === 'src') {
      s.cyl(L.blackMetal, 0.16, 0.3, -0.28, Y + 0.15, 0, { seg: 20 });
      const dish = new THREE.Group();
      dish.position.set(-0.28, Y + 0.34, 0);
      g.add(dish);
      const d = createBuilder(dish);
      d.box(L.steel, 0.08, 0.34, 0.08, 0, 0.17, 0);
      const pr = [];
      for (let i = 0; i <= 14; i++) {
        const r = (i / 14) * 0.42;
        pr.push(new THREE.Vector2(r, r * r * 0.9));
      }
      const white = new THREE.MeshStandardMaterial({ color: 0xe3e6ea, roughness: 0.35, metalness: 0.3, side: THREE.DoubleSide });
      d.geo(white, new THREE.LatheGeometry(pr, 40), 0, 0.44, 0.06, { rx: 1.15 }).cyl(L.steel, 0.012, 0.36, 0, 0.52, 0.2, { rx: 1.15, seg: 6 }).box(L.blackMetal, 0.05, 0.05, 0.05, 0, 0.595, 0.355);
      d.finish();
      anim.dish = dish;
      const kg = new THREE.Group();
      kg.position.set(0.36, Y + 0.62, 0.05);
      g.add(kg);
      ctx.noAO.push(kg);
      const R = seeded(12),
        pts = [];
      for (let i = 0; i < 22; i++) {
        const v = new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize().multiplyScalar(0.14 + R() * 0.2);
        pts.push(v);
        mesh(kg, new THREE.SphereGeometry(i % 5 ? 0.017 : 0.03, 8, 6), glow(i % 5 ? 0x8cffb0 : 0xffffff, 4), v.x, v.y, v.z, { cast: false });
      }
      const lp = [];
      for (let i = 0; i < 22; i++) {
        const a = pts[i],
          bb = pts[(i * 7 + 3) % 22],
          cc = pts[(i * 3 + 11) % 22];
        lp.push(a.x, a.y, a.z, bb.x, bb.y, bb.z, a.x, a.y, a.z, cc.x, cc.y, cc.z);
      }
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
      kg.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: new THREE.Color(0x8cffb0).multiplyScalar(1.2), transparent: true, opacity: 0.55 })));
      anim.kg = kg;
    } else if (info.id === 'pendar') {
      s.box(L.blackMetal, 1.25, 0.05, 0.85, 0, Y + 0.025, 0);
      const post = (x2, z2) => s.cyl(L.steel, 0.02, 0.12, x2, Y + 0.11, z2, { seg: 8 });
      s.box(L.pDark, 0.36, 0.13, 0.14, -0.4, Y + 0.2, -0.2).cyl(L.steel, 0.03, 0.04, -0.2, Y + 0.2, -0.2, { rz: Math.PI / 2, seg: 12 });
      post(-0.45, -0.2);
      post(-0.3, -0.2);
      for (const [mx, mz, ry] of [
        [0.42, -0.2, -Math.PI / 4],
        [0.42, 0.2, Math.PI / 4],
      ]) {
        post(mx, mz);
        s.box(L.blackMetal, 0.14, 0.14, 0.03, mx + 0.012, Y + 0.2, mz + (mz < 0 ? -0.012 : 0.012), { ry }).box(L.chrome, 0.11, 0.11, 0.01, mx, Y + 0.2, mz, { ry });
      }
      post(0, 0.2);
      s.geo(L.glass, new THREE.SphereGeometry(0.055, 20, 12), 0, Y + 0.2, 0.2, { sx: 0.3, cast: false });
      s.geo(L.blackMetal, new THREE.TorusGeometry(0.06, 0.012, 8, 24), 0, Y + 0.2, 0.2, { ry: Math.PI / 2 });
      post(-0.42, 0.2);
      s.box(L.steel, 0.16, 0.14, 0.14, -0.44, Y + 0.2, 0.2);
      const beam = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.12, 0.06).multiplyScalar(10) });
      anim.beam = beam;
      for (const [bx, bz, len, rot] of [
        [0.1, -0.2, 0.64, 'x'],
        [0.42, 0, 0.4, 'z'],
        [0.03, 0.2, 0.78, 'x'],
      ]) {
        const m2 = mesh(g, new THREE.CylinderGeometry(0.006, 0.006, len, 6), beam, bx, Y + 0.2, bz, rot === 'x' ? { rz: Math.PI / 2 } : { rx: Math.PI / 2 });
        ctx.noAO.push(m2);
      }
      const plot = live(Z, 512, 256, 12, (c, w, h, t) => {
        c.fillStyle = 'rgba(6,10,15,.8)';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#26323f';
        c.lineWidth = 1;
        for (let i = 1; i < 6; i++) {
          c.beginPath();
          c.moveTo(0, i * 42);
          c.lineTo(w, i * 42);
          c.stroke();
        }
        c.strokeStyle = '#ff6a55';
        c.lineWidth = 3;
        c.beginPath();
        for (let x2 = 0; x2 < w; x2 += 4) {
          const v = Math.exp(-Math.pow((x2 - 256 - Math.sin(t * 0.7) * 40) / 50, 2)) * 150 + Math.sin(x2 * 0.2 + t * 9) * 5;
          c[x2 ? 'lineTo' : 'moveTo'](x2, 220 - v);
        }
        c.stroke();
        c.fillStyle = '#c6d2de';
        c.font = `500 22px ${FONT_M}`;
        c.fillText('sensor acquisition  ·  live', 14, 30);
      });
      holo(ctx, g, plot, 0.8, 0.4, 0.15, Y + 0.78, -0.45, 0, 1.5);
    } else if (info.id === 'bose') {
      s.box(L.blackGloss, 0.52, 0.86, 0.46, -0.22, Y + 0.43, 0, { round: 0.06 });
      mesh(g, new THREE.PlaneGeometry(0.44, 0.78), L.fabric, -0.22, Y + 0.43, 0.232, { cast: false });
      s.geo(L.chrome, new THREE.TorusGeometry(0.15, 0.016, 10, 40), -0.22, Y + 0.32, 0.235).geo(L.chrome, new THREE.TorusGeometry(0.055, 0.01, 8, 28), -0.22, Y + 0.68, 0.235);
      const cone = mesh(g, new THREE.ConeGeometry(0.14, 0.07, 32, 1, true), L.plasticDark, -0.22, Y + 0.32, 0.21, { rx: -Math.PI / 2, cast: false });
      cone.material.side = THREE.DoubleSide;
      anim.cone = cone;
      s.geo(L.plasticDark, new THREE.SphereGeometry(0.045, 16, 10), -0.22, Y + 0.68, 0.225, { sz: 0.5 });
      const LOG = [
        '[fw 4.2.1] boot ok',
        'bt: pairing started',
        'dsp: eq profile loaded',
        'ERR i2c timeout @0x1A',
        'tool: trace_i2c → cause',
        'bt: a2dp stream up',
        'WARN buffer underrun',
        'tool: correlate(jira)',
        'dsp: anc calibrated',
        'summary: root cause found',
      ];
      const logs = live(Z, 512, 384, 6, (c, w, h, t) => {
        c.fillStyle = 'rgba(6,10,15,.82)';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#e8eef5';
        c.fillRect(0, 0, w, 5);
        c.font = `500 24px ${FONT_M}`;
        const k0 = Math.floor(t * 2);
        for (let i = 0; i < 9; i++) {
          const l = LOG[(k0 + i) % LOG.length];
          c.fillStyle = /ERR/.test(l) ? '#ff5a4a' : /WARN/.test(l) ? '#ffb454' : /tool|summary/.test(l) ? '#6fd6ff' : '#9fb3c6';
          c.fillText(l, 16, 44 + i * 39);
        }
      });
      holo(ctx, g, logs, 0.78, 0.585, 0.42, Y + 0.5, 0.05, -0.35, 1.5);
    } else if (info.id === 'rtx') {
      s.box(L.blackMetal, 0.16, 0.4, 0.3, 0, Y + 0.2, 0);
      const eng = new THREE.Group();
      eng.position.set(0, Y + 0.78, 0);
      g.add(eng);
      const sh = mesh(eng, new THREE.CylinderGeometry(0.44, 0.4, 0.62, 48, 1, true), L.chrome, 0, 0, 0, { rx: Math.PI / 2 });
      sh.material = L.chrome.clone();
      sh.material.side = THREE.DoubleSide;
      mesh(eng, new THREE.TorusGeometry(0.44, 0.035, 12, 48), L.chrome, 0, 0, 0.31);
      const fan = new THREE.Group();
      fan.position.z = 0.16;
      eng.add(fan);
      anim.fan = fan;
      mesh(fan, new THREE.ConeGeometry(0.12, 0.26, 28), L.chrome, 0, 0, 0.1, { rx: Math.PI / 2 });
      const bl = new THREE.BoxGeometry(0.3, 0.11, 0.012);
      bl.translate(0.26, 0, 0);
      for (let k = 0; k < 18; k++) {
        const m2 = mesh(fan, bl, L.brushedDark, 0, 0, 0);
        m2.rotation.set(0, 0, (k * TAU) / 18);
        m2.rotateX(0.6);
      }
      holo(
        ctx,
        g,
        canvasTex(512, 200, (c, w, h) => {
          c.fillStyle = 'rgba(6,10,15,.78)';
          c.fillRect(0, 0, w, h);
          c.fillStyle = '#6aa8ff';
          c.font = `500 24px ${FONT_M}`;
          c.fillText('MODERNIZATION ROADMAP', 16, 36);
          c.strokeStyle = '#6aa8ff';
          c.lineWidth = 4;
          c.beginPath();
          c.moveTo(30, 110);
          c.lineTo(482, 110);
          c.stroke();
          [
            ['discover', 40],
            ['assess', 180],
            ['migrate', 320],
            ['2028', 460],
          ].forEach(([n, x2], i) => {
            c.fillStyle = i === 3 ? '#ffb454' : '#6aa8ff';
            c.beginPath();
            c.arc(x2, 110, 13, 0, 7);
            c.fill();
            c.fillStyle = '#dfe8f0';
            c.textAlign = 'center';
            c.fillText(n, x2, 164);
            c.textAlign = 'left';
          });
        }),
        0.95,
        0.37,
        0,
        Y + 1.55,
        -0.3,
        0,
        1.5,
      );
    } else if (info.id === 'aws') {
      s.box(L.blackMetal, 1.3, 0.05, 1.0, 0, Y + 0.025, 0);
      const stale = new THREE.MeshBasicMaterial({ color: 0xffa530 });
      anim.stale = stale;
      for (let r = 0; r < 4; r++)
        for (let k = 0; k < 6; k++) {
          const x2 = -0.5 + k * 0.2,
            z2 = -0.36 + r * 0.24,
            bad = (r * 6 + k) % 7 === 3;
          s.box(L.blackGloss, 0.15, 0.32, 0.17, x2, Y + 0.21, z2);
          if (bad) mesh(g, new THREE.BoxGeometry(0.15, 0.012, 0.17), stale, x2, Y + 0.378, z2, { cast: false });
          else s.box(glow(0x6fd6ff, 2.5), 0.15, 0.012, 0.17, x2, Y + 0.378, z2, { cast: false });
        }
      holo(
        ctx,
        g,
        canvasTex(512, 200, (c, w, h) => {
          c.fillStyle = 'rgba(6,10,15,.78)';
          c.fillRect(0, 0, w, h);
          c.fillStyle = '#ffb454';
          c.font = `500 24px ${FONT_M}`;
          c.fillText('CAPACITY DATA  ·  REDSHIFT VIA MCP', 16, 36);
          const R = seeded(3);
          for (let i = 0; i < 12; i++) {
            const v = 40 + R() * 90,
              bad = i % 4 === 3;
            c.fillStyle = bad ? '#ffb454' : '#6fd6ff';
            c.fillRect(20 + i * 40, 170 - v, 28, v);
          }
          c.fillStyle = '#dfe8f0';
          c.fillText('amber = stale, owner notified', 16, 196);
        }),
        0.95,
        0.37,
        0,
        Y + 1.0,
        -0.42,
        0,
        1.5,
      );
    }
    s.finish();
    ctx.blocks.push([x, 0, z, 1.25]);
    hot(
      ctx,
      'deck',
      g,
      [2.5, 3.4, 1.9],
      [0, 1.9, -0.4],
      `Open the ${info.org} log`,
      () => {
        ctx.act.role(info.id);
      },
      13,
      [0, -1.25, 1.3],
    );
  });
  b.finish();
  Z.tick.push((t) => {
    if (anim.dish) anim.dish.rotation.y = t * 0.7;
    if (anim.kg) {
      anim.kg.rotation.y = -t * 0.4;
      anim.kg.rotation.x = Math.sin(t * 0.3) * 0.3;
    }
    if (anim.beam) anim.beam.color.setRGB(1, 0.12, 0.06).multiplyScalar(8 + Math.sin(t * 30) * 1.5 + Math.sin(t * 2) * 2);
    if (anim.cone) anim.cone.position.z = 0.21 + Math.sin(t * 38) * 0.004 * (1 + Math.sin(t * 2.2));
    if (anim.fan) anim.fan.rotation.z = -t * 2.4;
    if (anim.stale) anim.stale.color.setRGB(1, 0.62, 0.18).multiplyScalar(1.5 + Math.pow(Math.max(0, Math.sin(t * 2.5)), 2) * 4);
  });
  Z.rig = {
    spots: [
      { p: [87, 7.4, 15], t: [87, 1.2, 20.3], c: 0xfff1de, i: 520, a: 0.75, pen: 0.8, d: 16 },
      { p: [81, 7.4, 14], t: [79.6, 1.2, 16.8], c: 0xfff1de, i: 420, a: 0.8, pen: 0.8, d: 14 },
      { p: [93, 7.4, 14], t: [94.4, 1.2, 16.8], c: 0xfff1de, i: 420, a: 0.8, pen: 0.8, d: 14 },
      { p: [87, 7.4, 10], t: [87, 0.8, 12], c: 0xdfeaff, i: 240, a: 0.6, pen: 0.8, d: 14 },
    ],
    points: [
      { p: [87, 2.2, 12], c: 0x6fd6ff, i: 14, d: 8 },
      { p: [79.5, 3.8, 22.5], c: 0xffe9d0, i: 62, d: 15 },
      { p: [94.5, 3.8, 22.5], c: 0xffe9d0, i: 62, d: 15 },
      { p: [80.6, 3.4, 2.6], c: 0xffe2c0, i: 46, d: 13 },
    ],
  };
}
