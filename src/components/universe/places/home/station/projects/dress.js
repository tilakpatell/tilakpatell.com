// The Projects station’s set dressing, room by room. The owner’s reference
// station’s dress.js, converted one for one onto the site’s kit.

import * as THREE from 'three';
import { createBuilder, mesh, glow, screenMat, TAU, canvasTex, wrapText, FONT_D, FONT_M, seeded } from '../../../../../../lib/three/built/kit';
import { BAYS } from './world';
import { DECK_C } from './data';

function local(ctx, key) {
  const B = BAYS[key],
    Z = ctx.zones[key],
    g = new THREE.Group(),
    zc = B.front ? 0.7 : 23.3;
  g.position.set(B.cx, 0, zc);
  g.rotation.y = B.front ? 0 : Math.PI;
  Z.group.add(g);
  g.userData.W = (x, y, z) => (B.front ? [B.cx + x, y, zc + z] : [B.cx - x, y, zc - z]);
  return g;
}
const inlay = (tex, col = 0xb89455) =>
  new THREE.MeshStandardMaterial({ map: tex, color: col, transparent: true, metalness: 1, roughness: 0.26, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
function floorInlay(Z, tex, size, x, z, col) {
  const g = new THREE.PlaneGeometry(size, size);
  g.rotateX(-Math.PI / 2);
  const m = mesh(Z.group, g, inlay(tex, col), x, 0.006, z, { cast: false });
  m.renderOrder = 2;
  return m;
}
// Framed print that takes the room light, with a little self-light so it reads in shadow.
function framed(ctx, g, tex, w, h, x, y, z, ry, frame) {
  const f = new THREE.Group();
  f.position.set(x, y, z);
  f.rotation.y = ry;
  g.add(f);
  mesh(f, new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.06), frame, 0, 0, 0);
  mesh(
    f,
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: tex, color: 0x858480, roughness: 0.62, metalness: 0, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.1 }),
    0,
    0,
    0.034,
    { cast: false },
  );
  return f;
}
function bench(b, L, seat, x, z, ry, len = 2.4) {
  const c = Math.cos(ry),
    s = Math.sin(ry),
    at = (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c];
  b.box(L.walnut, len, 0.04, 0.54, x, 0.405, z, { ry });
  const n = Math.round(len / 0.56),
    w = (len - 0.04) / n;
  for (let k = 0; k < n; k++) {
    const [px, pz] = at(-len / 2 + 0.02 + w * (k + 0.5), 0);
    b.box(seat, w - 0.012, 0.12, 0.5, px, 0.485, pz, { ry, round: 0.045 });
  }
  for (const dx of [-len / 2 + 0.2, len / 2 - 0.2]) {
    const [px, pz] = at(dx, 0);
    b.box(L.brass, 0.05, 0.42, 0.46, px, 0.21, pz, { ry });
  }
  b.box(L.brass, len - 0.4, 0.04, 0.04, x, 0.1, z, { ry });
}

// ── promenade ──
export function dressPromenade(ctx) {
  const { L, zones } = ctx,
    Z = zones.prom,
    b = createBuilder(Z.group);
  for (const [zw, s] of [
    [8, 1],
    [16, -1],
  ])
    for (const [x0, x1] of [
      [23.2, 30.75],
      [41.25, 52.75],
      [63.25, 73.9],
    ]) {
      b.bb(L.brushedDark, x0, x1, 0, 0.24, Math.min(zw, zw + s * 0.05), Math.max(zw, zw + s * 0.05));
      b.cyl(L.brass, 0.028, x1 - x0 - 0.5, (x0 + x1) / 2, 0.96, zw + s * 0.44, { rz: Math.PI / 2, seg: 12 });
      for (let x = x0 + 0.8; x < x1 - 0.3; x += 2.15) {
        b.cyl(L.brass, 0.014, 0.44, x, 0.93, zw + s * 0.22, { rx: Math.PI / 2, seg: 8 });
        b.cyl(L.brass, 0.04, 0.02, x, 0.93, zw + s * 0.012, { rx: Math.PI / 2, seg: 12 });
      }
    }
  bench(b, L, L.walnut, 27, 8.62, 0);
  bench(b, L, L.walnut, 68.6, 15.38, 0);
  ctx.blocks.push([26.4, 0, 8.3, 0.8], [27.6, 0, 8.3, 0.8], [68, 0, 15.7, 0.8], [69.2, 0, 15.7, 0.8]);
  // recessed floor uplights at the bay doors
  for (const k of Object.keys(BAYS)) {
    const B = BAYS[k],
      z = B.front ? 8.5 : 15.5;
    for (const dx of [-4.3, 4.3]) {
      b.cyl(L.brass, 0.11, 0.012, B.cx + dx, 0.008, z, { seg: 20 });
      b.cyl(glow(B.accent, 3), 0.075, 0.014, B.cx + dx, 0.01, z, { seg: 20 });
    }
  }
  b.finish();
  const med = canvasTex(1024, 1024, (c, w) => {
    c.clearRect(0, 0, w, w);
    c.strokeStyle = '#fff';
    c.fillStyle = '#fff';
    c.translate(w / 2, w / 2);
    c.lineWidth = 10;
    c.beginPath();
    c.arc(0, 0, 490, 0, 7);
    c.stroke();
    c.lineWidth = 4;
    c.beginPath();
    c.arc(0, 0, 396, 0, 7);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 150, 0, 7);
    c.stroke();
    c.font = `600 54px ${FONT_D}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const txt = 'ORBITAL STATION TP-01  ·  PROMENADE  ·  PROJECT BAYS A  B  C  D  ·  ';
    for (let i = 0; i < txt.length; i++) {
      c.save();
      c.rotate((i / txt.length) * TAU);
      c.fillText(txt[i], 0, -443);
      c.restore();
    }
    for (let k = 0; k < 16; k++) {
      c.save();
      c.rotate((k * TAU) / 16);
      c.beginPath();
      const l = k % 4 === 0 ? 372 : k % 2 === 0 ? 290 : 220,
        hw = k % 4 === 0 ? 34 : 20;
      c.moveTo(0, -l);
      c.lineTo(hw, -150);
      c.lineTo(0, -168);
      c.closePath();
      c.fill();
      c.beginPath();
      c.moveTo(0, -l);
      c.lineTo(-hw, -150);
      c.lineTo(0, -168);
      c.closePath();
      c.globalAlpha = 0.45;
      c.fill();
      c.restore();
    }
    c.font = `700 120px ${FONT_D}`;
    c.fillText('TP', 0, 8);
  });
  floorInlay(Z, med, 5.2, 47, 12);
}

// ── bay A: retro handheld room ──
const SPRITE = [
  '....3333....',
  '...333333...',
  '...3122213..',
  '..31222223..',
  '..31232323..',
  '..31222223..',
  '...3122213..',
  '..33333333..',
  '.3322332233.',
  '.3.333333.3.',
  '...33..33...',
  '..333..333..',
];
function dressA(ctx) {
  const L = ctx.L,
    g = local(ctx, 'bayA'),
    b = createBuilder(g);
  const pm = ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'].map((c, i) => {
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.38, metalness: 0, emissive: c, emissiveIntensity: i > 1 ? 0.22 : 0.05 });
    m.userData.shared = true;
    return m;
  });
  // voxel mural of the runner on the left wall
  const px = 0.26,
    z0 = -4.9,
    y0 = 4.75;
  b.box(L.blackMetal, 0.06, 12 * px + 0.5, 12 * px + 0.5, -7.95, y0 - 6 * px + px / 2, z0 + 6 * px - px / 2);
  SPRITE.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch !== '.') b.box(pm[+ch], 0.07 + +ch * 0.03, px * 0.94, px * 0.94, -7.9 + +ch * 0.015, y0 - j * px, z0 + i * px, { round: 0.02 });
    }),
  );
  // cartridge wall on the right
  const labs = [
    ['CPU_INSTRS', '#c8442f'],
    ['PPU SCANLINE', '#2f6fc8'],
    ['MMIO', '#c89a2f'],
    ['SDL3 60FPS', '#5f8f2a'],
    ['LR35902', '#7a4fc0'],
    ['CMAKE', '#c0623a'],
  ].map(([t, col]) =>
    canvasTex(256, 200, (c, w, h) => {
      c.fillStyle = col;
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,.16)';
      for (let k = 0; k < 6; k++) c.fillRect(0, 96 + k * 18, w, 7);
      c.fillStyle = '#fff';
      c.font = `700 34px ${FONT_D}`;
      c.fillText(t, 14, 52);
      c.font = `500 20px ${FONT_M}`;
      c.fillText('DMG-TP-USA', 14, 84);
    }),
  );
  const cart = new THREE.MeshStandardMaterial({ color: 0x8d8a82, roughness: 0.6, metalness: 0, normalMap: ctx.T.micro.normalMap, normalScale: new THREE.Vector2(0.5, 0.5) });
  cart.userData.shared = true;
  b.box(L.blackMetal, 0.05, 3.1, 4.5, 7.96, 2.6, -3.1);
  for (let r = 0; r < 3; r++) {
    b.box(L.brushedDark, 0.2, 0.04, 4.3, 7.86, 1.42 + r * 0.95, -3.1);
    for (let k = 0; k < 6; k++) {
      const y = 1.78 + r * 0.95,
        z = -4.85 + k * 0.7;
      b.box(cart, 0.1, 0.66, 0.58, 7.88, y, z, { round: 0.025 });
      b.box(cart, 0.11, 0.1, 0.44, 7.875, y + 0.31, z);
      mesh(
        g,
        new THREE.PlaneGeometry(0.44, 0.36),
        new THREE.MeshStandardMaterial({ map: labs[(r * 2 + k) % 6], roughness: 0.35, emissive: 0xffffff, emissiveMap: labs[(r * 2 + k) % 6], emissiveIntensity: 0.18 }),
        7.828,
        y - 0.06,
        z,
        { ry: -Math.PI / 2, cast: false },
      );
    }
  }
  // link cable from the plinth to a wall socket, and a moulded accent band round the room
  const cable = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.4, 0.05, -1.6),
    new THREE.Vector3(4.2, 0.04, -3.4),
    new THREE.Vector3(5.6, 0.04, -3.0),
    new THREE.Vector3(6.9, 0.04, -5.2),
    new THREE.Vector3(7.8, 0.05, -5.6),
    new THREE.Vector3(7.9, 0.6, -5.7),
  ]);
  b.geo(L.plasticGrey, new THREE.TubeGeometry(cable, 80, 0.04, 8), 0, 0, 0);
  b.box(L.plasticGrey, 0.08, 0.3, 0.3, 7.93, 0.68, -5.7, { round: 0.03 });
  for (const s of [-1, 1]) {
    b.box(pm[0], 0.04, 0.34, 13.3, s * 7.96, 0.42, 0);
    b.box(pm[3], 0.045, 0.03, 13.3, s * 7.955, 0.52, 0);
    b.box(pm[2], 0.045, 0.03, 13.3, s * 7.955, 0.44, 0);
  }
  b.finish();
}

// ── bay B: a warm gallery ──
function dressB(ctx) {
  const L = ctx.L,
    g = local(ctx, 'bayB'),
    b = createBuilder(g);
  const diff = (title, lines) =>
    canvasTex(768, 960, (c, w, h) => {
      c.fillStyle = '#f3efe6';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#1c1b19';
      c.font = `700 46px ${FONT_D}`;
      wrapText(c, title, 54, 110, w - 108, 54);
      c.font = `500 25px ${FONT_M}`;
      let y = 250;
      for (const l of lines) {
        const add = l[0] === '+',
          del = l[0] === '-';
        if (add || del) {
          c.fillStyle = add ? '#d9f2dd' : '#f8dada';
          c.fillRect(40, y - 28, w - 80, 38);
        }
        c.fillStyle = add ? '#1a6b2c' : del ? '#a12626' : '#55524c';
        c.fillText(l, 54, y);
        y += 40;
      }
      c.fillStyle = '#8957e5';
      c.beginPath();
      c.roundRect(54, h - 130, 190, 58, 29);
      c.fill();
      c.fillStyle = '#fff';
      c.font = `600 32px ${FONT_D}`;
      c.fillText('Merged', 96, h - 90);
      c.fillStyle = '#8a857b';
      c.font = `500 24px ${FONT_M}`;
      c.fillText('github/awesome-copilot', 270, h - 92);
    });
  const a = diff('Error-recovery hooks for the Copilot SDK', [
    '@@ hooks/recovery.py',
    '+ def on_error(ctx, exc):',
    '+     ctx.log(exc)',
    '+     return ctx.retry(backoff=True)',
    '',
    '+ session.hooks.register(',
    '+     "error", on_error)',
    '',
    '  # recover instead of crashing',
    '+ result = session.run(task)',
  ]);
  const c2 = diff('PyInstaller frozen-build recipe', [
    '@@ recipes/frozen_build.md',
    '+ pyinstaller --onefile app.py \\',
    '+   --collect-all copilot',
    '',
    '- # frozen builds unsupported',
    '+ # frozen builds: see recipe',
    '',
    '+ if getattr(sys, "frozen", False):',
    '+     base = sys._MEIPASS',
  ]);
  framed(ctx, g, a, 1.5, 1.88, -7.93, 2.7, -3.4, Math.PI / 2, L.brass);
  framed(ctx, g, c2, 1.5, 1.88, 7.93, 2.7, -4.6, -Math.PI / 2, L.brass);
  for (const [x, z, ry] of [
    [-7.93, -3.4, 1],
    [7.93, -4.6, -1],
  ]) {
    b.box(L.brass, 0.3, 0.03, 0.03, x - ry * 0.15, 3.95, z);
    b.cyl(L.brass, 0.035, 1.2, x - ry * 0.3, 3.95, z, { rx: Math.PI / 2, seg: 12 });
    b.box(glow(0xffe2b0, 5), 0.02, 0.01, 1.1, x - ry * 0.3, 3.912, z);
  }
  bench(b, L, L.leather, -5.4, 4.7, 0.35, 2.2);
  ctx.blocks.push([...g.userData.W(-5.9, 0, 4.9), 0.8], [...g.userData.W(-4.9, 0, 4.5), 0.8]);
  // brass skirting and a picture rail
  for (const s of [-1, 1]) {
    b.box(L.brass, 0.03, 0.12, 13.3, s * 7.97, 0.2, 0);
    b.box(L.brass, 0.03, 0.05, 13.3, s * 7.97, 4.6, 0);
  }
  // rug under the star
  b.cyl(L.fabricRed, 3.4, 0.02, 0, 0.012, -1, { seg: 64, tile: 0.5 }).cyl(L.brass, 3.44, 0.018, 0, 0.01, -1, { seg: 64, open: true });
  b.finish();
}

// ── bay C: data hall ──
function dressC(ctx) {
  const L = ctx.L,
    g = local(ctx, 'bayC'),
    b = createBuilder(g),
    R = seeded(41);
  const cab = [0x3ee6b0, 0xff8a3a, 0x8fa3b8, 0x3ee6b0, 0xe6e6e6, 0x2f7fff].map((c) => {
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0 });
    m.userData.shared = true;
    return m;
  });
  for (const s of [-1, 1]) {
    for (let k = 0; k < 7; k++) b.cyl(cab[(k + (s > 0 ? 2 : 0)) % 6], 0.028, 9.5, s * 5.6 + (k - 3) * 0.062, 5.84 + (k % 2) * 0.03, -0.9, { rx: Math.PI / 2, seg: 8 });
    for (let z = -5.3; z <= 3.6; z += 1.1) {
      b.box(L.steel, 0.52, 0.02, 0.04, s * 5.6, 5.8, z);
      b.cyl(L.steel, 0.012, 0.62, s * 5.84, 6.15, z, { seg: 6 });
      b.cyl(L.steel, 0.012, 0.62, s * 5.36, 6.15, z, { seg: 6 });
    }
    // drops from the tray into each rack
    for (const z of [-4.0, -0.9, 2.2]) for (let k = 0; k < 3; k++) b.cyl(cab[(k * 2 + 1) % 6], 0.022, 3.1, s * 5.52 + k * 0.06, 4.2, z + 0.5 + k * 0.05, { seg: 6 });
    // cooling unit in the back corner
    b.box(L.pWhite, 1.3, 2.5, 0.8, s * 7.25, 1.25, -5.95, { round: 0.03 })
      .box(L.blackMetal, 1.1, 0.9, 0.04, s * 7.25, 1.9, -5.54)
      .box(L.brushedDark, 1.34, 0.12, 0.84, s * 7.25, 0.06, -5.95);
    for (let y = 1.52; y < 2.3; y += 0.09) b.box(L.steel, 1.04, 0.03, 0.05, s * 7.25, y, -5.52, { rx: 0.5 });
    b.box(glow(0x3ee6b0, 4), 0.16, 0.03, 0.01, s * 7.25 - 0.4, 1.2, -5.545).box(glow(0x6fd6ff, 3), 0.34, 0.12, 0.01, s * 7.25 + 0.25, 1.2, -5.545);
    b.cyl(L.steel, 0.12, 3.4, s * 7.25, 4.2, -6.1, { seg: 16 });
  }
  // fire-suppression main and sprinkler heads
  b.cyl(L.pRed, 0.05, 13, 0, 6.2, 2.9, { rz: Math.PI / 2, seg: 12 });
  for (const x of [-4, 0, 4]) {
    b.cyl(L.pRed, 0.03, 0.22, x, 6.08, 2.9, { seg: 8 });
    b.cyl(L.brass, 0.05, 0.03, x, 5.96, 2.9, { seg: 10 });
  }
  // floor grommets with cable bundles between racks and vault
  for (const s of [-1, 1])
    for (const z of [-4.0, -0.9, 2.2]) {
      b.cyl(L.rubber, 0.16, 0.03, s * 4.3, 0.016, z + 0.6, { seg: 20 });
      b.cyl(cab[Math.floor(R() * 6)], 0.05, 0.3, s * 4.3, 0.14, z + 0.6, { seg: 8, rz: s * 0.3 });
    }
  b.finish();
}

// ── bay D: hackathon corner ──
function dressD(ctx) {
  const L = ctx.L,
    g = local(ctx, 'bayD'),
    b = createBuilder(g);
  const wb = canvasTex(2048, 1152, (c, w, h) => {
    c.fillStyle = '#f4f5f3';
    c.fillRect(0, 0, w, h);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const R = seeded(5),
      box = (x, y, bw, bh, t, col) => {
        c.strokeStyle = col;
        c.lineWidth = 7;
        c.beginPath();
        c.moveTo(x + R() * 6, y + R() * 6);
        c.lineTo(x + bw + R() * 8, y + R() * 6);
        c.lineTo(x + bw + R() * 6, y + bh + R() * 8);
        c.lineTo(x + R() * 8, y + bh + R() * 6);
        c.closePath();
        c.stroke();
        c.fillStyle = col;
        c.font = `600 56px ${FONT_D}`;
        c.textAlign = 'center';
        t.split('|').forEach((l, i, a) => c.fillText(l, x + bw / 2, y + bh / 2 + 20 + (i - (a.length - 1) / 2) * 62));
      };
    const arrow = (x0, y0, x1, y1, t, col) => {
      c.strokeStyle = col;
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(x0, y0);
      c.lineTo(x1, y1);
      c.stroke();
      const a = Math.atan2(y1 - y0, x1 - x0);
      for (const s of [-0.45, 0.45]) {
        c.beginPath();
        c.moveTo(x1, y1);
        c.lineTo(x1 - Math.cos(a + s) * 34, y1 - Math.sin(a + s) * 34);
        c.stroke();
      }
      c.fillStyle = col;
      c.font = `500 38px ${FONT_M}`;
      c.textAlign = 'center';
      c.fillText(t, (x0 + x1) / 2, (y0 + y1) / 2 - 20);
    };
    c.fillStyle = '#1b2a44';
    c.font = `700 84px ${FONT_D}`;
    c.textAlign = 'left';
    c.fillText('DEVSPACE', 80, 130);
    c.fillStyle = '#c23b3b';
    c.font = `600 44px ${FONT_M}`;
    c.fillText('36 hrs  ·  HackBeanpot', 560, 124);
    box(90, 260, 430, 230, 'React|editor', '#1b2a44');
    box(800, 260, 460, 230, 'Spring Boot|WebSockets', '#1b2a44');
    box(1540, 260, 420, 230, 'Docker|+ CUDA', '#1f6b4a');
    box(1540, 700, 420, 220, 'Jetson Nano', '#1f6b4a');
    box(90, 700, 430, 220, '3 cursors|1 file', '#c23b3b');
    arrow(530, 350, 790, 350, 'ops', '#1b2a44');
    arrow(790, 420, 530, 420, 'sync', '#c23b3b');
    arrow(1270, 375, 1530, 375, 'run', '#1f6b4a');
    arrow(1750, 500, 1750, 690, 'GPU', '#1f6b4a');
    arrow(300, 690, 300, 500, '', '#c23b3b');
    c.fillStyle = '#c23b3b';
    c.font = `600 48px ${FONT_M}`;
    c.textAlign = 'left';
    c.font = `600 42px ${FONT_M}`;
    c.fillText('conflict → rebase → rebroadcast', 620, 800);
    c.fillStyle = '#1f6b4a';
    c.fillText('C++ / Python / CUDA in one box', 620, 880);
    c.strokeStyle = '#c23b3b';
    c.lineWidth = 6;
    c.beginPath();
    c.ellipse(1230, 1030, 250, 60, -0.03, 0, 7);
    c.stroke();
    c.fillStyle = '#c23b3b';
    c.font = `700 60px ${FONT_D}`;
    c.textAlign = 'center';
    c.fillText('1st place!', 1230, 1050);
  });
  const board = new THREE.Group();
  board.position.set(-7.9, 2.55, 2.2);
  board.rotation.y = Math.PI / 2;
  g.add(board);
  mesh(board, new THREE.BoxGeometry(4.2, 2.42, 0.05), L.steel, 0, 0, 0);
  const wm = new THREE.MeshPhysicalMaterial({ map: wb, roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0xffffff, emissiveMap: wb, emissiveIntensity: 0.22 });
  wm.userData.envI = 0.7;
  mesh(board, new THREE.PlaneGeometry(4.08, 2.3), wm, 0, 0, 0.028, { cast: false });
  mesh(board, new THREE.BoxGeometry(2.2, 0.03, 0.1), L.steel, 0, -1.24, 0.07);
  const mk = [0xc23b3b, 0x1b2a44, 0x1f6b4a].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4 }));
  mk.forEach((m, i) => mesh(board, new THREE.CylinderGeometry(0.014, 0.014, 0.13, 10), m, -0.5 + i * 0.22, -1.21, 0.08, { rz: Math.PI / 2 }));
  const notes = [0xffe066, 0xff9ecb, 0x9be7ff, 0xb9f27c, 0xffe066, 0xff9ecb];
  notes.forEach((c, i) => {
    const n = mesh(
      board,
      new THREE.PlaneGeometry(0.2, 0.2),
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, side: THREE.DoubleSide }),
      2.25 + (i % 2) * 0.26,
      0.8 - Math.floor(i / 2) * 0.3,
      0.04,
      { cast: false },
    );
    n.rotation.z = (((i * 37) % 11) - 5) * 0.03;
    n.rotation.x = -0.06;
  });
  // desk with a laptop, cans and a pizza box
  const dx = 5.7,
    dz = 4.0;
  b.box(L.walnut, 2.1, 0.05, 0.95, dx, 0.76, dz, { ry: -0.4 });
  for (const [ax, az] of [
    [-0.9, -0.38],
    [0.9, -0.38],
    [-0.9, 0.38],
    [0.9, 0.38],
  ]) {
    const c = Math.cos(-0.4),
      s = Math.sin(-0.4);
    b.cyl(L.blackMetal, 0.025, 0.74, dx + ax * c + az * s, 0.37, dz - ax * s + az * c, { seg: 8 });
  }
  const lap = new THREE.Group();
  lap.position.set(dx - 0.1, 0.79, dz);
  lap.rotation.y = -0.4 + Math.PI + 0.2;
  g.add(lap);
  mesh(lap, new THREE.BoxGeometry(0.46, 0.018, 0.32), L.steel, 0, 0, 0);
  const scr = canvasTex(512, 320, (c, w, h) => {
    c.fillStyle = '#0b1220';
    c.fillRect(0, 0, w, h);
    c.font = `500 20px ${FONT_M}`;
    [
      '__global__ void saxpy(',
      '    int n, float a,',
      '    float* x, float* y) {',
      '  int i = blockIdx.x',
      '        * blockDim.x',
      '        + threadIdx.x;',
      '  if (i < n)',
      '    y[i] = a*x[i] + y[i];',
      '}',
    ].forEach((l, i) => {
      c.fillStyle = i === 0 ? '#ff9aa8' : i < 3 ? '#c7a6ff' : '#dfe8f0';
      c.fillText(l, 18, 40 + i * 30);
    });
    c.fillStyle = '#ffb454';
    c.fillRect(250, 228, 3, 26);
  });
  const lid = new THREE.Group();
  lid.position.set(0, 0.01, -0.16);
  lid.rotation.x = -0.32;
  lap.add(lid);
  mesh(lid, new THREE.BoxGeometry(0.46, 0.3, 0.012), L.steel, 0, 0.15, 0);
  mesh(lid, new THREE.PlaneGeometry(0.43, 0.27), screenMat(scr, 1.6, { transparent: false, side: THREE.FrontSide }), 0, 0.15, 0.0065, { cast: false }).material.depthWrite = true;
  const can = [0x1f8f4a, 0x1f8f4a, 0xd92b2b, 0x1f8f4a].map((c) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.85, roughness: 0.3 }));
  [
    [0.55, 0.2, 0],
    [0.68, 0.08, 0],
    [0.72, 0.3, 0],
    [-0.75, -0.25, 1],
  ].forEach(([ax, az, tip], i) => {
    const c = Math.cos(-0.4),
      s = Math.sin(-0.4),
      m = mesh(g, new THREE.CylinderGeometry(0.033, 0.033, 0.16, 16), can[i], dx + ax * c + az * s, tip ? 0.82 : 0.865, dz - ax * s + az * c);
    if (tip) m.rotation.z = Math.PI / 2;
    mesh(g, new THREE.CylinderGeometry(0.03, 0.03, 0.002, 16), L.steel, m.position.x, tip ? 0.82 : 0.946, m.position.z).visible = !tip;
  });
  const pz = canvasTex(256, 256, (c, w) => {
    c.fillStyle = '#c9a877';
    c.fillRect(0, 0, w, w);
    c.strokeStyle = '#a33';
    c.lineWidth = 8;
    c.beginPath();
    c.arc(128, 128, 84, 0, 7);
    c.stroke();
    c.fillStyle = '#a33';
    c.font = `700 40px ${FONT_D}`;
    c.textAlign = 'center';
    c.fillText('PIZZA', 128, 120);
    c.font = `600 22px ${FONT_M}`;
    c.fillText('fuel for hour 30', 128, 158);
  });
  const pb = mesh(
    g,
    new THREE.BoxGeometry(0.46, 0.045, 0.46),
    [0, 0, 0, 0, 0, 0].map((_, i) => new THREE.MeshStandardMaterial(i === 2 ? { map: pz, roughness: 0.85 } : { color: 0xc9a877, roughness: 0.85 })),
    dx - 0.55 * Math.cos(-0.4) + 0.1,
    0.81,
    dz + 0.55 * Math.sin(-0.4) + 0.22,
  );
  pb.rotation.y = 0.5;
  // desk lamp: the only warm light in the room
  const lamp = new THREE.Group();
  lamp.position.set(6.016, 0.785, 3.765);
  lamp.rotation.y = -0.4;
  g.add(lamp);
  mesh(lamp, new THREE.CylinderGeometry(0.095, 0.105, 0.022, 24), L.blackMetal, 0, 0.011, 0);
  mesh(lamp, new THREE.CylinderGeometry(0.011, 0.011, 0.52, 10), L.brass, 0, 0.28, 0);
  mesh(lamp, new THREE.CylinderGeometry(0.011, 0.011, 0.34, 10), L.brass, 0, 0.54, 0.16, { rx: Math.PI / 2 });
  mesh(lamp, new THREE.CylinderGeometry(0.045, 0.095, 0.11, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x1c1d20, metalness: 0.6, roughness: 0.45, side: THREE.DoubleSide }), 0, 0.5, 0.32);
  mesh(lamp, new THREE.CylinderGeometry(0.04, 0.04, 0.012, 20), glow(0xffd9a0, 9), 0, 0.47, 0.32, { cast: false });
  // stool
  b.cyl(L.blackMetal, 0.2, 0.05, dx + 0.2, 0.52, dz + 1.0, { seg: 24 })
    .cyl(L.steel, 0.025, 0.5, dx + 0.2, 0.25, dz + 1.0, { seg: 8 })
    .cyl(L.blackMetal, 0.22, 0.03, dx + 0.2, 0.015, dz + 1.0, { seg: 24 });
  ctx.blocks.push([...g.userData.W(dx - 0.5, 0, dz), 0.85], [...g.userData.W(dx + 0.5, 0, dz - 0.2), 0.85]);
  for (const s of [-1, 1]) b.box(L.steel, 0.03, 0.14, 13.3, s * 7.97, 0.2, 0);
  b.finish();
}

export function dressBays(ctx) {
  dressA(ctx);
  dressB(ctx);
  dressC(ctx);
  dressD(ctx);
}

// ── observation deck ──
export function dressDeck(ctx) {
  const { L, zones } = ctx,
    Z = zones.deck,
    b = createBuilder(Z.group),
    [cx, cz] = DECK_C;
  const chart = canvasTex(2048, 2048, (c, w) => {
    c.clearRect(0, 0, w, w);
    c.translate(w / 2, w / 2);
    c.strokeStyle = '#fff';
    c.fillStyle = '#fff';
    for (const [r, lw] of [
      [1010, 8],
      [960, 3],
      [640, 3],
      [330, 5],
    ]) {
      c.lineWidth = lw;
      c.beginPath();
      c.arc(0, 0, r, 0, 7);
      c.stroke();
    }
    for (let k = 0; k < 72; k++) {
      c.save();
      c.rotate((k * TAU) / 72);
      c.fillRect(-2, -1004, k % 6 === 0 ? 5 : 3, k % 6 === 0 ? 54 : 26);
      c.restore();
    }
    c.font = `600 40px ${FONT_M}`;
    c.textAlign = 'center';
    for (let k = 0; k < 12; k++) {
      c.save();
      c.rotate((k * TAU) / 12);
      c.fillText(String(k * 30).padStart(3, '0'), 0, -905);
      c.restore();
    }
    const R = seeded(23),
      stars = [];
    for (let i = 0; i < 90; i++) {
      const a = R() * TAU,
        r = 360 + R() * 560;
      stars.push([Math.cos(a) * r, Math.sin(a) * r, 2 + R() * R() * 9]);
    }
    for (const [x, y, s] of stars) {
      c.beginPath();
      c.arc(x, y, s, 0, 7);
      c.fill();
    }
    c.lineWidth = 2.5;
    c.globalAlpha = 0.8;
    for (let i = 0; i < 16; i++) {
      let a = stars[Math.floor(R() * 90)];
      c.beginPath();
      c.moveTo(a[0], a[1]);
      for (let k = 0; k < 3; k++) {
        let best = null,
          bd = 1e9;
        for (const s of stars) {
          const d = Math.hypot(s[0] - a[0], s[1] - a[1]);
          if (d > 40 && d < bd && R() < 0.7) {
            bd = d;
            best = s;
          }
        }
        if (!best || bd > 330) break;
        c.lineTo(best[0], best[1]);
        a = best;
      }
      c.stroke();
    }
  });
  floorInlay(Z, chart, 21.5, cx, cz);
  // brass refractor on a walnut tripod, aimed out of the south glass
  const tx = 80.2,
    tz = 0.4,
    tel = new THREE.Group();
  tel.position.set(tx, 0, tz);
  Z.group.add(tel);
  const strut = (mat, a, c, r, r2 = r) => {
    const A = new THREE.Vector3(...a),
      C = new THREE.Vector3(...c),
      d = C.clone().sub(A),
      m = mesh(tel, new THREE.CylinderGeometry(r2, r, d.length(), 14), mat);
    m.position.copy(A).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return m;
  };
  for (let k = 0; k < 3; k++) {
    const a = (k * TAU) / 3 + 0.52,
      cx2 = Math.cos(a),
      sz = Math.sin(a);
    strut(L.walnut, [cx2 * 0.62, 0.03, sz * 0.62], [cx2 * 0.07, 1.16, sz * 0.07], 0.03, 0.024);
    strut(L.brass, [cx2 * 0.64, 0, sz * 0.64], [cx2 * 0.6, 0.07, sz * 0.6], 0.036, 0.034);
    strut(L.brass, [cx2 * 0.12, 1.07, sz * 0.12], [cx2 * 0.075, 1.15, sz * 0.075], 0.034);
    strut(L.brass, [cx2 * 0.36, 0.52, sz * 0.36], [0, 0.46, 0], 0.009);
  }
  mesh(tel, new THREE.CylinderGeometry(0.1, 0.11, 0.07, 24), L.brass, 0, 1.19, 0);
  mesh(tel, new THREE.CylinderGeometry(0.05, 0.05, 0.09, 16), L.brass, 0, 0.46, 0);
  mesh(tel, new THREE.CylinderGeometry(0.04, 0.05, 0.2, 20), L.brass, 0, 1.32, 0);
  for (const s of [-1, 1]) mesh(tel, new THREE.BoxGeometry(0.018, 0.26, 0.1), L.brass, s * 0.115, 1.5, 0);
  mesh(tel, new THREE.BoxGeometry(0.25, 0.02, 0.1), L.brass, 0, 1.38, 0);
  for (const s of [-1, 1]) mesh(tel, new THREE.CylinderGeometry(0.035, 0.035, 0.03, 16), L.blackMetal, s * 0.135, 1.56, 0, { rz: Math.PI / 2 });
  const tube = new THREE.Group();
  tube.position.set(0, 1.56, 0);
  tube.rotation.x = -(Math.PI / 2 - 0.4);
  tel.add(tube);
  const ty = (mat, r, h, y, r2 = r, x = 0, z = 0) => mesh(tube, new THREE.CylinderGeometry(r2, r, h, 32), mat, x, y, z);
  ty(L.brass, 0.082, 1.5, 0.12);
  ty(L.blackMetal, 0.1, 0.3, 0.98);
  ty(L.brass, 0.104, 0.022, 0.84);
  ty(L.brass, 0.104, 0.022, 1.125);
  for (const y of [-0.52, -0.1, 0.42]) ty(L.brass, 0.089, 0.03, y);
  mesh(tube, new THREE.CircleGeometry(0.092, 32), new THREE.MeshPhysicalMaterial({ color: 0x0a1430, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02 }), 0, 1.1, 0, {
    rx: -Math.PI / 2,
    cast: false,
  });
  ty(L.brass, 0.06, 0.16, -0.71, 0.082);
  ty(L.brass, 0.046, 0.22, -0.9);
  ty(L.blackMetal, 0.05, 0.05, -0.8);
  ty(L.blackMetal, 0.03, 0.12, -1.07);
  ty(L.blackMetal, 0.036, 0.03, -1.13);
  ty(L.brass, 0.028, 0.46, 0.0, 0.028, 0, 0.14);
  ty(L.blackMetal, 0.033, 0.08, 0.25, 0.033, 0, 0.14);
  for (const y of [-0.16, 0.14]) ty(L.brass, 0.012, 0.08, y, 0.012, 0, 0.105).rotation.x = Math.PI / 2;
  mesh(tube, new THREE.CylinderGeometry(0.02, 0.02, 0.09, 12), L.blackMetal, 0.1, -0.8, 0, { rz: Math.PI / 2 });
  mesh(tube, new THREE.CylinderGeometry(0.03, 0.03, 0.02, 16), L.blackMetal, 0.15, -0.8, 0, { rz: Math.PI / 2 });
  ctx.blocks.push([tx, 0, tz, 0.8]);
  // low leather benches facing the east glass
  for (const z of [6.5, 17.5]) {
    bench(b, L, L.leather, 97.6, z, Math.PI / 2, 3.2);
    ctx.blocks.push([97.6, 0, z - 0.9, 0.75], [97.6, 0, z + 0.9, 0.75]);
  }
  // copper dado and skirting on the solid walls
  b.bb(L.copper, 74.0, 74.03, 1.02, 1.06, 15.6, 26).bb(L.copper, 74.0, 100, 1.02, 1.06, 25.97, 26.0).bb(L.copper, 74.0, 74.03, 1.02, 1.06, -2, 8.4);
  b.bb(L.blackMetal, 74.0, 74.04, 0, 0.2, 15.6, 26).bb(L.blackMetal, 74.0, 100, 0, 0.2, 25.96, 26.0).bb(L.blackMetal, 74.0, 74.04, 0, 0.2, -2, 8.4);
  b.finish();
}
