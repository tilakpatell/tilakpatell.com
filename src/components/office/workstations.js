// A task chair has a dished seat and a back that wraps around the sitter.
// These rings follow the stitched perimeter and the crown of the padding.
// Shared vertices carry a continuous highlight round the lip at eye level.
import * as THREE from 'three';
import { sharpen } from '../../lib/three/textures';

export function upholstery(part) {
  const seat = part === 'seat';
  const width = seat ? 0.5 : 0.46;
  const height = seat ? 0.48 : 0.56;
  const thickness = seat ? 0.08 : 0.067;
  const position = [];
  const uv = [];
  const index = [];
  const sides = 28;
  const add = (u, v, depth) => {
    const taper = seat ? 1 - 0.08 * Math.max(0, v) : 1 - 0.18 * Math.max(0, -v);
    const curl = seat ? 0.024 * u * u - 0.017 * Math.max(0, -v) ** 4 : 0.043 * u * u + 0.016 * (1 - (v + 0.2) ** 2);
    position.push(u * width * taper / 2, v * height / 2, depth * thickness + curl);
    uv.push((u + 1) / 2, (v + 1) / 2);
  };
  add(0, 0, 0.34);
  const rings = [[0.4, 0.36], [0.76, 0.46], [0.94, 0.37], [0.985, 0.18], [1, 0.08], [0.992, 0.01], [1, -0.04], [0.98, -0.27], [0.9, -0.48]];
  for (let ring = 0; ring < rings.length; ring++) {
    const [radius, depth] = rings[ring];
    const start = 1 + ring * sides;
    for (let i = 0; i < sides; i++) {
      const angle = 2 * Math.PI * i / sides;
      const round = (n) => Math.sign(n) * Math.pow(Math.abs(n), 0.56);
      add(radius * round(Math.cos(angle)), radius * round(Math.sin(angle)), depth);
      const a = start + i;
      const b = start + (i + 1) % sides;
      if (ring === 0) index.push(0, a, b);
      else index.push(a - sides, a, b, a - sides, b, b - sides);
    }
  }
  const end = position.length / 3;
  add(0, 0, -0.5);
  for (let i = 0; i < sides; i++) index.push(end - sides + i, end, end - sides + (i + 1) % sides);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Dye, legends and the tiny shadows under the keycaps share one mipmapped
// sheet across the floor. The keyboard and phone still have their own shells.
export function workstationFaces() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const key = (x, y, w, h, label, light = false) => {
    ctx.fillStyle = light ? '#595f60' : '#101214';
    ctx.fillRect(x, y, w - 1, h - 1);
    ctx.fillStyle = light ? '#c8c9c4' : '#676b6c';
    ctx.fillRect(x + 1, y + 1, w - 4, h - 5);
    ctx.fillStyle = light ? '#b2b4b1' : '#393d40';
    ctx.fillRect(x + 2, y + 3, w - 6, h - 8);
    ctx.fillStyle = light ? '#20262a' : '#e0dfd7';
    ctx.fillText(label, x + w / 2 - 1, y + h / 2 - 1, w - 7);
  };
  // The lower half is the keyboard. There is room for the navigation and
  // number pads beside the main block, as on a full-size desktop keyboard.
  ctx.fillStyle = '#292d30';
  ctx.fillRect(0, 256, 1024, 256);
  const rows = [
    ['Esc F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12', 36],
    ['~ 1 2 3 4 5 6 7 8 9 0 - = Back', 41],
    ['Tab Q W E R T Y U I O P [ ]', 44],
    ['Caps A S D F G H J K L ; ’ Enter', 44],
    ['Shift Z X C V B N M , . / Shift', 48],
  ];
  ctx.font = '13px sans-serif';
  rows.forEach(([labels, step], row) => {
    const y = row === 0 ? 268 : 305 + (row - 1) * 37;
    labels.split(' ').forEach((label, i) => key(11 + i * step, y, step, row === 0 ? 27 : 35, label));
  });
  let x = 11;
  for (const [label, w] of [['Ctrl', 55], ['◆', 35], ['Alt', 43], ['', 286], ['Alt', 44], ['◆', 40], ['Ctrl', 70]]) {
    key(x, 455, w, 36, label);
    x += w;
  }
  for (const [labels, row] of [['Ins Home PgUp', 0], ['Del End PgDn', 1], ['· ↑ ·', 3], ['← ↓ →', 4]])
    labels.split(' ').forEach((glyph, i) => { if (glyph !== '·') key(611 + i * 44, 305 + row * 37, 43, 35, glyph); });
  const pad = ['Num / * -', '7 8 9 +', '4 5 6 ·', '1 2 3 ↵', '0 · . ·'];
  pad.forEach((labels, row) => labels.split(' ').forEach((label, i) => {
    if (label !== '·') key(782 + i * 55, 305 + row * 37, label === '0' ? 109 : 54, ['+', '↵'].includes(label) ? 72 : 35, label);
  }));
  ctx.fillStyle = '#86a383';
  ctx.fillRect(933, 279, 9, 3);
  // IP phone, upper left of the same sheet. The LCD and keypad read from
  // the chair; the moulded receiver sits to their left.
  ctx.fillStyle = '#a6a9a8';
  ctx.fillRect(0, 0, 300, 248);
  ctx.fillStyle = '#545d5e';
  ctx.fillRect(11, 9, 197, 68);
  ctx.fillStyle = '#b4c3ab';
  ctx.fillRect(15, 13, 189, 59);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#35463c';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('SCRANTON BRANCH', 23, 30);
  ctx.font = '11px monospace';
  ctx.fillText('Line 1      8:32', 23, 52);
  ctx.textAlign = 'center';
  ctx.font = 'bold 16px sans-serif';
  '123456789*0#'.split('').forEach((digit, i) => key(15 + i % 3 * 52, 98 + Math.floor(i / 3) * 36, 47, 30, digit, true));
  for (let i = 0; i < 5; i++) key(228, 17 + i * 46, 53, 23, '—', true);
  const map = new THREE.CanvasTexture(canvas);
  sharpen(map, { color: true });
  return map;
}

// A curved cabinet has end panels and a toe recess; the opening faces the
// receptionist. Build each section to its actual depth so the light catches
// the edge of the laminate as a player walks around the counter.
export function counterSection(inner, outer, height, start, end, bevel) {
  const a = start - Math.PI / 2;
  const b = end - Math.PI / 2;
  const outline = new THREE.Shape();
  outline.absarc(0, 0, outer, a, b, false);
  outline.absarc(0, 0, inner, b, a, true);
  outline.closePath();
  const g = new THREE.ExtrudeGeometry(outline, {
    depth: height - 2 * bevel, curveSegments: 16, bevelEnabled: true,
    bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2,
  }).rotateX(-Math.PI / 2).translate(0, bevel, 0);
  // The stock side UV switches projection halfway round a panel. Let the
  // grain follow the arc, preserving the planar cut on the ends and top.
  const { position, normal, uv } = g.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const radial = normal.getX(i) * x + normal.getZ(i) * z;
    if (Math.abs(radial) > inner * 0.2) {
      const radius = radial > 0 ? outer : inner;
      uv.setXY(i, Math.atan2(x, z) * radius, position.getY(i));
    }
  }
  return g;
}

export function faceGeometry(w, h, x, y, pixelsW, pixelsH) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * pixelsW) / 1024, 1 - (y + (1 - uv.getY(i)) * pixelsH) / 512);
  return g;
}
