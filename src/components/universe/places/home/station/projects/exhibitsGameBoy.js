// Bay A of the Projects station: the Game Boy emulator, with its playable
// screen, the opcode table and picture unit on its side panels, and the bay’s
// lamps. Part of the owner’s reference station’s exhibits.js, converted one
// for one onto the site’s kit.

import * as THREE from 'three';
import { createBuilder, mesh, glow, screenMat, hot, clamp, canvasTex, FONT_D, FONT_M } from '../../../../../../lib/three/built/kit';
import { BAYS } from './world';
import { exGroup, live, totem, plinth, standScreen, rig, stop } from './exhibitsKit';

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
