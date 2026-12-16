// The Projects station’s other rooms: the promenade, the four project bays
// and the observation deck. Part of the owner’s reference station’s world.js,
// converted one for one onto the site’s kit.

import * as THREE from 'three';
import { createBuilder, mesh, glow, canvasTex, wrapText, FONT_D, FONT_M } from '../../../../../../lib/three/built/kit';
import { BAYS, floor, sign, hex } from './worldKit';

// ── promenade ──
export function buildPromenade(ctx) {
  const { L, zones } = ctx,
    Z = zones.prom,
    b = createBuilder(Z.group);
  const M = L.rm.prom;
  floor(ctx, Z, M.floor, 22.9, 74.1, 7.4, 16.6);
  for (const [z0, z1] of [
    [7.4, 8],
    [16, 16.6],
  ]) {
    for (const [x0, x1] of [
      [22.95, 31],
      [41, 53],
      [63, 74],
    ])
      b.bb(M.wall, x0, x1, 0, 5, z0, z1);
    for (const [x0, x1] of [
      [31, 41],
      [53, 63],
    ])
      b.bb(M.wall, x0, x1, 4.2, 5, z0, z1);
  }
  b.bb(M.ceil, 22.95, 74.05, 5, 5.6, 7.4, 16.6);
  b.box(L.hull, 51, 0.14, 2.6, 48.5, 4.93, 12);
  for (const z of [9.25, 14.75]) {
    b.box(glow(0xfff2e0, 5.5), 50.8, 0.05, 0.24, 48.5, 4.97, z);
    b.box(L.hull, 51, 0.1, 0.08, 48.5, 4.95, z + 0.19).box(L.hull, 51, 0.1, 0.08, 48.5, 4.95, z - 0.19);
  }
  for (const [x0, x1] of [
    [23, 31],
    [41, 53],
    [63, 74],
  ])
    for (const z of [8.05, 15.95]) b.box(glow(0x7fd4ff, 2.6), x1 - x0 - 0.3, 0.035, 0.035, (x0 + x1) / 2, 0.07, z);
  for (const x of [24.4, 30.5, 41.5, 47, 52.5, 63.5, 68.2, 72.9]) {
    for (const z of [8.16, 15.84]) {
      b.box(L.hull, 0.5, 5, 0.32, x, 2.5, z);
      b.box(glow(0xffb454, 2.6), 0.05, 3.6, 0.03, x, 2.3, z + (z < 12 ? 0.17 : -0.17));
    }
    b.box(L.hull, 0.5, 0.32, 8, x, 4.84, 12);
  }
  // bay door trims
  for (const key of Object.keys(BAYS)) {
    const B = BAYS[key],
      zw = B.front ? 7.7 : 16.3,
      zf = B.front ? 8.02 : 15.98,
      ry = B.front ? 0 : Math.PI;
    for (const s of [-1, 1]) b.box(L.brushedDark, 0.3, 4.2, 0.76, B.cx + s * 4.85, 2.1, zw);
    b.box(L.brushedDark, 10, 0.2, 0.76, B.cx, 4.1, zw);
    b.box(glow(B.accent, 2.4), 9.4, 0.04, 0.05, B.cx, 3.98, zw + (B.front ? 0.36 : -0.36));
    const t = canvasTex(1024, 128, (c, w, h) => {
      c.fillStyle = '#05080c';
      c.fillRect(0, 0, w, h);
      c.fillStyle = hex(B.accent);
      c.fillRect(0, 0, 150, h);
      c.fillStyle = '#05080c';
      c.font = `700 84px ${FONT_D}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(B.code, 75, h / 2 + 6);
      c.fillStyle = '#eef4fa';
      let fs = 58;
      c.font = `600 ${fs}px ${FONT_D}`;
      while (c.measureText(B.name).width > w - 220 && fs > 30) {
        fs -= 2;
        c.font = `600 ${fs}px ${FONT_D}`;
      }
      c.textAlign = 'left';
      c.fillText(B.name, 186, h / 2 + 5);
    });
    sign(ctx, Z, 5.6, 0.7, B.cx, 4.6, zf, ry, t, 1.8, false);
  }
  // wall boards between the bay doors
  const boardBg = (c, w, h, title, col) => {
    c.fillStyle = '#060a0f';
    c.fillRect(0, 0, w, h);
    c.fillStyle = col;
    c.fillRect(0, 0, w, 10);
    c.font = `500 34px ${FONT_M}`;
    c.fillText(title, 56, 82);
  };
  const skills = canvasTex(2048, 640, (c, w, h) => {
    boardBg(c, w, h, 'TECHNICAL SKILLS', '#6fd6ff');
    const rows = [
      ['Languages', ['Python', 'C/C++', 'Java', 'C#/.NET', 'SQL', 'Assembly (x86)', 'JavaScript']],
      ['Frameworks', ['FastAPI', 'Spring Boot', 'React', 'Node.js', 'PyTorch', 'LangGraph', 'Qt/PySide6']],
      ['Tools & platforms', ['AWS (Redshift, Bedrock)', 'Docker', 'Git', 'Linux', 'GitHub Actions', 'MongoDB', 'Grafana', 'MCP']],
    ];
    rows.forEach((r, i) => {
      const y = 190 + i * 150;
      c.fillStyle = '#eef4fa';
      c.font = `600 52px ${FONT_D}`;
      c.fillText(r[0], 56, y);
      let x = 56;
      c.font = `500 36px ${FONT_M}`;
      for (const s of r[1]) {
        const tw = c.measureText(s).width + 36;
        c.strokeStyle = 'rgba(111,214,255,.55)';
        c.lineWidth = 2;
        c.strokeRect(x, y + 24, tw, 58);
        c.fillStyle = '#bfe6fb';
        c.fillText(s, x + 18, y + 66);
        x += tw + 16;
      }
    });
  });
  sign(ctx, Z, 8.4, 2.62, 47, 2.45, 8.02, 0, skills, 1.3);
  const edu = canvasTex(2048, 640, (c, w, h) => {
    boardBg(c, w, h, 'EDUCATION', '#ffb454');
    c.fillStyle = '#eef4fa';
    c.font = `700 96px ${FONT_D}`;
    c.fillText('Northeastern University', 56, 210);
    c.fillStyle = '#9fb3c6';
    c.font = `500 50px ${FONT_D}`;
    c.fillText('B.S. Computer Science  ·  GPA 3.6 / 4.0  ·  Boston, MA  ·  May 2027', 56, 290);
    c.fillStyle = '#ffb454';
    c.font = `500 34px ${FONT_M}`;
    c.fillText('COURSEWORK', 56, 400);
    c.fillStyle = '#dfe8f0';
    c.font = `500 44px ${FONT_D}`;
    wrapText(c, 'Grad AI  ·  Grad HPC  ·  Algorithms  ·  Computer Systems  ·  Systems Security  ·  Robotics  ·  Theory of Computation', 56, 470, w - 112, 62);
  });
  sign(ctx, Z, 8.4, 2.62, 47, 2.45, 15.98, Math.PI, edu, 1.3);
  const dir = canvasTex(1024, 640, (c, w, h) => {
    boardBg(c, w, h, 'STATION DIRECTORY', '#ffb454');
    [
      ['A', 'Game Boy emulator', '#9bbc0f'],
      ['B', 'Open source', '#ffc35a'],
      ['C', 'GPU checkpoint-restart', '#3ee6b0'],
      ['D', 'Devspace', '#6aa8ff'],
      ['▶', 'Mission log deck', '#eef4fa'],
    ].forEach((r, i) => {
      const y = 180 + i * 96;
      c.fillStyle = r[2];
      c.fillRect(56, y - 54, 70, 70);
      c.fillStyle = '#05080c';
      c.font = `700 52px ${FONT_D}`;
      c.textAlign = 'center';
      c.fillText(r[0], 91, y);
      c.textAlign = 'left';
      c.fillStyle = '#eef4fa';
      c.font = `600 52px ${FONT_D}`;
      c.fillText(r[1], 160, y);
    });
  });
  sign(ctx, Z, 4.2, 2.62, 27.4, 2.45, 15.98, Math.PI, dir, 1.3);
  const ml = canvasTex(1024, 640, (c, w, h) => {
    boardBg(c, w, h, 'AHEAD', '#6fd6ff');
    c.fillStyle = '#eef4fa';
    c.font = `700 120px ${FONT_D}`;
    c.fillText('MISSION LOG', 56, 250);
    c.fillStyle = '#9fb3c6';
    c.font = `500 46px ${FONT_D}`;
    wrapText(c, 'Five roles, 2025 to present: SRC, Pendar, Bose, RTX, AWS', 56, 340, w - 112, 60);
    c.fillStyle = '#6fd6ff';
    c.font = `700 150px ${FONT_D}`;
    c.fillText('▶', 820, 560);
  });
  sign(ctx, Z, 4.2, 2.62, 68.3, 2.45, 8.02, 0, ml, 1.3);
  b.finish();
  Z.rig = {
    spots: [
      { p: [27, 4.7, 12], t: [27.5, 0, 12], c: 0xfff0dc, i: 260, a: 1.0, pen: 0.8, d: 14 },
      { p: [47, 4.7, 12], t: [47, 0, 12], c: 0xfff0dc, i: 260, a: 1.0, pen: 0.8, d: 14 },
      { p: [36, 4.7, 12], t: [36, 0, 12], c: 0xfff0dc, i: 220, a: 1.0, pen: 0.8, d: 14 },
      { p: [58, 4.7, 12], t: [58, 0, 12], c: 0xfff0dc, i: 220, a: 1.0, pen: 0.8, d: 14 },
    ],
    points: [
      { p: [68, 3.6, 12], c: 0xfff0dc, i: 40, d: 14 },
      { p: [41.5, 3, 12], c: 0xffe6cc, i: 16, d: 10 },
      { p: [52.5, 3, 12], c: 0xffe6cc, i: 16, d: 10 },
      { p: [31, 3, 12], c: 0xffe6cc, i: 16, d: 10 },
    ],
  };
}

// ── project bays ──
export function buildBay(ctx, key) {
  const { L, zones } = ctx,
    Z = zones[key],
    B = BAYS[key],
    b = createBuilder(Z.group),
    cx = B.cx,
    H = 6.5;
  const M = L.rm[key];
  const z0 = B.front ? -6 : 16.6,
    z1 = B.front ? 7.4 : 30;
  floor(ctx, Z, M.floor, cx - 8, cx + 8, z0, z1);
  for (const s of [-1, 1]) b.bb(M.wall, cx + (s < 0 ? -8.6 : 8), cx + (s < 0 ? -8 : 8.6), 0, H, z0 - 0.6, z1 + (B.front ? 0.6 : 0));
  if (!B.front) b.bb(M.wall, cx - 8.6, cx + 8.6, 0, H, 30, 30.6);
  else {
    b.bb(M.wall, cx - 8.6, cx - 6, 0, H, -6.6, -6).bb(M.wall, cx + 6, cx + 8.6, 0, H, -6.6, -6);
    b.bb(M.wall, cx - 6, cx + 6, 0, 0.7, -6.6, -6).bb(M.wall, cx - 6, cx + 6, 5.5, H, -6.6, -6);
    b.bb(L.brushedDark, cx - 6, cx + 6, 0.7, 0.82, -6.7, -5.9).bb(L.brushedDark, cx - 6, cx + 6, 5.38, 5.5, -6.7, -5.9);
    for (const x of [-6, -2, 2, 6]) b.box(L.brushedDark, 0.14, 4.8, 0.5, cx + x * 0.99, 3.1, -6.3);
    const gl = mesh(Z.group, new THREE.PlaneGeometry(12, 4.8), L.glass, cx, 3.1, -6.3, { cast: false, recv: false });
    ctx.noAO.push(gl);
  }
  b.bb(M.wall, cx - 8.6, cx + 8.6, 5, H, B.front ? 7.4 : 16, B.front ? 8 : 16.6);
  b.bb(M.ceil, cx - 8.6, cx + 8.6, H, H + 0.6, z0 - 0.6, z1 + 0.6);
  // cove lights
  const zc = (z0 + z1) / 2,
    dz = (z1 - z0) / 2 - 1.5;
  for (const s of [-1, 1]) {
    b.box(glow(0xfff2e0, 4.5), 12.6, 0.05, 0.16, cx, H - 0.03, zc + s * dz);
    b.box(glow(0xfff2e0, 4.5), 0.16, 0.05, dz * 2, cx + s * 6.4, H - 0.03, zc);
  }
  b.box(L.hull, 9, 0.14, 0.14, cx, H - 0.5, zc).box(L.hull, 0.14, 0.14, dz * 2 - 2, cx, H - 0.5, zc);
  for (const s of [-1, 1]) b.box(L.hull, 0.14, 0.14, dz * 2 - 2, cx + s * 3.4, H - 0.5, zc);
  for (const [dx, dzz] of [
    [-3.4, -2.5],
    [3.4, -2.5],
    [-3.4, 2.5],
    [3.4, 2.5],
    [0, 0],
  ]) {
    b.cyl(L.blackMetal, 0.14, 0.34, cx + dx, H - 0.72, zc + dzz, { seg: 16 });
    b.cyl(glow(0xfff2e0, 8), 0.1, 0.02, cx + dx, H - 0.9, zc + dzz, { seg: 16 });
  }
  // fins + accent base line
  for (const s of [-1, 1]) {
    if (key === 'bayC') for (let z = z0 + 1.2; z < z1 - 0.5; z += 2.4) b.box(L.brushedDark, 0.12, H, 0.2, cx + s * 7.93, H / 2, z);
    b.box(glow(B.accent, 2), 0.03, 0.04, z1 - z0 - 0.4, cx + s * 7.96, 0.08, zc);
  }
  if (!B.front) b.box(glow(B.accent, 2), 15.6, 0.04, 0.03, cx, 0.08, 29.96);
  b.finish();
}

// ── observation deck ──
export function buildDeck(ctx) {
  const { L, zones } = ctx,
    Z = zones.deck,
    b = createBuilder(Z.group),
    H = 8;
  const M = L.rm.deck;
  floor(ctx, Z, M.floor, 73.4, 100, -2, 26);
  b.bb(M.wall, 73.4, 74, 0, H, -2.6, 8.5).bb(M.wall, 73.4, 74, 0, H, 15.5, 26.6).bb(M.wall, 73.4, 74, 4.4, H, 8.5, 15.5);
  b.bb(M.wall, 73.4, 100.6, 0, H, 26, 26.6);
  // south wall with window
  b.bb(M.wall, 73.4, 77, 0, H, -2.6, -2).bb(M.wall, 97, 100.6, 0, H, -2.6, -2).bb(M.wall, 77, 97, 0, 0.8, -2.6, -2).bb(M.wall, 77, 97, 7, H, -2.6, -2);
  for (let x = 77; x <= 97.01; x += 4) b.box(L.brushedDark, 0.16, 6.2, 0.5, x, 3.9, -2.3);
  b.bb(L.brushedDark, 77, 97, 0.8, 0.94, -2.7, -1.9).bb(L.brushedDark, 77, 97, 6.86, 7, -2.7, -1.9);
  ctx.noAO.push(mesh(Z.group, new THREE.PlaneGeometry(20, 6.2), L.glass, 87, 3.9, -2.3, { cast: false, recv: false }));
  // east wall with window
  b.bb(M.wall, 100, 100.6, 0, H, -2.6, 1).bb(M.wall, 100, 100.6, 0, H, 23, 26.6).bb(M.wall, 100, 100.6, 0, 0.8, 1, 23).bb(M.wall, 100, 100.6, 7, H, 1, 23);
  for (let z = 1; z <= 23.01; z += 4.4) b.box(L.brushedDark, 0.5, 6.2, 0.16, 100.3, 3.9, z);
  b.bb(L.brushedDark, 99.9, 100.7, 0.8, 0.94, 1, 23).bb(L.brushedDark, 99.9, 100.7, 6.86, 7, 1, 23);
  ctx.noAO.push(mesh(Z.group, new THREE.PlaneGeometry(22, 6.2), L.glass, 100.3, 3.9, 12, { ry: -Math.PI / 2, cast: false, recv: false }));
  b.bb(M.ceil, 73.4, 100.6, H, H + 0.6, -2.6, 26.6);
  // ring light
  b.geo(glow(0xfff2e0, 6), new THREE.TorusGeometry(7, 0.07, 8, 96), 87, H - 0.5, 12, { rx: Math.PI / 2 });
  b.geo(L.hull, new THREE.TorusGeometry(7, 0.2, 8, 96), 87, H - 0.3, 12, { rx: Math.PI / 2, sz: 0.5 });
  b.geo(glow(0xfff2e0, 6), new THREE.TorusGeometry(3.2, 0.05, 8, 64), 87, H - 0.5, 12, { rx: Math.PI / 2 });
  for (let k = 0; k < 8; k++) b.box(L.hull, 0.1, 0.5, 0.1, 87 + Math.cos(k * 0.785) * 7, H - 0.22, 12 + Math.sin(k * 0.785) * 7);
  for (const z of [26 - 0.04]) b.box(glow(0x6fd6ff, 2), 25.6, 0.04, 0.03, 87, 0.08, z);
  // door trim
  for (const s of [-1, 1]) b.box(L.brushedDark, 0.76, 4.4, 0.3, 73.7, 2.2, 12 + s * 3.65);
  b.box(L.brushedDark, 0.76, 0.2, 7.6, 73.7, 4.3, 12);
  b.finish();
}
